# FileOk — Hybrid Web2/Web3 Academic Credential Verification Platform

Client-side SHA-256 credential fingerprinting, two-person institutional governance, Merkle Tree batch anchoring, AES-256-GCM encrypted IPFS pinning, and Arbitrum Sepolia smart contract verification with zero mandatory wallet friction for students and recruiters.

---

## 1. Problem Statement & Solution Overview

Traditional degree verification relies on slow manual registrar phone calls or unsecured PDF scans that can be forged in seconds with any PDF editor. Conversely, pure blockchain dApps force universities, students, and recruiters to manage crypto wallets and expose private student grades (like CGPA) on public ledgers.

**FileOk** solves both problems using a **hybrid Web2 + Web3 architecture**:
- **Zero-upload document verification:** Browsers compute deterministic **SHA-256** fingerprints locally—no document file leaves the recruiter's device to verify authenticity.
- **Selective privacy (`Hide CGPA`):** Students can share portable verification links and QR codes that mask numeric CGPA scores while still proving authenticity via salted commitments.
- **Two-person institutional governance:** An **Exam Clerk** proposes credentials/batches, and a **distinct Registrar** approves and anchors them—enforced at both the PostgreSQL RPC level and inside `CertificateRegistry.sol`.
- **Gas-efficient Merkle batching:** Hundreds of graduate records compress into a single 32-byte `merkleRoot` anchored on-chain (`FILEOK-MERKLE-SHA256-V1`), allowing $O(\log N)$ inclusion proofs.
- **Fail-closed honesty:** If the database, blockchain RPC, or contract bytecode is unavailable, FileOk returns explicit `UNABLE_TO_VERIFY` errors (HTTP `503`) rather than silently faking authenticity.

---

## 2. Technology Stack

- **Frontend Framework:** Next.js 16 (`App Router`, Turbopack), React 19, TypeScript 5
- **Styling & UI:** Tailwind CSS v4 (`@tailwindcss/turbopack`, CSS variables in `src/app/globals.css`), `lucide-react`
- **Web3 & Blockchain:** `viem` (`createPublicClient`, `createWalletClient`, `parseEventLogs`) targeting Arbitrum Sepolia (`Chain ID 421614`), Solidity `0.8.20` (`contracts/CertificateRegistry.sol`)
- **Cryptography:** Web Crypto API (`crypto.subtle` SHA-256 + AES-256-GCM), deterministic Merkle trees (`src/lib/merkle.ts`), Node `crypto.scrypt` + HMAC-SHA256 sessions (`src/lib/auth.ts`)
- **Persistence & Storage:** PostgreSQL via Supabase PostgREST API + Row Level Security (`supabase/migrations/001_fileok_v3.sql`), raw Pinata REST API (`src/app/api/ipfs/upload/route.ts`)
- **Document & QR Utilities:** `papaparse` (CSV batches), `jspdf` (certified degree PDFs & HR Clearance Reports), `qrcode` (QR generation), `html5-qrcode` (webcam scanner)

---

## 3. System Architecture Diagram

```mermaid
flowchart LR
    subgraph Client["Browser Client (Next.js App Router)"]
        VerifyUI["Verify Portal & 7-Step Journey"]
        StudentUI["Student Hub & QR + Hide CGPA"]
        AdminUI["Institution Portal (Clerk / Registrar)"]
        TamperUI["Interactive Tamper Lab"]
        LocalCrypto["crypto.ts (SHA-256) + encryption.ts (AES-GCM)"]
    end

    subgraph API["Next.js Route Handlers"]
        AuthAPI["POST/GET/DELETE /api/institution/auth"]
        BatchAPI["GET/POST/PATCH /api/batches"]
        CertAPI["GET/POST /api/certificates"]
        VerifyAPI["POST /api/verify"]
        IpfsAPI["POST /api/ipfs/upload"]
        HealthAPI["GET /api/health"]
    end

    subgraph Web2["Persistent Storage"]
        DB["Supabase PostgreSQL + RLS + approve_issuance_batch()"]
        Pinata["Pinata IPFS (Encrypted .enc Blobs Only)"]
    end

    subgraph Web3["Blockchain Layer (Arbitrum Sepolia)"]
        RPC["Arbitrum Sepolia RPC via viem"]
        Contract["CertificateRegistry.sol (RBAC + Two-Person + Merkle + Revoke)"]
    end

    Client -->|"HTTPS + HttpOnly Session Cookie"| API
    Client -->|"Client-side AES-256-GCM"| IpfsAPI
    Client -.->|"Testnet Wallet Sign (EIP-1193)"| RPC
    AuthAPI --> DB
    BatchAPI --> DB
    CertAPI --> DB
    VerifyAPI --> DB
    IpfsAPI --> Pinata
    BatchAPI -->|"Receipt + parseEventLogs"| RPC
    CertAPI -->|"Revocation Log Check"| RPC
    VerifyAPI -->|"On-Chain Proof Check"| RPC
    HealthAPI --> DB
    HealthAPI --> RPC
    RPC --> Contract
```

