import type { MemberRole } from "./auth";

export class DatabaseNotConfiguredError extends Error {
  readonly status = 503;
  constructor(
    message = "Persistent database is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server."
  ) {
    super(message);
    this.name = "DatabaseNotConfiguredError";
  }
}

export class DatabaseConflictError extends Error {
  readonly status = 409;
  constructor(message: string) {
    super(message);
    this.name = "DatabaseConflictError";
  }
}

export class DatabaseAuthorizationError extends Error {
  readonly status = 403;
  constructor(message: string) {
    super(message);
    this.name = "DatabaseAuthorizationError";
  }
}

export interface DbInstitution {
  id: string;
  identifier: string;
  name: string;
  short_name: string;
  university_code: number;
  access_code_hash: string;
  authorized_signer: string;
  status: "ACTIVE" | "SUSPENDED";
  created_at: string;
}

export interface DbInstitutionMember {
  id: string;
  institution_id: string;
  email: string;
  display_name: string;
  role: MemberRole;
  password_hash: string;
  signer_address: string | null;
  status: "ACTIVE" | "DISABLED";
  created_at: string;
}

export interface DbBatchCertificatePayload {
  certId: string;
  studentName: string;
  studentRoll: string;
  degree: string;
  graduationYear: number;
  cgpa: number;
  honors: string;
  documentSha256: string;
  leafHash: string;
  merkleIndex: number;
  merkleProof: string[];
  ipfsCid?: string;
  isEncrypted?: boolean;
}

export type BatchStatus =
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "SUBMITTING"
  | "CONFIRMED"
  | "FAILED"
  | "REJECTED";

export interface DbIssuanceBatch {
  id: string;
  institution_id: string;
  university_code: number;
  merkle_root: string;
  certificate_count: number;
  proposer_member_id: string;
  proposer_email: string;
  status: BatchStatus;
  payload_json: DbBatchCertificatePayload[];
  tx_hash: string | null;
  chain_id: number | null;
  contract_address: string | null;
  idempotency_key: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbCertificate {
  id: string;
  institution_id: string;
  university_code: number;
  university_name: string;
  student_roll: string;
  student_name: string;
  degree: string;
  graduation_year: number;
  cgpa: number;
  honors: string;
  document_sha256: string;
  leaf_hash: string;
  batch_id: string | null;
  merkle_root: string | null;
  merkle_proof: string[] | null;
  merkle_index: number | null;
  ipfs_cid: string | null;
  is_encrypted: boolean;
  issuance_status: "PENDING_APPROVAL" | "ISSUED" | "REVOKED" | "FAILED";
  tx_hash: string;
  chain_id: number;
  contract_address: string;
  block_number: number | null;
  institutional_signer: string;
  prepared_by: string;
  approved_by: string;
  idempotency_key: string | null;
  created_at: string;
}

export interface DbRevocation {
  id: string;
  certificate_id: string;
  institution_id: string;
  reason: string;
  revoker_member_id: string;
  revoker_email: string;
  tx_hash: string;
  revoked_at: string;
}

export interface DbRateLimit {
  identifier: string;
  failed_attempts: number;
  window_start: string;
  locked_until: string | null;
  updated_at: string;
}

export interface DbAuditLog {
  id: string;
  actor_member_id: string | null;
  actor_email: string;
  institution_id: string | null;
  action: string;
  record_ref: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface PersistentDbAdapter {
  findInstitutionByIdentifierOrCode(
    codeOrIdentifier: string
  ): Promise<DbInstitution | null>;
  findMemberByEmail(
    institutionId: string,
    email: string
  ): Promise<DbInstitutionMember | null>;
  checkRateLimit(
    identifier: string
  ): Promise<{ allowed: boolean; retryAfterSeconds: number }>;
  recordAuthFailure(identifier: string): Promise<void>;
  clearAuthFailures(identifier: string): Promise<void>;
  createPendingBatch(batch: {
    id: string;
    institutionId: string;
    universityCode: number;
    merkleRoot: string;
    proposerMemberId: string;
    proposerEmail: string;
    payload: DbBatchCertificatePayload[];
    idempotencyKey: string;
  }): Promise<DbIssuanceBatch>;
  listBatchesForInstitution(institutionId: string): Promise<DbIssuanceBatch[]>;
  getBatchById(
    batchId: string,
    institutionId: string
  ): Promise<DbIssuanceBatch | null>;
  approveOrRejectBatch(params: {
    batchId: string;
    institutionId: string;
    approverMemberId: string;
    approverEmail: string;
    approverRole: MemberRole;
    decision: "APPROVED" | "REJECTED";
    reason?: string;
  }): Promise<DbIssuanceBatch>;
  markBatchSubmitting(
    batchId: string,
    institutionId: string,
    txHash?: string
  ): Promise<DbIssuanceBatch>;
  confirmBatchAndInsertCertificates(params: {
    batchId: string;
    institutionId: string;
    institutionName: string;
    institutionalSigner: string;
    txHash: string;
    chainId: number;
    contractAddress: string;
    blockNumber: number | null;
    approvedBy: string;
  }): Promise<DbCertificate[]>;
  markBatchFailed(
    batchId: string,
    institutionId: string,
    reason: string
  ): Promise<void>;
  getCertificateByIdOrHash(query: {
    id?: string;
    hash?: string;
  }): Promise<{ cert: DbCertificate; revocation: DbRevocation | null } | null>;
  listCertificatesForInstitution(
    institutionId: string,
    options?: { limit?: number; offset?: number }
  ): Promise<DbCertificate[]>;
  listAuditLogsForInstitution?(
    institutionId: string,
    limit?: number
  ): Promise<DbAuditLog[]>;
  listCertificatesByStudentRoll(
    universityCode: number,
    studentRoll: string
  ): Promise<DbCertificate[]>;
  revokeCertificate(params: {
    certificateId: string;
    institutionId: string;
    revokerMemberId: string;
    revokerEmail: string;
    revokerRole: MemberRole;
    reason: string;
    txHash: string;
  }): Promise<DbRevocation>;
  writeAuditLog(entry: {
    actorMemberId: string | null;
    actorEmail: string;
    institutionId: string | null;
    action: string;
    recordRef: string;
    metadata?: Record<string, unknown>;
  }): Promise<void>;
}

const RATE_LIMIT_MAX_FAILURES = 5;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_LOCK_MS = 15 * 60 * 1000;

export function isDatabaseConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

class SupabasePostgrestAdapter implements PersistentDbAdapter {
  private readonly baseUrl: string;
  private readonly serviceKey: string;

