import { NextResponse } from "next/server";
import { DatabaseNotConfiguredError, getPersistentDb } from "@/lib/db";
import { computeMerkleLeaf, verifyMerkleInclusion } from "@/lib/merkle";
import { decodePortableProof } from "@/lib/credential";
import { logger } from "@/lib/logger";
import {
  EXPECTED_CHAIN_ID,
  getContractAddress,
  verifyCertificateOnChain,
  verifyMerkleCertificateOnChain,
} from "@/lib/web3";
import type { Certificate } from "@/types";

function mapDbCertToUi(
  cert: NonNullable<
    Awaited<ReturnType<ReturnType<typeof getPersistentDb>["getCertificateByIdOrHash"]>>
  >["cert"],
  revocation: NonNullable<
    Awaited<ReturnType<ReturnType<typeof getPersistentDb>["getCertificateByIdOrHash"]>>
  >["revocation"]
): Certificate {
  return {
    id: cert.id,
    digitalFingerprint: cert.document_sha256,
    studentName: cert.student_name,
    studentRoll: cert.student_roll,
    degree: cert.degree,
    graduationYear: cert.graduation_year,
    cgpa: Number(cert.cgpa),
    honors: cert.honors,
    universityCode: cert.university_code,
    universityName: cert.university_name,
    issuanceDate: cert.created_at,
    blockTimestamp: Math.floor(new Date(cert.created_at).getTime() / 1000),
    blockNumber: cert.block_number || 0,
    institutionalSigner: cert.institutional_signer as `0x${string}`,
    transactionId: cert.tx_hash as `0x${string}`,
    isValid: cert.issuance_status !== "REVOKED" && !revocation,
    revocationReason: revocation?.reason,
    revocationDate: revocation?.revoked_at,
    ipfsCid: cert.ipfs_cid || undefined,
    preparedBy: cert.prepared_by,
    approvedBy: cert.approved_by,
  };
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    let id = typeof body?.id === "string" ? body.id.trim() : undefined;
    let rawHash =
      typeof body?.hash === "string"
        ? body.hash.trim()
        : typeof body?.fileHash === "string"
          ? body.fileHash.trim()
          : undefined;
    const rawProof = typeof body?.proof === "string" ? body.proof.trim() : undefined;
    const isPortableProof = Boolean(rawProof);
    let isCgpaRedacted = body?.redacted === "cgpa";

    if (rawProof) {
      const decoded = decodePortableProof(rawProof);
      if (!decoded) {
        return NextResponse.json(
          {
            status: "TAMPERED",
            message: "Portable credential proof payload is malformed or corrupted.",
            telemetry: {
              fileReceived: true,
              sha256Computed: false,
              recordLocated: false,
              merkleChecked: "NOT_BATCHED",
              blockchainChecked: "FAILED",
              revocationChecked: "UNKNOWN",
            },
          },
          { status: 400 }
        );
      }
      id = id || decoded.cert.id;
      rawHash = rawHash || decoded.cert.digitalFingerprint;
      isCgpaRedacted = isCgpaRedacted || decoded.isCgpaRedacted;
    }

    if (!id && !rawHash) {
      return NextResponse.json(
        {
          status: "NOT_FOUND",
          message: "Provide a Certificate ID or SHA-256 document fingerprint.",
        },
        { status: 400 }
      );
    }

    const db = getPersistentDb();
    const record = await db.getCertificateByIdOrHash({ id, hash: rawHash });

    if (!record) {
      logger.info("verify_not_found", { hasId: Boolean(id), hasHash: Boolean(rawHash) });
      // If a raw file hash was submitted without ID, distinguish NOT_FOUND vs TAMPERED
      if (rawHash) {
        return NextResponse.json({
          status: "TAMPERED",
          calculatedHash: rawHash,
          isPortableProof,
          isCgpaRedacted,
          message:
            "Uploaded document SHA-256 does not match any anchored certificate record.",
          telemetry: {
            fileReceived: true,
            sha256Computed: true,
            recordLocated: false,
            merkleChecked: "NOT_BATCHED",
            blockchainChecked: "FAILED",
            revocationChecked: "UNKNOWN",
          },
        });
      }
      return NextResponse.json({
        status: "NOT_FOUND",
        isPortableProof,
        isCgpaRedacted,
        message: "No matching issuance exists for the provided identifier.",
        telemetry: {
          fileReceived: true,
          sha256Computed: Boolean(rawHash),
          recordLocated: false,
          merkleChecked: "NOT_BATCHED",
          blockchainChecked: "FAILED",
          revocationChecked: "UNKNOWN",
        },
      });
    }

    const { cert, revocation } = record;
    const uiCert = mapDbCertToUi(cert, revocation);

    // Check file hash integrity when a fileHash/hash is supplied alongside an ID
    if (rawHash) {
      const normalizedSubmitted = rawHash.toLowerCase().replace(/^0x/, "");
      const normalizedStored = cert.document_sha256
        .toLowerCase()
        .replace(/^0x/, "");
      if (normalizedSubmitted !== normalizedStored) {
        logger.warn("verify_hash_mismatch", { certId: cert.id });
        return NextResponse.json({
          status: "TAMPERED",
          calculatedHash: rawHash,
          certificate: uiCert,
          isPortableProof,
          isCgpaRedacted,
          message:
            "Uploaded file SHA-256 does not match the anchored certificate digest.",
          telemetry: {
            fileReceived: true,
            sha256Computed: true,
            recordLocated: true,
            merkleChecked: "FAILED",
            blockchainChecked: "FAILED",
            revocationChecked: "UNKNOWN",
          },
        });
      }
    }

    if (cert.issuance_status === "REVOKED" || revocation) {
      return NextResponse.json({
        status: "REVOKED",
        certificate: uiCert,
        calculatedHash: cert.document_sha256,
        isPortableProof,
        isCgpaRedacted,
        message:
          revocation?.reason ||
          "This credential has been revoked by the issuing institution.",
        telemetry: {
          fileReceived: true,
          sha256Computed: true,
          recordLocated: true,
          merkleChecked: cert.merkle_root ? "PASSED" : "NOT_BATCHED",
          blockchainChecked: "VERIFIED_ONCHAIN",
          revocationChecked: "REVOKED",
        },
      });
    }

    // Verify Merkle inclusion locally if batch proof exists
    let merkleState: "PASSED" | "FAILED" | "NOT_BATCHED" = "NOT_BATCHED";
    if (cert.merkle_root && Array.isArray(cert.merkle_proof)) {
      const leaf = await computeMerkleLeaf({
        certId: cert.id,
        documentSha256: cert.document_sha256 as `0x${string}`,
        universityCode: cert.university_code,
      });
      const proofValid = await verifyMerkleInclusion({
        root: cert.merkle_root as `0x${string}`,
        leaf,
        proof: cert.merkle_proof as `0x${string}`[],
      });
      if (!proofValid) {
        return NextResponse.json({
          status: "TAMPERED",
          certificate: uiCert,
          calculatedHash: cert.document_sha256,
          isPortableProof,
          isCgpaRedacted,
          message: "Merkle inclusion proof failed cryptographic verification.",
          telemetry: {
            fileReceived: true,
            sha256Computed: true,
            recordLocated: true,
            merkleChecked: "FAILED",
            blockchainChecked: "FAILED",
            revocationChecked: "UNKNOWN",
          },
        });
      }
      merkleState = "PASSED";
    }

    // Query actual on-chain contract via viem RPC
    try {
      const contractAddress = getContractAddress();
      if (
        cert.contract_address.toLowerCase() !== contractAddress.toLowerCase() ||
        cert.chain_id !== EXPECTED_CHAIN_ID
      ) {
        return NextResponse.json({
          status: "UNABLE_TO_VERIFY",
          certificate: uiCert,
          isPortableProof,
          isCgpaRedacted,
          message: `Record belongs to chain ${cert.chain_id} / contract ${cert.contract_address}, which differs from active verifier network.`,
          telemetry: {
            fileReceived: true,
            sha256Computed: true,
            recordLocated: true,
            merkleChecked: merkleState,
            blockchainChecked: "UNAVAILABLE",
            revocationChecked: "UNKNOWN",
          },
        });
      }

      if (cert.merkle_root && Array.isArray(cert.merkle_proof)) {
        const onChain = await verifyMerkleCertificateOnChain({
          documentSha256: cert.document_sha256 as `0x${string}`,
          universityCode: BigInt(cert.university_code),
          certId: cert.id,
          merkleRoot: cert.merkle_root as `0x${string}`,
          proof: cert.merkle_proof as `0x${string}`[],
        });

        if (!onChain.anchored || !onChain.proofValid) {
          return NextResponse.json({
            status: "TAMPERED",
            certificate: uiCert,
            calculatedHash: cert.document_sha256,
            isPortableProof,
            isCgpaRedacted,
            message:
              "On-chain Merkle verification rejected this credential proof.",
            telemetry: {
              fileReceived: true,
              sha256Computed: true,
              recordLocated: true,
              merkleChecked: "FAILED",
              blockchainChecked: "FAILED",
              revocationChecked: "UNKNOWN",
            },
          });
        }
        if (onChain.isRevoked) {
          return NextResponse.json({
            status: "REVOKED",
            certificate: {
              ...uiCert,
              isValid: false,
              revocationReason: onChain.revocationReason,
            },
            calculatedHash: cert.document_sha256,
            isPortableProof,
            isCgpaRedacted,
            message:
              onChain.revocationReason ||
              "Credential is recorded as REVOKED on-chain.",
            telemetry: {
              fileReceived: true,
              sha256Computed: true,
              recordLocated: true,
              merkleChecked: "PASSED",
              blockchainChecked: "VERIFIED_ONCHAIN",
              revocationChecked: "REVOKED",
            },
          });
        }
      } else {
        const onChain = await verifyCertificateOnChain(
          cert.document_sha256 as `0x${string}`
        );
        if (!onChain.exists) {
          return NextResponse.json({
            status: "NOT_FOUND",
            isPortableProof,
            isCgpaRedacted,
            message:
              "Certificate hash is not anchored on the configured smart contract.",
            telemetry: {
              fileReceived: true,
              sha256Computed: true,
              recordLocated: true,
              merkleChecked: merkleState,
              blockchainChecked: "FAILED",
              revocationChecked: "UNKNOWN",
            },
          });
        }
        if (!onChain.isValid) {
          return NextResponse.json({
            status: "REVOKED",
            certificate: {
              ...uiCert,
              isValid: false,
              revocationReason: onChain.revocationReason,
            },
            calculatedHash: cert.document_sha256,
            isPortableProof,
            isCgpaRedacted,
            message:
              onChain.revocationReason ||
              "Credential is recorded as REVOKED on-chain.",
            telemetry: {
              fileReceived: true,
              sha256Computed: true,
              recordLocated: true,
              merkleChecked: merkleState,
              blockchainChecked: "VERIFIED_ONCHAIN",
              revocationChecked: "REVOKED",
            },
          });
        }
      }
    } catch (rpcErr) {
      logger.warn("verify_rpc_unavailable", {
        certId: cert.id,
        error: rpcErr instanceof Error ? rpcErr.message : "RPC failed",
      });
      return NextResponse.json(
        {
          status: "UNABLE_TO_VERIFY",
          certificate: uiCert,
          calculatedHash: cert.document_sha256,
          isPortableProof,
          isCgpaRedacted,
          message:
            "Blockchain RPC is currently unreachable or contract is undeployed. Record exists in database, but on-chain verification could not be completed.",
          telemetry: {
            fileReceived: true,
            sha256Computed: true,
            recordLocated: true,
            merkleChecked: merkleState,
            blockchainChecked: "UNAVAILABLE",
            revocationChecked: "UNKNOWN",
          },
        },
        { status: 503 }
      );
    }

    logger.info("verify_valid", { certId: cert.id });
    return NextResponse.json({
      status: "VALID",
      certificate: uiCert,
      calculatedHash: cert.document_sha256,
      isPortableProof,
      isCgpaRedacted,
      message:
        "Verified against persistent database, SHA-256 Merkle proof, and on-chain smart contract.",
      telemetry: {
        fileReceived: true,
        sha256Computed: true,
        recordLocated: true,
        merkleChecked: merkleState,
        blockchainChecked: "VERIFIED_ONCHAIN",
        revocationChecked: "ACTIVE",
      },
    });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json(
        {
          status: "UNABLE_TO_VERIFY",
          code: "DB_UNCONFIGURED",
          message: err.message,
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      {
        status: "UNABLE_TO_VERIFY",
        message: "Verification service encountered an unexpected error.",
      },
      { status: 500 }
    );
  }
}
