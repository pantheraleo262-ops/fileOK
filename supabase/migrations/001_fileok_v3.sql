-- FileOk V3 Persistent Schema (PostgreSQL / Supabase)
-- Run via Supabase SQL Editor or CLI migrations.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Institutions
CREATE TABLE IF NOT EXISTS institutions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  university_code INTEGER NOT NULL UNIQUE,
  access_code_hash TEXT NOT NULL,
  authorized_signer TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Institution Members (separate Clerk & Registrar identities)
CREATE TABLE IF NOT EXISTS institution_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('CLERK', 'REGISTRAR', 'ADMIN')),
  password_hash TEXT NOT NULL,
  signer_address TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DISABLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, email)
);

CREATE INDEX IF NOT EXISTS idx_members_institution_email
  ON institution_members (institution_id, email);

-- 3. Issuance Batches (Two-Person Approval & Merkle Root Tracking)
CREATE TABLE IF NOT EXISTS issuance_batches (
  id TEXT PRIMARY KEY,
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  university_code INTEGER NOT NULL,
  merkle_root TEXT NOT NULL UNIQUE,
  certificate_count INTEGER NOT NULL CHECK (certificate_count > 0 AND certificate_count <= 200),
  proposer_member_id UUID NOT NULL REFERENCES institution_members(id) ON DELETE RESTRICT,
  proposer_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL'
    CHECK (status IN ('PENDING_APPROVAL', 'APPROVED', 'SUBMITTING', 'CONFIRMED', 'FAILED', 'REJECTED')),
  payload_json JSONB NOT NULL,
  tx_hash TEXT,
  chain_id INTEGER,
  contract_address TEXT,
  idempotency_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_batches_institution_status
  ON issuance_batches (institution_id, status, created_at DESC);

-- 4. Batch Approvals (Distinct Second Approver)
CREATE TABLE IF NOT EXISTS batch_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id TEXT NOT NULL REFERENCES issuance_batches(id) ON DELETE CASCADE,
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  approver_member_id UUID NOT NULL REFERENCES institution_members(id) ON DELETE RESTRICT,
  approver_email TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('APPROVED', 'REJECTED')),
  reason TEXT,
  tx_hash TEXT,
  approved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (batch_id, approver_member_id)
);

-- 5. Certificates (Authoritative Issued Records)
CREATE TABLE IF NOT EXISTS certificates (
  id TEXT PRIMARY KEY,
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  university_code INTEGER NOT NULL,
  university_name TEXT NOT NULL,
  student_roll TEXT NOT NULL,
  student_name TEXT NOT NULL,
  degree TEXT NOT NULL,
  graduation_year INTEGER NOT NULL,
  cgpa NUMERIC(4,2) NOT NULL,
  honors TEXT NOT NULL,
  document_sha256 TEXT NOT NULL UNIQUE,
  leaf_hash TEXT NOT NULL,
  batch_id TEXT REFERENCES issuance_batches(id) ON DELETE RESTRICT,
  merkle_root TEXT,
  merkle_proof JSONB,
  merkle_index INTEGER,
  ipfs_cid TEXT,
  is_encrypted BOOLEAN NOT NULL DEFAULT FALSE,
  issuance_status TEXT NOT NULL DEFAULT 'ISSUED'
    CHECK (issuance_status IN ('PENDING_APPROVAL', 'ISSUED', 'REVOKED', 'FAILED')),
  tx_hash TEXT NOT NULL,
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  block_number BIGINT,
  institutional_signer TEXT NOT NULL,
  prepared_by TEXT NOT NULL,
  approved_by TEXT NOT NULL,
  idempotency_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, student_roll, degree, graduation_year)
);

CREATE INDEX IF NOT EXISTS idx_certificates_sha256
  ON certificates (document_sha256);
CREATE INDEX IF NOT EXISTS idx_certificates_inst_roll
  ON certificates (university_code, student_roll);