  constructor(url: string, serviceKey: string) {
    this.baseUrl = url.replace(/\/+$/, "");
    this.serviceKey = serviceKey;
  }

  private async request<T>(
    path: string,
    init?: RequestInit & { prefer?: string }
  ): Promise<T> {
    const headers = new Headers(init?.headers);
    headers.set("apikey", this.serviceKey);
    if (!this.serviceKey.startsWith("sb_")) {
      headers.set("Authorization", `Bearer ${this.serviceKey}`);
    }
    headers.set("Content-Type", "application/json");
    if (init?.prefer) {
      headers.set("Prefer", init.prefer);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${this.baseUrl}/rest/v1/${path}`, {
        ...init,
        headers,
        signal: controller.signal,
        cache: "no-store",
      });

      const text = await res.text();
      const parsed = text ? JSON.parse(text) : null;

      if (!res.ok) {
        const msg =
          (parsed && (parsed.message || parsed.error || parsed.details)) ||
          `Database request failed (${res.status})`;
        if (res.status === 409 || String(parsed?.code) === "23505") {
          throw new DatabaseConflictError(msg);
        }
        throw new Error(msg);
      }

      return parsed as T;
    } finally {
      clearTimeout(timeout);
    }
  }

  async findInstitutionByIdentifierOrCode(
    codeOrIdentifier: string
  ): Promise<DbInstitution | null> {
    const trimmed = codeOrIdentifier.trim();
    if (!trimmed) return null;
    const isNum = /^\d+$/.test(trimmed);
    const filter = isNum
      ? `or=(university_code.eq.${encodeURIComponent(trimmed)},identifier.eq.${encodeURIComponent(trimmed)})`
      : `identifier=eq.${encodeURIComponent(trimmed)}`;

    const rows = await this.request<DbInstitution[]>(
      `institutions?${filter}&limit=1`
    );
    return rows[0] || null;
  }

  async findMemberByEmail(
    institutionId: string,
    email: string
  ): Promise<DbInstitutionMember | null> {
    const rows = await this.request<DbInstitutionMember[]>(
      `institution_members?institution_id=eq.${encodeURIComponent(institutionId)}&email=eq.${encodeURIComponent(email.trim().toLowerCase())}&limit=1`
    );
    return rows[0] || null;
  }

  async checkRateLimit(
    identifier: string
  ): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
    const rows = await this.request<DbRateLimit[]>(
      `auth_rate_limits?identifier=eq.${encodeURIComponent(identifier)}&limit=1`
    );
    const rec = rows[0];
    if (!rec || !rec.locked_until) {
      return { allowed: true, retryAfterSeconds: 0 };
    }
    const lockUntilMs = new Date(rec.locked_until).getTime();
    const now = Date.now();
    if (lockUntilMs > now) {
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil((lockUntilMs - now) / 1000),
      };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }

  async recordAuthFailure(identifier: string): Promise<void> {
    const rows = await this.request<DbRateLimit[]>(
      `auth_rate_limits?identifier=eq.${encodeURIComponent(identifier)}&limit=1`
    );
    const now = new Date();
    const existing = rows[0];
    const windowValid =
      existing &&
      now.getTime() - new Date(existing.window_start).getTime() <
        RATE_LIMIT_WINDOW_MS;

    const nextAttempts = windowValid ? existing.failed_attempts + 1 : 1;
    const windowStart = windowValid ? existing.window_start : now.toISOString();
    const lockedUntil =
      nextAttempts >= RATE_LIMIT_MAX_FAILURES
        ? new Date(now.getTime() + RATE_LIMIT_LOCK_MS).toISOString()
        : null;

    await this.request<DbRateLimit[]>("auth_rate_limits", {
      method: "POST",
      prefer: "resolution=merge-duplicates",
      body: JSON.stringify({
        identifier,
        failed_attempts: nextAttempts,
        window_start: windowStart,
        locked_until: lockedUntil,
        updated_at: now.toISOString(),
      }),
    });
  }

  async clearAuthFailures(identifier: string): Promise<void> {
    await this.request(
      `auth_rate_limits?identifier=eq.${encodeURIComponent(identifier)}`,
      { method: "DELETE" }
    );
  }

  async createPendingBatch(batch: {
    id: string;
    institutionId: string;
    universityCode: number;
    merkleRoot: string;
    proposerMemberId: string;
    proposerEmail: string;
    payload: DbBatchCertificatePayload[];
    idempotencyKey: string;
  }): Promise<DbIssuanceBatch> {
    // Idempotency return if already submitted with same key for this institution
    const existing = await this.request<DbIssuanceBatch[]>(
      `issuance_batches?idempotency_key=eq.${encodeURIComponent(batch.idempotencyKey)}&institution_id=eq.${encodeURIComponent(batch.institutionId)}&limit=1`
    );
    if (existing[0]) {
      return existing[0];
    }

    const created = await this.request<DbIssuanceBatch[]>("issuance_batches", {
      method: "POST",
      prefer: "return=representation",
      body: JSON.stringify({
        id: batch.id,
        institution_id: batch.institutionId,
        university_code: batch.universityCode,
        merkle_root: batch.merkleRoot.toLowerCase(),
        certificate_count: batch.payload.length,
        proposer_member_id: batch.proposerMemberId,
        proposer_email: batch.proposerEmail,
        status: "PENDING_APPROVAL",
        payload_json: batch.payload,
        idempotency_key: batch.idempotencyKey,
      }),
    });

    await this.writeAuditLog({
      actorMemberId: batch.proposerMemberId,
      actorEmail: batch.proposerEmail,
      institutionId: batch.institutionId,
      action: "BATCH_PROPOSED",
      recordRef: batch.id,
      metadata: {
        merkleRoot: batch.merkleRoot,
        certificateCount: batch.payload.length,
      },
    });

    return created[0];
  }

  async listBatchesForInstitution(
    institutionId: string
  ): Promise<DbIssuanceBatch[]> {
    return this.request<DbIssuanceBatch[]>(
      `issuance_batches?institution_id=eq.${encodeURIComponent(institutionId)}&order=created_at.desc`
    );
  }

  async getBatchById(
    batchId: string,
    institutionId: string
  ): Promise<DbIssuanceBatch | null> {
    const rows = await this.request<DbIssuanceBatch[]>(
      `issuance_batches?id=eq.${encodeURIComponent(batchId)}&institution_id=eq.${encodeURIComponent(institutionId)}&limit=1`
    );
    return rows[0] || null;
  }

  async approveOrRejectBatch(params: {
    batchId: string;
    institutionId: string;
    approverMemberId: string;
    approverEmail: string;
    approverRole: MemberRole;
    decision: "APPROVED" | "REJECTED";
    reason?: string;
  }): Promise<DbIssuanceBatch> {
    if (!["REGISTRAR", "ADMIN"].includes(params.approverRole)) {
      throw new DatabaseAuthorizationError(
        "Only an authenticated Registrar can approve or reject batches."
      );
    }

    await this.request("rpc/approve_issuance_batch", {
      method: "POST",
      body: JSON.stringify({
        p_batch_id: params.batchId,
        p_institution_id: params.institutionId,
        p_approver_member_id: params.approverMemberId,
        p_approver_email: params.approverEmail,
        p_decision: params.decision,
        p_reason: params.reason || null,
      }),
    });

    const updated = await this.getBatchById(params.batchId, params.institutionId);
    if (!updated) throw new Error("Batch missing after approval");
    return updated;
  }

  async markBatchSubmitting(
    batchId: string,
    institutionId: string,
    txHash?: string
  ): Promise<DbIssuanceBatch> {
    const allowedStates = txHash
      ? "in.(APPROVED,SUBMITTING,FAILED)"
      : "eq.APPROVED";
    const rows = await this.request<DbIssuanceBatch[]>(
      `issuance_batches?id=eq.${encodeURIComponent(batchId)}&institution_id=eq.${encodeURIComponent(institutionId)}&status=${allowedStates}`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body: JSON.stringify({
          status: "SUBMITTING",
          ...(txHash ? { tx_hash: txHash } : {}),
          updated_at: new Date().toISOString(),
        }),
      }
    );
    if (!rows[0]) {
      throw new DatabaseConflictError(
        "Batch is not in APPROVED/reconcilable state or is already confirmed."
      );
    }
    return rows[0];
  }

  async confirmBatchAndInsertCertificates(params: {
    batchId: string;
    institutionId: string;
    institutionName: string;
    institutionalSigner: string;
    txHash: string;
    chainId: number;
    contractAddress: string;
    blockNumber: number | null;
    approvedBy: string;
  }): Promise<DbCertificate[]> {
    const batch = await this.getBatchById(params.batchId, params.institutionId);
    if (!batch) throw new Error("Batch not found");
    if (batch.status === "CONFIRMED") {
      return this.request<DbCertificate[]>(
        `certificates?batch_id=eq.${encodeURIComponent(params.batchId)}`
      );
    }

    const records = batch.payload_json.map((item) => ({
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
      document_sha256: item.documentSha256.toLowerCase(),
      leaf_hash: item.leafHash.toLowerCase(),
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
    }));

    const inserted = await this.request<DbCertificate[]>("certificates", {
      method: "POST",
      prefer: "return=representation",
      body: JSON.stringify(records),
    });

    await this.request(
      `issuance_batches?id=eq.${encodeURIComponent(params.batchId)}&institution_id=eq.${encodeURIComponent(params.institutionId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          status: "CONFIRMED",
          tx_hash: params.txHash,
          chain_id: params.chainId,
          contract_address: params.contractAddress,
          updated_at: new Date().toISOString(),
        }),
      }
    );

