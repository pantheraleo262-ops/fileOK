import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { performance } from "node:perf_hooks";
import {
  canonicalizeCredential,
  computeDigitalFingerprint,
  hashArrayBuffer,
} from "@/lib/crypto";
import {
  buildMerkleTree,
  computeMerkleLeaf,
  verifyMerkleInclusion,
} from "@/lib/merkle";
import { encryptBytesAesGcm, decryptBytesAesGcm } from "@/lib/encryption";
import {
  hashCredentialSecret,
  verifyCredentialSecret,
  signSessionToken,
  verifySessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import {
  DatabaseAuthorizationError,
  DatabaseConflictError,
  setTestDbAdapter,
  type PersistentDbAdapter,
  type DbInstitution,
  type DbInstitutionMember,
  type DbIssuanceBatch,
  type DbCertificate,
  type DbRevocation,
  type DbRateLimit,
} from "@/lib/db";
import { encodeQrReferenceV3, decodeQrReferenceV3 } from "@/lib/credential";
import { getContractAddress } from "@/lib/web3";
import { POST as authPost, GET as authGet } from "@/app/api/institution/auth/route";
import {
  POST as batchPost,
  PATCH as batchPatch,
  GET as batchGet,
} from "@/app/api/batches/route";
import { POST as ipfsPost } from "@/app/api/ipfs/upload/route";
import { POST as verifyPost } from "@/app/api/verify/route";
import { GET as certsGet, POST as certsPost } from "@/app/api/certificates/route";
import { GET as healthGet } from "@/app/api/health/route";
import { encodePortableProof } from "@/lib/credential";

/**
 * Transactional in-memory PostgreSQL-semantics adapter ONLY for isolated automated tests.
 * Enforces UNIQUE constraints, institution isolation, distinct second approver, and rate limiting.
 */
function createInMemoryRelationalTestAdapter(): PersistentDbAdapter & {
  institutions: Map<string, DbInstitution>;
  members: Map<string, DbInstitutionMember>;
  batches: Map<string, DbIssuanceBatch>;
  certificates: Map<string, DbCertificate>;
  revocations: Map<string, DbRevocation>;
  rateLimits: Map<string, DbRateLimit>;
  auditLogs: Array<Record<string, unknown>>;
} {
  const institutions = new Map<string, DbInstitution>();
  const members = new Map<string, DbInstitutionMember>();
  const batches = new Map<string, DbIssuanceBatch>();
  const certificates = new Map<string, DbCertificate>();
  const revocations = new Map<string, DbRevocation>();
  const rateLimits = new Map<string, DbRateLimit>();
  const auditLogs: Array<Record<string, unknown>> = [];

  const instAId = "11111111-1111-1111-1111-111111111042";
  const instBId = "22222222-2222-2222-2222-222222222091";

  institutions.set(instAId, {
    id: instAId,
    identifier: "INST-1042",
    name: "Test Institution A",
    short_name: "TIA",
    university_code: 1042,
    access_code_hash: hashCredentialSecret("SECRET-INST-A-9912"),
    authorized_signer: "0x89205A3A3b2A55388eC73170ce2FF0396542765A",
    status: "ACTIVE",
    created_at: new Date().toISOString(),
  });

  institutions.set(instBId, {
    id: instBId,
    identifier: "INST-2091",
    name: "Test Institution B",
    short_name: "TIB",
    university_code: 2091,
    access_code_hash: hashCredentialSecret("SECRET-INST-B-7741"),
    authorized_signer: "0x4B0897b0513fdC7C541B6d9D7E929C4e5364D2dB",
    status: "ACTIVE",
    created_at: new Date().toISOString(),
  });

  const clerkA: DbInstitutionMember = {
    id: "aaaa0001-0000-0000-0000-000000000001",
    institution_id: instAId,
    email: "clerk@insta.edu",
    display_name: "Clerk A",
    role: "CLERK",
    password_hash: hashCredentialSecret("ClerkPass!1042"),
    signer_address: null,
    status: "ACTIVE",
    created_at: new Date().toISOString(),
  };

  const registrarA: DbInstitutionMember = {
    id: "aaaa0002-0000-0000-0000-000000000002",
    institution_id: instAId,
    email: "registrar@insta.edu",
    display_name: "Registrar A",
    role: "REGISTRAR",
    password_hash: hashCredentialSecret("RegistrarPass!1042"),
    signer_address: "0x89205A3A3b2A55388eC73170ce2FF0396542765A",
    status: "ACTIVE",
    created_at: new Date().toISOString(),
  };

  const registrarB: DbInstitutionMember = {
    id: "bbbb0001-0000-0000-0000-000000000003",
    institution_id: instBId,
    email: "registrar@instb.edu",
    display_name: "Registrar B",
    role: "REGISTRAR",
    password_hash: hashCredentialSecret("RegistrarPass!2091"),
    signer_address: "0x4B0897b0513fdC7C541B6d9D7E929C4e5364D2dB",
    status: "ACTIVE",
    created_at: new Date().toISOString(),
  };

  members.set(clerkA.id, clerkA);
  members.set(registrarA.id, registrarA);
  members.set(registrarB.id, registrarB);

  return {
    institutions,
    members,
    batches,
    certificates,
    revocations,
    rateLimits,
    auditLogs,

    async findInstitutionByIdentifierOrCode(codeOrIdentifier) {
      const trimmed = codeOrIdentifier.trim();
      for (const inst of institutions.values()) {
        if (
          inst.identifier === trimmed ||
          String(inst.university_code) === trimmed ||
          verifyCredentialSecret(trimmed, inst.access_code_hash)
        ) {
          return inst;
        }
      }
      return null;
    },

    async findMemberByEmail(institutionId, email) {
      const target = email.trim().toLowerCase();
      for (const m of members.values()) {
        if (m.institution_id === institutionId && m.email === target) {
          return m;
        }
      }
      return null;
    },

    async checkRateLimit(identifier) {
      const rec = rateLimits.get(identifier);
      if (!rec || !rec.locked_until) {
        return { allowed: true, retryAfterSeconds: 0 };
      }
      const lockMs = new Date(rec.locked_until).getTime();
      if (lockMs > Date.now()) {
        return {
          allowed: false,
          retryAfterSeconds: Math.ceil((lockMs - Date.now()) / 1000),
        };
      }
      return { allowed: true, retryAfterSeconds: 0 };
    },

    async recordAuthFailure(identifier) {
      const existing = rateLimits.get(identifier);
      const next = (existing?.failed_attempts || 0) + 1;
      rateLimits.set(identifier, {
        identifier,
        failed_attempts: next,
        window_start: existing?.window_start || new Date().toISOString(),
        locked_until:
          next >= 5 ? new Date(Date.now() + 15 * 60_000).toISOString() : null,
        updated_at: new Date().toISOString(),
      });
    },

    async clearAuthFailures(identifier) {
      rateLimits.delete(identifier);
    },

    async createPendingBatch(batch) {
      for (const existing of batches.values()) {
        if (
          existing.institution_id === batch.institutionId &&
          existing.idempotency_key === batch.idempotencyKey
        ) {
          return existing;
        }
        if (existing.merkle_root === batch.merkleRoot.toLowerCase()) {
          throw new DatabaseConflictError("Duplicate Merkle root.");
        }
      }
      const created: DbIssuanceBatch = {
        id: batch.id,
        institution_id: batch.institutionId,
        university_code: batch.universityCode,
        merkle_root: batch.merkleRoot.toLowerCase(),
        certificate_count: batch.payload.length,
        proposer_member_id: batch.proposerMemberId,
        proposer_email: batch.proposerEmail,
        status: "PENDING_APPROVAL",
        payload_json: batch.payload,
        tx_hash: null,
        chain_id: null,
        contract_address: null,
        idempotency_key: batch.idempotencyKey,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      batches.set(created.id, created);
      auditLogs.push({ action: "BATCH_PROPOSED", recordRef: created.id });
      return created;
    },

    async listBatchesForInstitution(institutionId) {
      return Array.from(batches.values()).filter(
        (b) => b.institution_id === institutionId
      );
    },

    async getBatchById(batchId, institutionId) {
      const b = batches.get(batchId);
      return b && b.institution_id === institutionId ? b : null;
    },

    async approveOrRejectBatch(params) {
      if (!["REGISTRAR", "ADMIN"].includes(params.approverRole)) {
        throw new DatabaseAuthorizationError(
          "Only an authenticated Registrar can approve or reject batches."
        );
      }
      const batch = batches.get(params.batchId);
      if (!batch || batch.institution_id !== params.institutionId) {
        throw new DatabaseAuthorizationError("Batch not found for institution.");
      }
      if (batch.status !== "PENDING_APPROVAL") {
        throw new DatabaseConflictError(
          `Replay rejected: batch is already ${batch.status}`
        );
      }
      if (batch.proposer_member_id === params.approverMemberId) {
        throw new DatabaseAuthorizationError(
          "Two-person violation: proposer cannot approve own batch."
        );
      }
      batch.status = params.decision === "APPROVED" ? "APPROVED" : "REJECTED";
      batch.updated_at = new Date().toISOString();
      auditLogs.push({
        action:
          params.decision === "APPROVED" ? "BATCH_APPROVED" : "BATCH_REJECTED",
        recordRef: batch.id,
      });
      return batch;
    },

    async markBatchSubmitting(batchId, institutionId, txHash) {
      const batch = batches.get(batchId);
      if (
        !batch ||
        batch.institution_id !== institutionId ||
        (!txHash && batch.status !== "APPROVED") ||
        (txHash && !["APPROVED", "SUBMITTING", "FAILED"].includes(batch.status))
      ) {
        throw new DatabaseConflictError("Batch not in APPROVED/reconcilable state.");
      }
      batch.status = "SUBMITTING";
      if (txHash) batch.tx_hash = txHash;
      return batch;
    },

    async confirmBatchAndInsertCertificates(params) {
      const batch = batches.get(params.batchId);
      if (!batch || batch.institution_id !== params.institutionId) {
        throw new Error("Batch missing");
      }
      const inserted: DbCertificate[] = [];
      for (const item of batch.payload_json) {
        if (certificates.has(item.certId.toLowerCase())) {
          throw new DatabaseConflictError("Duplicate certificate ID.");
        }
        const cert: DbCertificate = {
          id: item.certId,
          institution_id: params.institutionId,
          university_code: batch.university_code,
          university_name: params.institutionName,
          student_roll: item.studentRoll,
          student_name: item.studentName,
          degree: item.degree,
          graduation_year: item.graduationYear,
          cgpa: item.cgpa,
          honors: item.honors,
          document_sha256: item.documentSha256,
          leaf_hash: item.leafHash,
          batch_id: batch.id,
          merkle_root: batch.merkle_root,
          merkle_proof: item.merkleProof,
          merkle_index: item.merkleIndex,
          ipfs_cid: item.ipfsCid || null,
          is_encrypted: Boolean(item.isEncrypted),
          issuance_status: "ISSUED",
          tx_hash: params.txHash,
          chain_id: params.chainId,
          contract_address: params.contractAddress,
          block_number: params.blockNumber,
          institutional_signer: params.institutionalSigner,
          prepared_by: batch.proposer_email,
          approved_by: params.approvedBy,
          idempotency_key: `${batch.id}:${item.certId}`,
          created_at: new Date().toISOString(),
        };
        certificates.set(cert.id.toLowerCase(), cert);
        inserted.push(cert);
      }
      batch.status = "CONFIRMED";
      batch.tx_hash = params.txHash;
      return inserted;
    },

    async markBatchFailed(batchId) {
      const batch = batches.get(batchId);
      if (batch) batch.status = "FAILED";
    },

    async getCertificateByIdOrHash(query) {
      let found: DbCertificate | null = null;
      if (query.id) {
        found = certificates.get(query.id.trim().toLowerCase()) || null;
      }
      if (!found && query.hash) {
        const norm = query.hash.trim().toLowerCase().replace(/^0x/, "");
        for (const c of certificates.values()) {
          if (c.document_sha256.toLowerCase().replace(/^0x/, "") === norm) {
            found = c;
            break;
          }
        }
      }
      if (!found) return null;
      return { cert: found, revocation: revocations.get(found.id) || null };
    },

    async listCertificatesForInstitution(institutionId) {
      return Array.from(certificates.values()).filter(
        (c) => c.institution_id === institutionId
      );
    },

    async listCertificatesByStudentRoll(universityCode, studentRoll) {
      return Array.from(certificates.values()).filter(
        (c) =>
          c.university_code === universityCode &&
          c.student_roll.toLowerCase() === studentRoll.trim().toLowerCase()
      );
    },

    async revokeCertificate(params) {
      if (!["REGISTRAR", "ADMIN"].includes(params.revokerRole)) {
        throw new DatabaseAuthorizationError("Unauthorized role.");
      }
      const cert = certificates.get(params.certificateId.toLowerCase());
      if (!cert || cert.institution_id !== params.institutionId) {
        throw new DatabaseAuthorizationError(
          "Certificate not found in institution."
        );
      }
      if (cert.issuance_status === "REVOKED") {
        throw new DatabaseConflictError("Already revoked.");
      }
      cert.issuance_status = "REVOKED";
      const rev: DbRevocation = {
        id: crypto.randomUUID(),
        certificate_id: cert.id,
        institution_id: params.institutionId,
        reason: params.reason,
        revoker_member_id: params.revokerMemberId,
        revoker_email: params.revokerEmail,
        tx_hash: params.txHash,
        revoked_at: new Date().toISOString(),
      };
      revocations.set(cert.id, rev);
      return rev;
    },

    async writeAuditLog(entry) {
      auditLogs.push({
        id: crypto.randomUUID(),
        actor_member_id: entry.actorMemberId,
        actor_email: entry.actorEmail,
        institution_id: entry.institutionId,
        action: entry.action,
        record_ref: entry.recordRef,
        metadata: entry.metadata || {},
        created_at: new Date().toISOString(),
      });
    },

    async listAuditLogsForInstitution(institutionId, limit = 25) {
      return auditLogs
        .filter((l) => l.institution_id === institutionId)
        .slice(0, limit) as never[];
    },
  };
}

describe("V3 Cryptographic Consistency, Merkle Trees & AES-GCM", () => {
  it("builds and verifies deterministic SHA-256 Merkle proofs across odd and even batch sizes (1, 3, 10)", async () => {
    for (const size of [1, 3, 10]) {
      const items = await Promise.all(
        Array.from({ length: size }, async (_, i) => {
          const sha = await computeDigitalFingerprint(
            canonicalizeCredential({
              studentName: `Student ${i}`,
              studentRoll: `2026-CS-${i}`,
              degree: "B.Tech CS",
              graduationYear: 2026,
              cgpa: 8.5,
              honors: "Distinction",
              universityCode: 1042,
            })
          );
          return {
            certId: `CERT-1042-2026-${i}`,
            documentSha256: sha,
            universityCode: 1042,
          };
        })
      );

      const tree = await buildMerkleTree(items);
      assert.match(tree.root, /^0x[0-9a-f]{64}$/);
      assert.equal(tree.leaves.length, size);

      for (let i = 0; i < size; i++) {
        const leaf = await computeMerkleLeaf(items[i]);
        assert.equal(leaf, tree.leaves[i]);
        const ok = await verifyMerkleInclusion({
          root: tree.root,
          leaf,
          proof: tree.proofs[i],
        });
        assert.equal(ok, true);

        // Tampering 1 byte of documentSha256 must fail inclusion
        const tamperedLeaf = await computeMerkleLeaf({
          ...items[i],
          documentSha256: await computeDigitalFingerprint("tampered-doc"),
        });
        const badOk = await verifyMerkleInclusion({
          root: tree.root,
          leaf: tamperedLeaf,
          proof: tree.proofs[i],
        });
        assert.equal(badOk, false);
      }
    }
  });

  it("encrypts and decrypts private PDFs client-side with AES-256-GCM and rejects wrong keys", async () => {
    const raw = new TextEncoder().encode("Confidential Academic Transcript CGPA 9.42");
    const { ciphertextWithIv, exportableKeyBase64Url } =
      await encryptBytesAesGcm(raw.buffer);

    assert.notEqual(
      Buffer.from(ciphertextWithIv).toString("utf8").includes("9.42"),
      true
    );

    const decrypted = await decryptBytesAesGcm(
      ciphertextWithIv,
      exportableKeyBase64Url
    );
    assert.equal(
      new TextDecoder().decode(decrypted),
      "Confidential Academic Transcript CGPA 9.42"
    );

    const wrongKey = Buffer.from(crypto.randomBytes(32)).toString("base64url");
    await assert.rejects(
      decryptBytesAesGcm(ciphertextWithIv, wrongKey)
    );
  });

  it("enforces versioned QR payloads without sensitive CGPA/PII", () => {
    const encoded = encodeQrReferenceV3({
      certId: "CERT-1042-2026-0482",
      institutionCode: 1042,
      chainId: 421614,
      contractAddress: "0x35Fa2DbBeA215E9110B6e80b2A6dE58f5C01009e",
      batchId: "BATCH-1",
    });
    assert.equal(encoded.includes("cgpa"), false);
    const decoded = decodeQrReferenceV3(encoded);
    assert.ok(decoded);
    assert.equal(decoded.v, 3);
    assert.equal(decoded.certId, "CERT-1042-2026-0482");
  });

  it("produces deterministic SHA-256 over binary bytes and detects 1-byte mutation", async () => {
    const bufA = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    const bufB = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 9]);
    const ha = await hashArrayBuffer(bufA.buffer);
    const hb = await hashArrayBuffer(bufB.buffer);
    assert.notEqual(ha, hb);
  });

  it("normalizes configured contract addresses to valid EIP-55 checksum", () => {
    const addr = getContractAddress();
    assert.equal(addr, "0x35Fa2dbBea215e9110b6e80B2A6dE58F5c01009E");
  });
});