-- 6. Revocations
CREATE TABLE IF NOT EXISTS revocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  certificate_id TEXT NOT NULL UNIQUE REFERENCES certificates(id) ON DELETE RESTRICT,
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL,
  revoker_member_id UUID NOT NULL REFERENCES institution_members(id) ON DELETE RESTRICT,
  revoker_email TEXT NOT NULL,
  tx_hash TEXT NOT NULL,
  revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_member_id UUID REFERENCES institution_members(id) ON DELETE SET NULL,
  actor_email TEXT NOT NULL,
  institution_id UUID REFERENCES institutions(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  record_ref TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_institution
  ON audit_logs (institution_id, created_at DESC);

-- 8. Database-Backed Auth Rate Limiting
CREATE TABLE IF NOT EXISTS auth_rate_limits (
  identifier TEXT PRIMARY KEY,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Atomic Two-Person Approval Function (enforces distinct approver & role in DB)
CREATE OR REPLACE FUNCTION approve_issuance_batch(
  p_batch_id TEXT,
  p_institution_id UUID,
  p_approver_member_id UUID,
  p_approver_email TEXT,
  p_decision TEXT,
  p_reason TEXT DEFAULT NULL
)
RETURNS TABLE (
  batch_id TEXT,
  new_status TEXT,
  merkle_root TEXT,
  certificate_count INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_batch issuance_batches%ROWTYPE;
  v_member institution_members%ROWTYPE;
BEGIN
  IF p_decision NOT IN ('APPROVED', 'REJECTED') THEN
    RAISE EXCEPTION 'Invalid approval decision';
  END IF;

  SELECT * INTO v_member
  FROM institution_members
  WHERE id = p_approver_member_id
    AND institution_id = p_institution_id
    AND status = 'ACTIVE';

  IF NOT FOUND OR v_member.role NOT IN ('REGISTRAR', 'ADMIN') THEN
    RAISE EXCEPTION 'Unauthorized: active REGISTRAR role in same institution required';
  END IF;

  SELECT * INTO v_batch
  FROM issuance_batches
  WHERE id = p_batch_id
    AND institution_id = p_institution_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Batch not found for this institution';
  END IF;

  IF v_batch.status <> 'PENDING_APPROVAL' THEN
    RAISE EXCEPTION 'Replay rejected: batch is already in status %', v_batch.status;
  END IF;

  IF v_batch.proposer_member_id = p_approver_member_id THEN
    RAISE EXCEPTION 'Two-person violation: proposer cannot approve own batch';
  END IF;

  INSERT INTO batch_approvals (
    batch_id, institution_id, approver_member_id, approver_email, decision, reason
  ) VALUES (
    p_batch_id, p_institution_id, p_approver_member_id, p_approver_email, p_decision, p_reason
  );

  UPDATE issuance_batches
  SET status = CASE WHEN p_decision = 'APPROVED' THEN 'APPROVED' ELSE 'REJECTED' END,
      updated_at = NOW()
  WHERE id = p_batch_id;

  INSERT INTO audit_logs (
    actor_member_id, actor_email, institution_id, action, record_ref, metadata
  ) VALUES (
    p_approver_member_id,
    p_approver_email,
    p_institution_id,
    CASE WHEN p_decision = 'APPROVED' THEN 'BATCH_APPROVED' ELSE 'BATCH_REJECTED' END,
    p_batch_id,
    jsonb_build_object('reason', COALESCE(p_reason, ''))
  );

  RETURN QUERY
  SELECT v_batch.id,
         CASE WHEN p_decision = 'APPROVED' THEN 'APPROVED' ELSE 'REJECTED' END,
         v_batch.merkle_root,
         v_batch.certificate_count;
END;
$$;

-- Enable Row Level Security across all tables (server uses service_role key only)
ALTER TABLE institutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE institution_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE issuance_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE batch_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE revocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_rate_limits ENABLE ROW LEVEL SECURITY;

-- Public read-only verification view (non-sensitive verification lookup)
DROP POLICY IF EXISTS "Public read verified certificates" ON certificates;
CREATE POLICY "Public read verified certificates"
  ON certificates FOR SELECT
  TO anon, authenticated
  USING (issuance_status IN ('ISSUED', 'REVOKED'));