### Module Boundaries
- **`src/lib/crypto.ts`**: Deterministic field normalization (`canonicalizeCredential`) and Web Crypto `SHA-256` hashing (`computeDigitalFingerprint`, `hashArrayBuffer`, `hashFile`).
- **`src/lib/merkle.ts`**: Sorted-pair `SHA-256` Merkle tree construction (`buildMerkleTree`) and inclusion verification (`verifyMerkleInclusion`) with domain separation (`0x00` leaves, `0x01` internal nodes) matching Solidity `computeLeafHash` / `_hashMerklePair`.
- **`src/lib/encryption.ts`**: Client-side `AES-256-GCM` encryption (`encryptBytesAesGcm` / `decryptBytesAesGcm`) so private credential blobs are encrypted before reaching Pinata IPFS.
- **`src/lib/auth.ts`**: Salted `scrypt` password/access-code verification (`hashCredentialSecret` / `verifyCredentialSecret`) and HMAC-SHA256 `HttpOnly` session cookies.
- **`src/lib/db.ts`**: Persistent Supabase PostgREST adapter (`SupabasePostgrestAdapter`) with fail-closed `DatabaseNotConfiguredError` (`503`) and test dependency injection.
- **`src/lib/web3.ts`**: Strict EIP-55 address normalization (`getContractAddress`), bytecode verification (`assertContractDeployed`), `proposeBatchOnChain`, `approveAndAnchorBatchOnChain`, `revokeCertificateOnChain`, and `verifyMerkleCertificateOnChain`.

---

## 4. Core Protocol Flows

### Certificate Issuance Flow (Two-Person + Merkle + On-Chain)

```mermaid
sequenceDiagram
    actor Clerk as Exam Clerk
    participant UI as Institution Portal
    participant IPFS as Pinata IPFS API
    participant API as /api/batches
    participant DB as Supabase PostgreSQL
    actor Registrar as Registrar (Distinct User)
    participant Chain as CertificateRegistry.sol

    Clerk->>UI: Upload CSV / Fill Single Degree + Optional Document
    UI->>IPFS: AES-256-GCM Encrypt & POST /api/ipfs/upload
    IPFS-->>UI: Return content CID
    UI->>API: POST /api/batches (with x-idempotency-key)
    API->>DB: Compute SHA-256 + Merkle Root, save PENDING_APPROVAL
    Registrar->>API: PATCH /api/batches (action: approve)
    API->>DB: RPC approve_issuance_batch (proposer != approver)
    DB-->>API: Status -> APPROVED
    Registrar->>Chain: Wallet sign proposeBatch / approveAndAnchorBatch
    Chain-->>UI: Return confirmed txHash
    UI->>API: PATCH /api/batches (action: confirm / reconcile, txHash)
    API->>Chain: Verify receipt.status, contractAddr & event logs
    API->>DB: Mark CONFIRMED & insert issued certificates
```

### Public 7-Step Verification Flow

```mermaid
flowchart TD
    A["1. Drop PDF/JPG/PNG, Scan QR, or Enter Cert ID"] --> B["2. Compute Browser SHA-256 Fingerprint"]
    B --> C["3. POST /api/verify -> Locate Record in PostgreSQL"]
    C --> D{"Hash Matches Stored Record?"}
    D -- "No" --> T["TAMPERED / INVALID"]
    D -- "Yes" --> E["4. Verify SHA-256 Merkle Inclusion Proof"]
    E --> F["5. Check Smart Contract on Arbitrum Sepolia via viem"]
    F --> G{"RPC + Contract Available?"}
    G -- "No" --> U["UNABLE_TO_VERIFY (HTTP 503)"]
    G -- "Yes" --> H["6. Check Revocation Registry"]
    H --> I{"Is Active?"}
    I -- "Revoked" --> R["REVOKED (Show Senate Reason)"]
    I -- "Valid" --> V["7. VERIFIED (Download HR Clearance PDF)"]
```

### Merkle Tree Batch Structure (`FILEOK-MERKLE-SHA256-V1`)

```mermaid
flowchart TD
    Root["Merkle Root (32-byte SHA-256 stored on-chain)"]
    N12["Internal Node 0x01 || H_A || H_B"]
    N34["Internal Node 0x01 || H_C || H_D"]
    L1["Leaf 1: sha256(0x00 || certId1 || docHash1 || uniCode)"]
    L2["Leaf 2: sha256(0x00 || certId2 || docHash2 || uniCode)"]
    L3["Leaf 3: sha256(0x00 || certId3 || docHash3 || uniCode)"]
    L4["Leaf 4: sha256(0x00 || certId4 || docHash4 || uniCode)"]

    Root --> N12
    Root --> N34
    N12 --> L1
    N12 --> L2
    N34 --> L3
    N34 --> L4
```