    return inserted;
  }

  async markBatchFailed(
    batchId: string,
    institutionId: string,
    reason: string
  ): Promise<void> {
    await this.request(
      `issuance_batches?id=eq.${encodeURIComponent(batchId)}&institution_id=eq.${encodeURIComponent(institutionId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          status: "FAILED",
          updated_at: new Date().toISOString(),
        }),
      }
    );
    await this.writeAuditLog({
      actorMemberId: null,
      actorEmail: "system",
      institutionId,
      action: "BATCH_ONCHAIN_FAILED",
      recordRef: batchId,
      metadata: { reason },
    });
  }

  async getCertificateByIdOrHash(query: {
    id?: string;
    hash?: string;
  }): Promise<{ cert: DbCertificate; revocation: DbRevocation | null } | null> {
    let certRows: DbCertificate[] = [];
    if (query.id) {
      certRows = await this.request<DbCertificate[]>(
        `certificates?id=ilike.${encodeURIComponent(query.id.trim())}&limit=1`
      );
    }
    if (certRows.length === 0 && query.hash) {
      const normalized = query.hash.trim().toLowerCase();
      const withPrefix = normalized.startsWith("0x")
        ? normalized
        : `0x${normalized}`;
      certRows = await this.request<DbCertificate[]>(
        `certificates?document_sha256=eq.${encodeURIComponent(withPrefix)}&limit=1`
      );
    }
    const cert = certRows[0];
    if (!cert) return null;

    const revRows = await this.request<DbRevocation[]>(
      `revocations?certificate_id=eq.${encodeURIComponent(cert.id)}&limit=1`
    );
    return { cert, revocation: revRows[0] || null };
  }

  async listCertificatesForInstitution(
    institutionId: string,
    options?: { limit?: number; offset?: number }
  ): Promise<DbCertificate[]> {
    const limit = Math.min(Math.max(options?.limit ?? 100, 1), 200);
    const offset = Math.max(options?.offset ?? 0, 0);
    return this.request<DbCertificate[]>(
      `certificates?institution_id=eq.${encodeURIComponent(institutionId)}&order=created_at.desc&limit=${limit}&offset=${offset}`
    );
  }

  async listAuditLogsForInstitution(
    institutionId: string,
    limit = 25
  ): Promise<DbAuditLog[]> {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    return this.request<DbAuditLog[]>(
      `audit_logs?institution_id=eq.${encodeURIComponent(institutionId)}&order=created_at.desc&limit=${safeLimit}`
    );
  }

  async listCertificatesByStudentRoll(
    universityCode: number,
    studentRoll: string
  ): Promise<DbCertificate[]> {
    return this.request<DbCertificate[]>(
      `certificates?university_code=eq.${universityCode}&student_roll=ilike.${encodeURIComponent(studentRoll.trim())}&order=created_at.desc`
    );
  }

  async revokeCertificate(params: {
    certificateId: string;
    institutionId: string;
    revokerMemberId: string;
    revokerEmail: string;
    revokerRole: MemberRole;
    reason: string;
    txHash: string;
  }): Promise<DbRevocation> {
    if (!["REGISTRAR", "ADMIN"].includes(params.revokerRole)) {
      throw new DatabaseAuthorizationError(
        "Only an authorized Registrar or Admin can revoke credentials."
      );
    }

    const existing = await this.request<DbCertificate[]>(
      `certificates?id=eq.${encodeURIComponent(params.certificateId)}&institution_id=eq.${encodeURIComponent(params.institutionId)}&limit=1`
    );
    const cert = existing[0];
    if (!cert) {
      throw new DatabaseAuthorizationError(
        "Certificate not found within your institution."
      );
    }
    if (cert.issuance_status === "REVOKED") {
      throw new DatabaseConflictError("Certificate is already revoked.");
    }

    const revRows = await this.request<DbRevocation[]>("revocations", {
      method: "POST",
      prefer: "return=representation",
      body: JSON.stringify({
        certificate_id: cert.id,
        institution_id: params.institutionId,
        reason: params.reason.trim(),
        revoker_member_id: params.revokerMemberId,
        revoker_email: params.revokerEmail,
        tx_hash: params.txHash,
      }),
    });

    await this.request(
      `certificates?id=eq.${encodeURIComponent(cert.id)}&institution_id=eq.${encodeURIComponent(params.institutionId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ issuance_status: "REVOKED" }),
      }
    );

    await this.writeAuditLog({
      actorMemberId: params.revokerMemberId,
      actorEmail: params.revokerEmail,
      institutionId: params.institutionId,
      action: "CERTIFICATE_REVOKED",
      recordRef: cert.id,
      metadata: { reason: params.reason.trim(), txHash: params.txHash },
    });

    return revRows[0];
  }

  async writeAuditLog(entry: {
    actorMemberId: string | null;
    actorEmail: string;
    institutionId: string | null;
    action: string;
    recordRef: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await this.request("audit_logs", {
      method: "POST",
      body: JSON.stringify({
        actor_member_id: entry.actorMemberId,
        actor_email: entry.actorEmail,
        institution_id: entry.institutionId,
        action: entry.action,
        record_ref: entry.recordRef,
        metadata: entry.metadata || {},
      }),
    });
  }
}

let customTestAdapter: PersistentDbAdapter | null = null;

export function setTestDbAdapter(adapter: PersistentDbAdapter | null) {
  customTestAdapter = adapter;
}

export function getPersistentDb(): PersistentDbAdapter {
  if (customTestAdapter) {
    return customTestAdapter;
  }
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new DatabaseNotConfiguredError();
  }
  return new SupabasePostgrestAdapter(url, serviceKey);
}