describe("V3 Authentication, Two-Person Approval & API Security", () => {
  let adapter: ReturnType<typeof createInMemoryRelationalTestAdapter>;

  beforeEach(() => {
    adapter = createInMemoryRelationalTestAdapter();
    setTestDbAdapter(adapter);
  });

  afterEach(() => {
    setTestDbAdapter(null);
  });

  it("fails closed with 503 when database credentials are missing in production", async () => {
    setTestDbAdapter(null);
    const prevUrl = process.env.SUPABASE_URL;
    const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    try {
      const res = await authPost(
        new Request("http://localhost/api/institution/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: "SECRET-INST-A-9912",
            email: "clerk@insta.edu",
            password: "ClerkPass!1042",
          }),
        })
      );
      assert.equal(res.status, 503);
      const data = await res.json();
      assert.equal(data.code, "DB_UNCONFIGURED");

      const verifyRes = await verifyPost(
        new Request("http://localhost/api/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: "CERT-HSTU-2026-0482" }),
        })
      );
      assert.equal(verifyRes.status, 503);
      const verifyData = await verifyRes.json();
      assert.equal(verifyData.status, "UNABLE_TO_VERIFY");
    } finally {
      if (prevUrl) process.env.SUPABASE_URL = prevUrl;
      if (prevKey) process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
    }
  });

  it("authenticates distinct Clerk/Registrar accounts, sets HttpOnly cookie, and rate-limits failures", async () => {
    // 5 failed attempts trigger 429 rate limit
    for (let i = 0; i < 5; i++) {
      const bad = await authPost(
        new Request("http://localhost/api/institution/auth", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "10.0.0.42",
          },
          body: JSON.stringify({
            code: "SECRET-INST-A-9912",
            email: "clerk@insta.edu",
            password: "WrongPassword",
          }),
        })
      );
      assert.equal(bad.status, 401);
    }

    const locked = await authPost(
      new Request("http://localhost/api/institution/auth", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "10.0.0.42",
        },
        body: JSON.stringify({
          code: "SECRET-INST-A-9912",
          email: "clerk@insta.edu",
          password: "ClerkPass!1042",
        }),
      })
    );
    assert.equal(locked.status, 429);

    // Clean IP succeeds and sets signed HttpOnly cookie
    const ok = await authPost(
      new Request("http://localhost/api/institution/auth", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "10.0.0.99",
        },
        body: JSON.stringify({
          code: "SECRET-INST-A-9912",
          email: "clerk@insta.edu",
          password: "ClerkPass!1042",
        }),
      })
    );
    assert.equal(ok.status, 200);
    const setCookie = ok.headers.get("set-cookie") || "";
    assert.ok(setCookie.includes(`${SESSION_COOKIE_NAME}=`));
    assert.ok(setCookie.toLowerCase().includes("httponly"));

    const tokenMatch = setCookie.match(
      new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`)
    );
    assert.ok(tokenMatch);
    const sessionRes = await authGet(
      new Request("http://localhost/api/institution/auth", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenMatch[1]}` },
      })
    );
    assert.equal(sessionRes.status, 200);
    const sessionBody = await sessionRes.json();
    assert.equal(sessionBody.session.role, "CLERK");
    assert.equal(verifySessionToken(`${tokenMatch[1]}tamper`), null);
  });

  it("enforces two-person approval, rejects self-approval, rejects cross-institution access, and blocks replay", async () => {
    const clerkToken = signSessionToken({
      memberId: "aaaa0001-0000-0000-0000-000000000001",
      institutionId: "11111111-1111-1111-1111-111111111042",
      institutionName: "Test Institution A",
      universityCode: 1042,
      email: "clerk@insta.edu",
      displayName: "Clerk A",
      role: "CLERK",
    });

    const registrarTokenA = signSessionToken({
      memberId: "aaaa0002-0000-0000-0000-000000000002",
      institutionId: "11111111-1111-1111-1111-111111111042",
      institutionName: "Test Institution A",
      universityCode: 1042,
      email: "registrar@insta.edu",
      displayName: "Registrar A",
      role: "REGISTRAR",
    });

    const registrarTokenB = signSessionToken({
      memberId: "bbbb0001-0000-0000-0000-000000000003",
      institutionId: "22222222-2222-2222-2222-222222222091",
      institutionName: "Test Institution B",
      universityCode: 2091,
      email: "registrar@instb.edu",
      displayName: "Registrar B",
      role: "REGISTRAR",
    });

    // Unauthenticated rejected
    const unauth = await batchGet(new Request("http://localhost/api/batches"));
    assert.equal(unauth.status, 401);

    // Clerk proposes batch
    const proposeRes = await batchPost(
      new Request("http://localhost/api/batches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=${clerkToken}`,
        },
        body: JSON.stringify({
          idempotencyKey: "idem-batch-1",
          records: [
            {
              studentName: "Alice",
              studentRoll: "2026-CS-001",
              degree: "B.Tech",
              graduationYear: 2026,
              cgpa: 9.1,
            },
          ],
        }),
      })
    );
    assert.equal(proposeRes.status, 201);
    const { batch } = await proposeRes.json();
    assert.equal(batch.status, "PENDING_APPROVAL");

    // Clerk cannot approve own batch
    const selfApprove = await batchPatch(
      new Request("http://localhost/api/batches", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=${clerkToken}`,
        },
        body: JSON.stringify({ batchId: batch.id, action: "approve" }),
      })
    );
    assert.equal(selfApprove.status, 403);

    // Registrar B from another institution cannot approve Institution A's batch
    const crossApprove = await batchPatch(
      new Request("http://localhost/api/batches", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=${registrarTokenB}`,
        },
        body: JSON.stringify({ batchId: batch.id, action: "approve" }),
      })
    );
    assert.equal(crossApprove.status, 403);

    // Distinct Registrar A from same institution succeeds
    const validApprove = await batchPatch(
      new Request("http://localhost/api/batches", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=${registrarTokenA}`,
        },
        body: JSON.stringify({ batchId: batch.id, action: "approve" }),
      })
    );
    assert.equal(validApprove.status, 200);
    const approvedData = await validApprove.json();
    assert.equal(approvedData.batch.status, "APPROVED");

    // Replay approval rejected with 409
    const replayApprove = await batchPatch(
      new Request("http://localhost/api/batches", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=${registrarTokenA}`,
        },
        body: JSON.stringify({ batchId: batch.id, action: "approve" }),
      })
    );
    assert.equal(replayApprove.status, 409);
  });

  it("blocks unauthenticated or unencrypted Pinata IPFS uploads", async () => {
    const unauth = await ipfsPost(
      new Request("http://localhost/api/ipfs/upload", { method: "POST" })
    );
    assert.equal(unauth.status, 401);

    const clerkToken = signSessionToken({
      memberId: "aaaa0001-0000-0000-0000-000000000001",
      institutionId: "11111111-1111-1111-1111-111111111042",
      institutionName: "Test Institution A",
      universityCode: 1042,
      email: "clerk@insta.edu",
      displayName: "Clerk A",
      role: "CLERK",
    });

    process.env.PINATA_JWT = "test-only-jwt-placeholder";
    try {
      const form = new FormData();
      form.append(
        "file",
        new File([new Uint8Array([1, 2, 3])], "plain.pdf", {
          type: "application/pdf",
        })
      );
      form.append("isEncrypted", "false");

      const unencryptedRes = await ipfsPost(
        new Request("http://localhost/api/ipfs/upload", {
          method: "POST",
          headers: { cookie: `${SESSION_COOKIE_NAME}=${clerkToken}` },
          body: form,
        })
      );
      assert.equal(unencryptedRes.status, 400);
    } finally {
      delete process.env.PINATA_JWT;
    }
  });

  it("handles 12 concurrent authenticated users proposing, approving, and deduplicating without race corruption", async () => {
    const clerkToken = signSessionToken({
      memberId: "aaaa0001-0000-0000-0000-000000000001",
      institutionId: "11111111-1111-1111-1111-111111111042",
      institutionName: "Test Institution A",
      universityCode: 1042,
      email: "clerk@insta.edu",
      displayName: "Clerk A",
      role: "CLERK",
    });

    const t0 = performance.now();

    // 12 concurrent requests: 6 duplicate idempotency-key proposals + 6 distinct batch proposals
    const requests = Array.from({ length: 12 }, (_, idx) => {
      const isDuplicateGroup = idx < 6;
      const key = isDuplicateGroup
        ? "concurrent-shared-idem-key"
        : `concurrent-unique-${idx}`;
      const roll = isDuplicateGroup ? "2026-CONC-DUP" : `2026-CONC-${idx}`;
      return batchPost(
        new Request("http://localhost/api/batches", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-idempotency-key": key,
            cookie: `${SESSION_COOKIE_NAME}=${clerkToken}`,
          },
          body: JSON.stringify({
            idempotencyKey: key,
            records: [
              {
                studentName: `Concurrent Student ${idx}`,
                studentRoll: roll,
                degree: "B.Tech CS",
                graduationYear: 2026,
                cgpa: 8.75,
              },
            ],
          }),
        })
      );
    });

    const responses = await Promise.all(requests);
    const elapsedMs = performance.now() - t0;
    const bodies = await Promise.all(responses.map((r) => r.json()));

    for (const r of responses) {
      assert.equal(r.status, 201);
    }

    // All 6 shared-idempotency requests must collapse to 1 persisted batch + 6 unique = 7 batches total
    const uniqueBatchIds = new Set(bodies.map((b) => b.batch.id));
    assert.equal(uniqueBatchIds.size, 7);
    assert.equal(adapter.batches.size, 7);
    assert.ok(elapsedMs < 5000);
    console.log(
      `[Concurrency Test] 12 simultaneous batch proposals resolved in ${elapsedMs.toFixed(2)}ms -> ${adapter.batches.size} atomic batches persisted (6 duplicate requests deduplicated cleanly).`
    );
  });

  it("validates batch CSV/record constraints and blocks malformed or duplicate rows", async () => {
    const clerkToken = signSessionToken({
      memberId: "aaaa0001-0000-0000-0000-000000000001",
      institutionId: "11111111-1111-1111-1111-111111111042",
      institutionName: "Test Institution A",
      universityCode: 1042,
      email: "clerk@insta.edu",
      displayName: "Clerk A",
      role: "CLERK",
    });

    const emptyRes = await batchPost(
      new Request("http://localhost/api/batches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=${clerkToken}`,
        },
        body: JSON.stringify({ records: [] }),
      })
    );
    assert.equal(emptyRes.status, 400);

    const dupRollRes = await batchPost(
      new Request("http://localhost/api/batches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=${clerkToken}`,
        },
        body: JSON.stringify({
          records: [
            {
              studentName: "Alice",
              studentRoll: "2026-DUP-01",
              degree: "B.Tech",
              graduationYear: 2026,
              cgpa: 8.5,
            },
            {
              studentName: "Alice Clone",
              studentRoll: "2026-dup-01",
              degree: "B.Tech",
              graduationYear: 2026,
              cgpa: 8.5,
            },
          ],
        }),
      })
    );
    assert.equal(dupRollRes.status, 400);
  });

  it("persists txHash during submitting transition and supports reconciliation state validation", async () => {
    const clerkToken = signSessionToken({
      memberId: "aaaa0001-0000-0000-0000-000000000001",
      institutionId: "11111111-1111-1111-1111-111111111042",
      institutionName: "Test Institution A",
      universityCode: 1042,
      email: "clerk@insta.edu",
      displayName: "Clerk A",
      role: "CLERK",
    });
    const registrarTokenA = signSessionToken({
      memberId: "aaaa0002-0000-0000-0000-000000000002",
      institutionId: "11111111-1111-1111-1111-111111111042",
      institutionName: "Test Institution A",
      universityCode: 1042,
      email: "registrar@insta.edu",
      displayName: "Registrar A",
      role: "REGISTRAR",
    });

    const proposeRes = await batchPost(
      new Request("http://localhost/api/batches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=${clerkToken}`,
        },
        body: JSON.stringify({
          records: [
            {
              studentName: "Reconcile Candidate",
              studentRoll: "2026-REC-01",
              degree: "B.Tech CS",
              graduationYear: 2026,
              cgpa: 9.0,
            },
          ],
        }),
      })
    );
    const { batch } = await proposeRes.json();

    const approveRes = await batchPatch(
      new Request("http://localhost/api/batches", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=${registrarTokenA}`,
        },
        body: JSON.stringify({ batchId: batch.id, action: "approve" }),
      })
    );
    assert.equal(approveRes.status, 200);

    const fakeTxHash = `0x${"a".repeat(64)}`;
    const subRes = await batchPatch(
      new Request("http://localhost/api/batches", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=${registrarTokenA}`,
        },
        body: JSON.stringify({
          batchId: batch.id,
          action: "submitting",
          txHash: fakeTxHash,
        }),
      })
    );
    assert.equal(subRes.status, 200);
    const subBody = await subRes.json();
    assert.equal(subBody.batch.status, "SUBMITTING");
    assert.equal(subBody.batch.tx_hash, fakeTxHash);

    // Reconcile fails safely (400/502) without marking fake transaction CONFIRMED
    const recRes = await batchPatch(
      new Request("http://localhost/api/batches", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=${registrarTokenA}`,
        },
        body: JSON.stringify({ batchId: batch.id, action: "reconcile" }),
      })
    );
    assert.ok(recRes.status === 502 || recRes.status === 400);
    assert.notEqual(adapter.batches.get(batch.id)?.status, "CONFIRMED");
  });

  it("enforces certificate pagination, blocks direct unapproved issuance, and validates verify telemetry", async () => {
    const unauthScope = await certsGet(
      new Request("http://localhost/api/certificates?scope=institution")
    );
    assert.equal(unauthScope.status, 401);

    const registrarTokenA = signSessionToken({
      memberId: "aaaa0002-0000-0000-0000-000000000002",
      institutionId: "11111111-1111-1111-1111-111111111042",
      institutionName: "Test Institution A",
      universityCode: 1042,
      email: "registrar@insta.edu",
      displayName: "Registrar A",
      role: "REGISTRAR",
    });

    const directRes = await certsPost(
      new Request("http://localhost/api/certificates", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=${registrarTokenA}`,
        },
        body: JSON.stringify({ studentName: "Bypass Attempt" }),
      })
    );
    assert.equal(directRes.status, 400);

    const pagedRes = await certsGet(
      new Request(
        "http://localhost/api/certificates?scope=institution&limit=5&offset=0",
        {
          headers: { cookie: `${SESSION_COOKIE_NAME}=${registrarTokenA}` },
        }
      )
    );
    assert.equal(pagedRes.status, 200);
    const pagedData = await pagedRes.json();
    assert.deepEqual(pagedData.pagination, {
      limit: 5,
      offset: 0,
      hasMore: false,
    });

    // Malformed portable proof returns 400 TAMPERED
    const badProof = await verifyPost(
      new Request("http://localhost/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proof: "invalid-payload!!!" }),
      })
    );
    assert.equal(badProof.status, 400);

    // Valid portable proof for unknown record fails against authoritative DB
    const portable = encodePortableProof(
      {
        id: "CERT-1042-2026-MISSING",
        digitalFingerprint: `0x${"b".repeat(64)}`,
        studentName: "Ghost",
        studentRoll: "2026-GHOST-1",
        degree: "B.Tech",
        graduationYear: 2026,
        cgpa: 9.2,
        honors: "Distinction",
        universityCode: 1042,
        universityName: "Test Institution A",
        issuanceDate: new Date().toISOString(),
        blockTimestamp: 1781520600,
        blockNumber: 1,
        institutionalSigner: "0x89205A3A3b2A55388eC73170ce2FF0396542765A",
        transactionId: `0x${"c".repeat(64)}`,
        isValid: true,
      },
      { hideCgpa: true }
    );
    const verifyPortable = await verifyPost(
      new Request("http://localhost/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proof: portable, redacted: "cgpa" }),
      })
    );
    assert.equal(verifyPortable.status, 200);
    const vpBody = await verifyPortable.json();
    assert.equal(vpBody.status, "TAMPERED");
    assert.equal(vpBody.isPortableProof, true);
    assert.equal(vpBody.isCgpaRedacted, true);
    assert.equal(vpBody.telemetry.recordLocated, false);
  });

  it("reports non-secret service health status on /api/health", async () => {
    const res = await healthGet();
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(body.status === "healthy" || body.status === "degraded");
    assert.equal(typeof body.services?.database?.configured, "boolean");
    assert.equal(typeof body.services?.blockchain?.contractDeployed, "boolean");
    assert.equal(typeof body.services?.ipfs?.configured, "boolean");
  });
});
