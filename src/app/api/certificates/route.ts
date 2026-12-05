import { NextResponse } from "next/server";
import { parseEventLogs } from "viem";
import { getSessionFromRequest } from "@/lib/auth";
import { CONTRACT_ABI } from "@/lib/registry";
import {
  DatabaseAuthorizationError,
  DatabaseConflictError,
  DatabaseNotConfiguredError,
  getPersistentDb,
} from "@/lib/db";
import { getContractAddress, getPublicClient } from "@/lib/web3";
import { logger } from "@/lib/logger";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope");
    const limitParam = Number(searchParams.get("limit") || 50);
    const offsetParam = Number(searchParams.get("offset") || 0);
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 200) : 50;
    const offset = Number.isFinite(offsetParam) ? Math.max(offsetParam, 0) : 0;
    const db = getPersistentDb();

    if (scope === "institution") {
      const session = getSessionFromRequest(request);
      if (!session) {
        return NextResponse.json(
          { error: "Expired or missing institution session." },
          { status: 401 }
        );
      }
      const certificates = await db.listCertificatesForInstitution(
        session.institutionId,
        { limit, offset }
      );
      return NextResponse.json({
        certificates,
        total: certificates.length,
        pagination: { limit, offset, hasMore: certificates.length === limit },
      });
    }

    const uniCode = Number(searchParams.get("universityCode"));
    const roll = searchParams.get("studentRoll")?.trim() || "";
    if (!Number.isFinite(uniCode) || !roll) {
      return NextResponse.json(
        {
          error:
            "Provide scope=institution (authenticated) or universityCode + studentRoll.",
        },
        { status: 400 }
      );
    }

    const certificates = await db.listCertificatesByStudentRoll(uniCode, roll);
    return NextResponse.json({ certificates, total: certificates.length });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json(
      { error: "Failed to query certificates." },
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
    if (body?.action !== "revoke") {
      return NextResponse.json(
        {
          error:
            "Direct unapproved issuance is disabled. Submit a batch via /api/batches for two-person approval.",
        },
        { status: 400 }
      );
    }

    const certificateId =
      typeof body.certificateId === "string" ? body.certificateId.trim() : "";
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    const txHash = typeof body.txHash === "string" ? body.txHash.trim() : "";

    if (!certificateId || !reason || !/^0x[0-9a-fA-F]{64}$/.test(txHash)) {
      return NextResponse.json(
        {
          error:
            "certificateId, revocation reason, and confirmed blockchain txHash are required.",
        },
        { status: 400 }
      );
    }

    const client = getPublicClient();
    const contractAddr = getContractAddress().toLowerCase();
    let receipt;
    try {
      receipt = await client.getTransactionReceipt({
        hash: txHash as `0x${string}`,
      });
    } catch {
      return NextResponse.json(
        {
          error:
            "Could not verify revocation transaction on-chain. Try again once confirmed.",
        },
        { status: 502 }
      );
    }

    if (
      receipt.status !== "success" ||
      receipt.to?.toLowerCase() !== contractAddr
    ) {
      return NextResponse.json(
        { error: "On-chain revocation receipt invalid or reverted." },
        { status: 400 }
      );
    }

    const events = parseEventLogs({
      abi: CONTRACT_ABI,
      logs: receipt.logs,
    });
    const matchedRevocation = events.find(
      (ev) =>
        ev.address?.toLowerCase() === contractAddr &&
        ev.eventName === "CertificateRevoked" &&
        ev.args.certId?.toLowerCase() === certificateId.toLowerCase()
    );
    if (!matchedRevocation) {
      return NextResponse.json(
        {
          error:
            "Transaction receipt did not emit CertificateRevoked for the specified certificateId.",
        },
        { status: 400 }
      );
    }

    const db = getPersistentDb();
    const revocation = await db.revokeCertificate({
      certificateId,
      institutionId: session.institutionId,
      revokerMemberId: session.memberId,
      revokerEmail: session.email,
      revokerRole: session.role,
      reason,
      txHash,
    });
    logger.info("certificate_revoked", {
      certificateId,
      institutionId: session.institutionId,
      txHash,
    });

    return NextResponse.json({ revoked: true, revocation });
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
          err instanceof Error ? err.message : "Failed to revoke certificate.",
      },
      { status: 400 }
    );
  }
}
