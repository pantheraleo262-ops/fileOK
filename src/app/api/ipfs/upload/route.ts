import { NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { DatabaseNotConfiguredError, getPersistentDb } from "@/lib/db";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "application/octet-stream", // Client-side AES-GCM encrypted payload
]);

const recentUploadCache = new Map<string, string>();

async function uploadToPinataWithRetry(
  formData: FormData,
  jwt: string,
  maxAttempts = 3
): Promise<{ IpfsHash: string }> {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch(
        "https://api.pinata.cloud/pinning/pinFileToIPFS",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${jwt}` },
          body: formData,
          signal: controller.signal,
        }
      );

      if (res.ok) {
        const data = (await res.json()) as { IpfsHash?: string };
        if (!data.IpfsHash) {
          throw new Error("Pinata response missing IpfsHash.");
        }
        return { IpfsHash: data.IpfsHash };
      }

      const bodyText = await res.text();
      if (res.status !== 429 && res.status < 500) {
        throw new Error(`Pinata rejected upload (${res.status}): ${bodyText}`);
      }
      lastError = new Error(
        `Pinata temporary error (${res.status}): ${bodyText}`
      );
    } catch (err) {
      lastError =
        err instanceof Error ? err : new Error("Pinata upload request failed.");
    } finally {
      clearTimeout(timeout);
    }

    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, 300 * 2 ** (attempt - 1)));
    }
  }

  throw lastError || new Error("Pinata upload failed after retries.");
}

export async function POST(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Unauthorized: active institution session required to upload." },
      { status: 401 }
    );
  }

  const pinataJwt = process.env.PINATA_JWT;
  if (!pinataJwt) {
    return NextResponse.json(
      {
        error:
          "IPFS upload is unavailable: PINATA_JWT is not configured on the server.",
      },
      { status: 503 }
    );
  }

  try {
    const idempotencyKey = request.headers.get("x-idempotency-key");
    if (idempotencyKey && recentUploadCache.has(idempotencyKey)) {
      const existingCid = recentUploadCache.get(idempotencyKey)!;
      return NextResponse.json({
        cid: existingCid,
        duplicate: true,
        gatewayUrl: `${process.env.NEXT_PUBLIC_GATEWAY_URL || "https://gateway.pinata.cloud/ipfs"}/${existingCid}`,
      });
    }

    const incoming = await request.formData();
    const file = incoming.get("file");
    const isEncrypted = incoming.get("isEncrypted") === "true";

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Multipart form field 'file' is required." },
        { status: 400 }
      );
    }
    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "File size must be between 1 byte and 5 MB." },
        { status: 400 }
      );
    }
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        {
          error:
            "Unsupported file type. Upload PDF, JPG, PNG, or an AES-GCM encrypted (.enc) blob.",
        },
        { status: 400 }
      );
    }
    if (!isEncrypted) {
      return NextResponse.json(
        {
          error:
            "Refusing unencrypted academic document upload to public IPFS. Encrypt client-side via AES-GCM first.",
        },
        { status: 400 }
      );
    }

    const pinataForm = new FormData();
    pinataForm.append("file", file, file.name);
    pinataForm.append(
      "pinataMetadata",
      JSON.stringify({
        name: file.name,
        keyvalues: {
          institutionCode: String(session.universityCode),
          encrypted: "aes-256-gcm",
        },
      })
    );

    const { IpfsHash } = await uploadToPinataWithRetry(pinataForm, pinataJwt);
    if (idempotencyKey) {
      recentUploadCache.set(idempotencyKey, IpfsHash);
    }

    try {
      const db = getPersistentDb();
      await db.writeAuditLog({
        actorMemberId: session.memberId,
        actorEmail: session.email,
        institutionId: session.institutionId,
        action: "IPFS_ENCRYPTED_PIN",
        recordRef: IpfsHash,
        metadata: { fileName: file.name, size: file.size },
      });
    } catch (err) {
      if (!(err instanceof DatabaseNotConfiguredError)) {
        console.warn("Audit log failed after IPFS upload:", err);
      }
    }

    return NextResponse.json({
      cid: IpfsHash,
      encrypted: true,
      gatewayUrl: `${process.env.NEXT_PUBLIC_GATEWAY_URL || "https://gateway.pinata.cloud/ipfs"}/${IpfsHash}`,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Pinata IPFS upload failed.",
      },
      { status: 502 }
    );
  }
}
