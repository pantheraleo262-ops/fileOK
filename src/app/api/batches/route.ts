import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { parseEventLogs } from "viem";
import { getSessionFromRequest } from "@/lib/auth";
import { canonicalizeCredential, computeDigitalFingerprint } from "@/lib/crypto";
import { logger } from "@/lib/logger";
import { buildMerkleTree } from "@/lib/merkle";
import { CONTRACT_ABI } from "@/lib/registry";
import {
  DatabaseAuthorizationError,
  DatabaseConflictError,
  DatabaseNotConfiguredError,
  type DbBatchCertificatePayload,
  getPersistentDb,
} from "@/lib/db";
import {
  EXPECTED_CHAIN_ID,
  batchIdToBytes32,
  getContractAddress,
  getPublicClient,
} from "@/lib/web3";

interface IncomingRow {
  studentName: string;
  studentRoll: string;
  degree: string;
  graduationYear: number;
  cgpa: number;
  honors?: string;
  ipfsCid?: string;
  isEncrypted?: boolean;
  documentSha256?: string;
}

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Expired or missing institution session." },
      { status: 401 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const includeAudit = searchParams.get("include") === "audit";
    const db = getPersistentDb();
    const batches = await db.listBatchesForInstitution(session.institutionId);
    const auditLogs =
      includeAudit && db.listAuditLogsForInstitution
        ? await db.listAuditLogsForInstitution(session.institutionId, 25)
        : undefined;
    return NextResponse.json({
      batches,
      session,
      ...(auditLogs ? { auditLogs } : {}),
    });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json(
      { error: "Failed to load issuance batches." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Expired or missing institution session." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const rows: IncomingRow[] = Array.isArray(body?.records)
      ? body.records
      : [];
    const idempotencyKey =
      request.headers.get("x-idempotency-key") ||
      (typeof body?.idempotencyKey === "string"
        ? body.idempotencyKey
        : crypto.randomUUID());

    if (rows.length === 0 || rows.length > 200) {
      return NextResponse.json(
        { error: "Batch must contain between 1 and 200 valid records." },
        { status: 400 }
      );
    }

    const seenRolls = new Set<string>();
    const normalizedInputs: Array<{
      certId: string;
      studentName: string;
      studentRoll: string;
      degree: string;
      graduationYear: number;
      cgpa: number;
      honors: string;
      documentSha256: `0x${string}`;
      ipfsCid?: string;
      isEncrypted: boolean;
    }> = [];

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const name = typeof r.studentName === "string" ? r.studentName.trim() : "";
      const roll =
        typeof r.studentRoll === "string"
          ? r.studentRoll.trim().toUpperCase()
          : "";
      const degree = typeof r.degree === "string" ? r.degree.trim() : "";
      const year = Number(r.graduationYear);
      const cgpa = Number(r.cgpa);

      if (!name || !roll || !degree || !Number.isFinite(year) || !Number.isFinite(cgpa)) {
        return NextResponse.json(
          { error: `Invalid record at row ${i + 1}: missing required fields.` },
          { status: 400 }
        );
      }
      if (seenRolls.has(roll)) {
        return NextResponse.json(
          { error: `Duplicate student roll "${roll}" inside batch.` },
          { status: 400 }
        );
      }
      seenRolls.add(roll);

      const canonical = canonicalizeCredential({
        studentName: name,
        studentRoll: roll,
        degree,
        graduationYear: year,
        cgpa,
        honors: r.honors?.trim() || "Pass Division",
        universityCode: session.universityCode,
      });

      const computedSha =
        r.documentSha256 && /^0x[0-9a-fA-F]{64}$/.test(r.documentSha256)
          ? (r.documentSha256.toLowerCase() as `0x${string}`)
          : await computeDigitalFingerprint(canonical);

      const rollSuffix = roll.replace(/[^A-Z0-9]/g, "").slice(-6) || String(i + 1);
      const certId = `CERT-${session.universityCode}-${year}-${rollSuffix}`;

      normalizedInputs.push({
        certId,
        studentName: name,
        studentRoll: roll,
        degree,
        graduationYear: year,
        cgpa,
        honors: r.honors?.trim() || "Pass Division",
        documentSha256: computedSha,
        ipfsCid: r.ipfsCid?.trim() || undefined,
        isEncrypted: Boolean(r.isEncrypted),
      });
    }

    const merkle = await buildMerkleTree(
      normalizedInputs.map((item) => ({
        certId: item.certId,
        documentSha256: item.documentSha256,
        universityCode: session.universityCode,
      }))
    );

    const payload: DbBatchCertificatePayload[] = normalizedInputs.map(
      (item, idx) => ({
        certId: item.certId,
        studentName: item.studentName,
        studentRoll: item.studentRoll,
        degree: item.degree,
        graduationYear: item.graduationYear,
        cgpa: item.cgpa,
        honors: item.honors,
        documentSha256: item.documentSha256,
        leafHash: merkle.leaves[idx],
        merkleIndex: idx,
        merkleProof: merkle.proofs[idx],
        ipfsCid: item.ipfsCid,
        isEncrypted: item.isEncrypted,
      })
    );

    const db = getPersistentDb();
    const batchId = `BATCH-${session.universityCode}-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const created = await db.createPendingBatch({
      id: batchId,
      institutionId: session.institutionId,
      universityCode: session.universityCode,
      merkleRoot: merkle.root,
      proposerMemberId: session.memberId,
      proposerEmail: session.email,
      payload,
      idempotencyKey,
    });

    return NextResponse.json({ batch: created }, { status: 201 });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    if (err instanceof DatabaseConflictError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to create pending approval batch.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Expired or missing institution session." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const batchId = typeof body?.batchId === "string" ? body.batchId.trim() : "";
    const action = typeof body?.action === "string" ? body.action : "";

    if (!batchId || !action) {
      return NextResponse.json(
        { error: "batchId and action are required." },
        { status: 400 }
      );
    }

    const db = getPersistentDb();

    if (action === "approve" || action === "reject") {
      const updated = await db.approveOrRejectBatch({
        batchId,
        institutionId: session.institutionId,
        approverMemberId: session.memberId,
        approverEmail: session.email,
        approverRole: session.role,
        decision: action === "approve" ? "APPROVED" : "REJECTED",
        reason: typeof body?.reason === "string" ? body.reason : undefined,
      });
      return NextResponse.json({ batch: updated });
    }

    if (action === "submitting") {
      if (!["REGISTRAR", "ADMIN"].includes(session.role)) {
        return NextResponse.json(
          { error: "Only Registrar or Admin can submit on-chain." },
          { status: 403 }
        );
      }
      const optionalTxHash =
        typeof body?.txHash === "string" &&
        /^0x[0-9a-fA-F]{64}$/.test(body.txHash.trim())
          ? body.txHash.trim()
          : undefined;
      const updated = await db.markBatchSubmitting(
        batchId,
        session.institutionId,
        optionalTxHash
      );
      logger.info("batch_submitting", {
        batchId,
        institutionId: session.institutionId,
        hasTxHash: Boolean(optionalTxHash),
      });
      return NextResponse.json({ batch: updated });
    }

    if (action === "confirm" || action === "reconcile") {
      if (!["REGISTRAR", "ADMIN"].includes(session.role)) {
        return NextResponse.json(
          { error: "Only Registrar or Admin can confirm issuance." },
          { status: 403 }
        );
      }
      const targetBatch = await db.getBatchById(batchId, session.institutionId);
      if (!targetBatch) {
        return NextResponse.json({ error: "Batch not found." }, { status: 404 });
      }
      const providedTx =
        typeof body?.txHash === "string" ? body.txHash.trim() : "";
      const txHash = providedTx || targetBatch.tx_hash || "";
      if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) {
        return NextResponse.json(
          { error: "Valid 66-character blockchain transaction hash required." },
          { status: 400 }
        );
      }

      // Persist submitted txHash before RPC polling so failed DB/RPC recovery keeps a reconciliation link
      if (targetBatch.status !== "CONFIRMED" && targetBatch.tx_hash !== txHash) {
        try {
          await db.markBatchSubmitting(batchId, session.institutionId, txHash);
        } catch {
          // Ignore if batch already transitioning
        }
      }

      // Verify transaction actually succeeded against the configured contract via viem RPC
      const client = getPublicClient();
      const contractAddr = getContractAddress().toLowerCase();
      let receipt;
      try {
        receipt = await client.getTransactionReceipt({
          hash: txHash as `0x${string}`,
        });
      } catch (rpcErr) {
        logger.warn("batch_confirm_rpc_pending", {
          batchId,
          txHash,
          error: rpcErr instanceof Error ? rpcErr.message : "RPC unavailable",
        });
        return NextResponse.json(
          {
            error:
              "RPC unavailable or transaction not confirmed yet. Transaction hash saved for reconciliation — retry confirmation shortly.",
          },
          { status: 502 }
        );
      }

      if (
        receipt.status !== "success" ||
        receipt.to?.toLowerCase() !== contractAddr
      ) {
        await db.markBatchFailed(
          batchId,
          session.institutionId,
          "Transaction receipt invalid or reverted"
        );
        logger.warn("batch_confirm_reverted", { batchId, txHash });
        return NextResponse.json(
          {
            error:
              "On-chain receipt verification failed or targeted a different contract.",
          },
          { status: 400 }
        );
      }

      const events = parseEventLogs({
        abi: CONTRACT_ABI,
        logs: receipt.logs,
      });
      const expectedBatchBytes32 = batchIdToBytes32(batchId).toLowerCase();
      const matchedEvent = events.find(
        (ev) =>
          ev.address?.toLowerCase() === contractAddr &&
          (ev.eventName === "MerkleBatchAnchored" ||
            ev.eventName === "BatchProposed") &&
          ev.args.batchId?.toLowerCase() === expectedBatchBytes32 &&
          ev.args.merkleRoot?.toLowerCase() ===
            targetBatch.merkle_root.toLowerCase()
      );
      if (!matchedEvent) {
        logger.warn("batch_confirm_missing_event", { batchId, txHash });
        return NextResponse.json(
          {
            error:
              "Transaction receipt did not emit MerkleBatchAnchored/BatchProposed matching this batchId and merkleRoot.",
          },
          { status: 400 }
        );
      }

      const certificates = await db.confirmBatchAndInsertCertificates({
        batchId,
        institutionId: session.institutionId,
        institutionName: session.institutionName,
        institutionalSigner: receipt.from,
        txHash,
        chainId: EXPECTED_CHAIN_ID,
        contractAddress: getContractAddress(),
        blockNumber: Number(receipt.blockNumber),
        approvedBy: session.email,
      });

      logger.info("batch_confirmed", {
        batchId,
        institutionId: session.institutionId,
        txHash,
        count: certificates.length,
      });
      return NextResponse.json({
        confirmed: true,
        reconciled: action === "reconcile",
        certificates,
      });
    }

    if (action === "fail") {
      await db.markBatchFailed(
        batchId,
        session.institutionId,
        typeof body?.reason === "string" ? body.reason : "Wallet or RPC error"
      );
      return NextResponse.json({ updated: true });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    if (err instanceof DatabaseAuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    if (err instanceof DatabaseConflictError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to update approval batch.",
      },
      { status: 400 }
    );
  }
}