Domain separation prefixes (`0x00` for leaves, `0x01` for sorted child pairs) prevent second-preimage attacks where an attacker submits an internal hash as a leaf. Verifying any single graduate's degree requires only $\log_2(N)$ sibling hashes instead of storing $N$ full records individually on-chain.

---

## 5. Smart Contract, Database & IPFS Architecture

### Smart Contract Overview (`contracts/CertificateRegistry.sol`)
- **Institution-Scoped RBAC:** `universities`, `institutionIssuers`, `institutionRegistrars`, and `institutionRevokers` isolate privileges strictly by `universityCode`. A Registrar from Institution `2091` cannot approve or revoke records belonging to Institution `1042`.
- **Two-Person On-Chain Enforcement:** `proposeBatch` records a `BatchProposal` (`PENDING_APPROVAL`), and `approveAndAnchorBatch` requires a distinct registrar (`msg.sender != p.proposer`) to anchor `merkleBatches[_merkleRoot]` and emit `MerkleBatchAnchored`.
- **Replay & Bound Guards:** Rejects zero hashes, empty IDs, batches larger than `MAX_BATCH_SIZE = 200`, duplicate certificate IDs/hashes, and duplicate batch proposals/roots.
- **Deployment Reality:** Contract bytecode is **not yet deployed** at the default placeholder `0x35Fa2dbBea215e9110b6e80B2A6dE58F5c01009E` on Arbitrum Sepolia (Chain ID `421614`), and Solidity compilation tools (`solc` / `forge` / `hardhat`) are not bundled in this Node.js repo. See [DEPLOYMENT.md](file:///c:/Users/TAJ/Desktop/blockchain/docs/DEPLOYMENT.md) for deployment steps.

### Database Architecture (`supabase/migrations/001_fileok_v3.sql`)
- **8 Relational Tables:** `institutions`, `institution_members`, `issuance_batches`, `batch_approvals`, `certificates`, `revocations`, `audit_logs`, `auth_rate_limits`.
- **Relational Integrity:** Foreign keys with `ON DELETE RESTRICT` across issued records, approvals, and revocations; unique constraints on `document_sha256`, `merkle_root`, `idempotency_key`, and `(institution_id, student_roll, degree, graduation_year)`.
- **Row Level Security:** Enabled on all 8 tables; direct `anon`/`authenticated` clients can only `SELECT` public `ISSUED`/`REVOKED` certificates, while writes execute through server-side Next.js APIs and `SECURITY DEFINER` function `approve_issuance_batch`.

### IPFS Integration (`src/app/api/ipfs/upload/route.ts`)
- Uses native `fetch` against `https://api.pinata.cloud/pinning/pinFileToIPFS` with retries and 10s timeouts.
- Enforces active institution session (`401`), `<= 5 MB` file size limit, MIME allowlist, and mandatory `isEncrypted === "true"` check so plaintext academic PDFs are never uploaded to public IPFS.

---

## 6. Installation, Environment & Local Development

### Prerequisites
- Node.js `>= 20` (tested on `v26.13.0`)
- Supabase PostgreSQL project (for persistent mode; Demo Sandbox works without credentials)
- Pinata API JWT (for encrypted IPFS pinning)
- Browser EIP-1193 wallet (MetaMask/Rabby) + Arbitrum Sepolia ETH (for live Testnet transactions)

### Setup
```bash
git clone https://github.com/pantheraleo262-ops/fileOK.git
cd fileOK
npm install
cp .env.example .env.local
```

Configure server-only and public variables in `.env.local` (never commit `.env.local`):
- `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY` — PostgreSQL access (server-only)
- `AUTH_SESSION_SECRET` — 64-character random hex secret for HMAC `HttpOnly` sessions
- `PINATA_JWT` — Pinata API JWT (server-only)
- `NEXT_PUBLIC_CONTRACT_ADDRESS` — Deployed `CertificateRegistry.sol` EIP-55 address
- `NEXT_PUBLIC_RPC_URL` & `NEXT_PUBLIC_CHAIN_ID` — Defaults to `https://sepolia-rollup.arbitrum.io/rpc` & `421614`

Apply the database schema and seed staff accounts using [DATABASE_SETUP.md](file:///c:/Users/TAJ/Desktop/blockchain/docs/DATABASE_SETUP.md), then start the dev server:

```bash
npm run dev
```

Visit `http://localhost:3000`. Use **Demo Mode** for instant offline demonstration with synthetic sample records, or toggle **Testnet** after deploying the contract and configuring `.env.local`. Check service readiness anytime at `GET /api/health`.

---

## 7. Testing, Static Analysis & Benchmarks

### Automated Commands
```bash
npm test                 # Node test runner (core crypto + V3 API/security integration tests)
npx tsc --noEmit         # TypeScript strict type checking
npm run lint             # ESLint across app, tests, and benchmarks
npm run build            # Production Next.js Turbopack build
npm run benchmark        # Reproducible scaling & file-hash throughput benchmarks
npm audit                # Dependency vulnerability check
```

### Benchmark Results (`benchmarks/run.ts`)
Measured locally on **Node `v26.13.0`**, **`win32 10.0.26200 (x64)`**, **`Intel(R) Core(TM) i5-8350U CPU @ 1.70GHz (8 logical cores)`**, **`7.84 GB RAM`**:

| Batch Size | Hash Total (ms) | Hash / Item (µs) | Proof Round-Trip (ms) | Avg Proof Size (bytes) | 1,000 Verify Queries (ms) | Verify / Query (µs) | Heap Used (MB) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 3.75 | 375.11 | 8.92 | 719 | 1.78 | 1.78 | 10.44 |
| 100 | 17.35 | 173.51 | 4.04 | 720 | 0.92 | 0.92 | 10.61 |
| 1,000 | 152.46 | 152.46 | 24.85 | 722 | 1.04 | 1.04 | 12.22 |
| 10,000 | 1,740.50 | 174.05 | 227.97 | 723 | 2.33 | 2.33 | 27.42 |

**Binary File SHA-256 Throughput (`hashArrayBuffer`, 20 iterations):**
- **1 MB Payload:** `9.97 ms` avg (`100.3 MB/s`)
- **5 MB Payload:** `59.20 ms` avg (`84.5 MB/s`)

---

## 8. Production Deployment & Rollback

See the step-by-step release runbook in [DEPLOYMENT.md](file:///c:/Users/TAJ/Desktop/blockchain/docs/DEPLOYMENT.md) covering Vercel deployment, Supabase migration, Pinata secrets, contract deployment, smoke verification via `/api/health`, and rollback procedures.

---

## 9. Known Limitations

1. **Contract Bytecode Pending Deployment:** The configured Arbitrum Sepolia address (`0x35Fa2dbBea215e9110b6e80B2A6dE58F5c01009E`) currently has zero deployed bytecode. Solidity compilation and EVM unit tests require installing Foundry (`forge`) or Hardhat externally.
2. **External Credentials Required for Live Mode:** Without `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `PINATA_JWT`, server APIs fail closed (`503`) while the UI offers isolated Demo Mode using synthetic sample data.
3. **Clerk On-Chain Signing Step:** When an Exam Clerk submits a batch via the UI, it stages in PostgreSQL (`POST /api/batches`). Full two-wallet on-chain execution (`BatchProposed` followed by `MerkleBatchAnchored`) requires the Clerk's browser wallet (or an issuer script) to call `proposeBatch` on-chain before the Registrar calls `approveAndAnchorBatch`.

---

## 10. Beginner-Friendly Technical Glossary

- **SHA-256 Fingerprint:** A unique 64-character hex code computed mathematically from a file or credential fields. Changing even a single comma or digit produces a completely different fingerprint.
- **Canonicalization:** Formatting JSON fields into an exact alphabetical order and clean spacing so identical degree data always produces the exact same SHA-256 fingerprint.
- **Merkle Tree & Merkle Root:** A tree of hashes that combines hundreds of student degree fingerprints pairwise into one 32-byte summary hash (**Merkle Root**). Saving one root on the blockchain proves every degree in the batch without paying gas fees for each individual student.
- **Smart Contract (`CertificateRegistry.sol`):** Program code living on a blockchain that checks permissions (who belongs to which university, and ensuring two different people approve each batch) before saving or revoking hashes.
- **Arbitrum Sepolia & Testnet vs. Demo Mode:** Arbitrum Sepolia is a free public Ethereum test network (`Chain ID 421614`). **Demo Mode** runs locally with synthetic data so judges can test FileOk immediately with zero wallets or API keys.
- **IPFS & Pinata (Encrypted):** A peer-to-peer file storage network addressed by content hashes (`CID`). FileOk encrypts files using **AES-256-GCM** inside your browser before uploading so raw student files are unreadable to the public.
- **Idempotency & Reconciliation:** Sending the same `x-idempotency-key` ensures double-clicking "Submit" never creates duplicate batches, and saving the transaction hash (`tx_hash`) during submission lets the portal **reconcile** database records if a network drop occurs mid-transaction.
