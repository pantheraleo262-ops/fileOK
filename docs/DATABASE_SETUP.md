# Database Setup (Supabase / PostgreSQL)

FileOk V3 uses PostgreSQL via Supabase's PostgREST API with native `fetch` (zero additional npm SDKs).

## 1. Required Environment Variables

Configure these strictly server-side (never prefix secrets with `NEXT_PUBLIC_`):

```bash
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
AUTH_SESSION_SECRET=64-char-random-hex-secret
NEXT_PUBLIC_CONTRACT_ADDRESS=0x...
NEXT_PUBLIC_RPC_URL=https://sepolia-rollup.arbitrum.io/rpc
NEXT_PUBLIC_CHAIN_ID=421614
PINATA_JWT=your-pinata-jwt
```

## 2. Apply SQL Migration

Run [001_fileok_v3.sql](../supabase/migrations/001_fileok_v3.sql) in the Supabase SQL Editor or via Supabase CLI:

```bash
supabase db push
```

## 3. Provision Institutions & Separate Staff Accounts

Never use shared credentials or default passwords in production. Generate `scrypt` password/access-code hashes using Node:

```bash
node -e "
const crypto = require('node:crypto');
const hashSecret = (val) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(val, salt, 64).toString('hex');
  return 'scrypt:' + salt + ':' + derived;
};
console.log('AccessCodeHash:', hashSecret(process.argv[1]));
console.log('ClerkPasswordHash:', hashSecret(process.argv[2]));
console.log('RegistrarPasswordHash:', hashSecret(process.argv[3]));
" "HIGH-ENTROPY-INST-CODE" "CLERK-PASS" "REGISTRAR-PASS"
```

Insert the institution and two distinct staff identities (`CLERK` and `REGISTRAR`):

```sql
WITH inst AS (
  INSERT INTO institutions (identifier, name, short_name, university_code, access_code_hash, authorized_signer)
  VALUES (
    'INST-1042',
    'Example Technical University',
    'ETU',
    1042,
    '<AccessCodeHash>',
    '0xYourInstitutionalSignerAddress'
  )
  RETURNING id
)
INSERT INTO institution_members (institution_id, email, display_name, role, password_hash, signer_address)
SELECT id, 'clerk@institution.edu', 'Exam Clerk', 'CLERK', '<ClerkPasswordHash>', NULL FROM inst
UNION ALL
SELECT id, 'registrar@institution.edu', 'University Registrar', 'REGISTRAR', '<RegistrarPasswordHash>', '0xYourInstitutionalSignerAddress' FROM inst;
```
