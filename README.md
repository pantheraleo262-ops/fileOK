# FileOk

Client-side SHA-256 credential fingerprinting, selective-disclosure portable proofs, and EVM registry anchoring for verifiable academic records without mandatory wallet onboarding.

- **Live Demo:** `[Live Demo URL]`
- **Demo Walkthrough:** `[Demo GIF]`

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client["Browser Client (Next.js App Router)"]
        UI["Portals: Verify / Student / Institution / Pitch"]
        Crypto["crypto.ts (Web Crypto SHA-256 + Canonical JSON)"]
        Cred["credential.ts (Portable Proof + Salted Commitments)"]
        Local["storage.ts (localStorage Cache & Approval Queue)"]
        PDF["pdfGenerator.ts (jsPDF + QRCode)"]
        UI --> Crypto
        UI --> Cred
        UI --> Local
        UI --> PDF
    end

    subgraph Server["Next.js Route Handlers"]
        VerifyAPI["POST /api/verify"]
        AuthAPI["POST /api/institution/auth"]
        CertAPI["GET / POST /api/certificates"]
        Store["server-store.ts (In-Memory Map Registry)"]
        VerifyAPI --> Store
        AuthAPI --> Store
        CertAPI --> Store
    end

    subgraph Chain["EVM Layer (Arbitrum Sepolia)"]
        Web3["web3.ts (Viem Public/Wallet Clients)"]
        Contract["CertificateRegistry.sol (0x35Fa...009e)"]
        Web3 --> Contract
    end

    UI -->|"JSON Lookup / Auth"| Server
    UI -.->|"Optional Testnet Mode (EIP-1193)"| Web3
```

### Module Boundaries
- **Canonicalization & Hashing (`src/lib/crypto.ts`)**: Normalizes credential fields into sorted-key JSON (`canonicalizeCredential`) and computes `0x`-prefixed SHA-256 digests via `globalThis.crypto.subtle` (with `keccak256` fallback via `viem` if SubtleCrypto is unavailable). Binary PDF uploads are hashed in-browser via `hashArrayBuffer` without uploading raw documents.
- **Portable Proofs & Selective Disclosure (`src/lib/credential.ts`)**: Encodes URL-safe base64 credential payloads (`encodePortableProof` / `decodePortableProof`) with optional `CGPA` redaction (`hideCgpa`) and salted SHA-256 attribute commitments (`computeSelectiveDisclosureHashes`).
- **Server Registry & API (`src/lib/server-store.ts`, `src/app/api/*`)**: Provides stateless HTTP endpoints (`/api/verify`, `/api/institution/auth`, `/api/certificates`) backed by a process-local `Map` store seeded with sample records and institution access codes.
- **Smart Contract (`contracts/CertificateRegistry.sol`)**: Solidity `0.8.20` registry storing university signers (`universities`), certificate records (`certificates`), ID-to-hash indexes (`certIdToHash`), batch issuance (`issueBatch`), verification (`verifyCertificate`), and revocation (`revokeCertificate`).

---

## Key Design Trade-offs

1. **Client-Side Hashing vs. Server-Side File Upload**: Binary PDFs are hashed locally in the browser using the Web Crypto API (`hashArrayBuffer` / `hashFile`). This avoids transmitting or persisting sensitive PDF files on the server and keeps raw file verification latency proportional only to local SHA-256 throughput (~75 MB/s).
2. **Hash-Only On-Chain Anchoring vs. Full On-Chain Metadata**: `CertificateRegistry.sol` stores `bytes32` digests, `universityCode`, `certId`, `studentRoll`, signer, timestamp, and revocation state rather than full transcripts or PDF blobs. This bounds storage costs and prevents PII exposure on public ledgers.
3. **URL-Safe Portable Proofs + Salted Commitments vs. Interactive ZKP Circuits**: Selective disclosure (`hideCgpa`) omits the raw CGPA from the portable URL payload while retaining a salted SHA-256 commitment (`cgpaHash`). This avoids heavy prover runtimes in mobile browsers at the cost of requiring the salt for off-payload attribute verification.
4. **Dual Demo/Testnet Execution vs. Wallet-Mandatory UX**: Verification and demo workflows operate in `DEMO` mode via `localStorage` and `/api/*` endpoints with zero wallet setup, while `src/lib/web3.ts` (`viem`) provides optional EIP-1193 wallet connection and Arbitrum Sepolia contract writes.

---

## Benchmarks & Reproducibility

Measured locally with `benchmarks/run.ts` across batch sizes `10` to `10,000` records and `1 MB` / `5 MB` binary payloads.

- **Environment:** Node `v26.13.0`, `win32 10.0.26200 (x64)`, `Intel(R) Core(TM) i5-8350U CPU @ 1.70GHz` (8 logical cores), `7.84 GB` RAM.
- **Reproduce:**
  ```bash
  npm run benchmark
  ```

### Batch Scaling (`canonicalizeCredential` + SHA-256, Portable Proof Round-Trip, `serverStore.verifyDocument`)

| Batch Size | Hash Total (ms) | Hash / Item (µs) | Proof Round-Trip (ms) | Avg Proof Size (bytes) | 1,000 Verify Queries (ms) | Verify / Query (µs) | Heap Used (MB) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 13.43 | 1,343.46 | 3.58 | 719 | 17.88 | 17.88 | 20.63 |
| 100 | 74.96 | 749.59 | 14.09 | 720 | 61.12 | 61.12 | 17.76 |
| 1,000 | 899.46 | 899.46 | 171.04 | 722 | 612.39 | 612.39 | 25.27 |
| 10,000 | 3,141.95 | 314.20 | 411.12 | 723 | 2,559.55 | 2,559.55 | 30.00 |

### Binary File SHA-256 Throughput (`hashArrayBuffer`)

| File Size (MB) | Iterations | Avg Latency (ms) | Throughput (MB/s) |
| ---: | ---: | ---: | ---: |
| 1 | 20 | 13.41 | 74.6 |
| 5 | 20 | 65.07 | 76.8 |

---

## Testing & Verification

Run the unit and integration test suite (Node built-in `node:test` runner with TypeScript hook):

```bash
npm test
```

### Covered Scenarios (10 Tests / 3 Suites in `tests/core.test.ts`)
- **Canonicalization & Tamper Detection**: Whitespace/casing normalization, deterministic JSON output, 1-digit CGPA change triggering SHA-256 divergence, 1-bit binary buffer flip detection via `hashArrayBuffer`, and case-insensitive `0x`/`0X` fingerprint + ID extraction (`extractCertMetadataFromText`).
- **Selective Disclosure & Portable Proofs**: Salted commitment verification for `degree` and `cgpa`, `hideCgpa` redaction round-trips (`encodePortableProof` / `decodePortableProof` / `generateVerificationUrl`), and rejection of malformed base64 or incomplete payloads.
- **Server Store & Institution Auth**: ID and `0x`-optional hash lookups across `AUTHENTIC`, `REVOKED`, `TAMPERED`, and `NOT_FOUND` states, new certificate persistence, and `validateInstitutionCode` checks.

Static type-checking and linting:

```bash
npx tsc --noEmit
npm run lint
```

---

## Threat Model, Known Limitations & Future Work

1. **Ephemeral Server Store & `O(N)` Hash Scan**: `src/lib/server-store.ts` stores certificates in an in-memory `Map`, which does not persist across serverless cold starts or replicate across concurrent instances. Additionally, `getCertificateByHash` performs an `O(N)` linear scan over `getAllCertificates()`, causing mixed ID/hash verification latency to scale from `17.88 µs` (10 items) to `2,559.55 µs` (10,000 items). Maintaining a secondary `hash -> id` `Map` index and backing `ServerStore` with Postgres/Redis would resolve both.
2. **On-Chain Batching & Testnet UI Wiring**: `CertificateRegistry.sol` defines `issueBatch`, which loops over `bytes32[]` arrays rather than verifying an on-chain Merkle root + inclusion proofs. In the UI, `VerifyPortal` and `UniversityPortal` currently default to local registry flows even when `TESTNET` mode is toggled, while `web3.ts` exposes `anchorCertificateOnChain` and `getPublicClient`.
3. **Self-Contained Proof Authenticity**: `decodePortableProof` validates JSON schema fields and redaction flags in base64url payloads, but does not verify an embedded cryptographic signature or Merkle inclusion proof when queried offline without checking the registry.
4. **Institution Authentication**: `/api/institution/auth` validates static codes in `VALID_INSTITUTION_CODES` without session tokens, role-scoped RBAC, or per-IP rate limiting.

---

## Quickstart

```bash
git clone https://github.com/pantheraleo262-ops/fileOK.git
cd fileOK
npm install
cp .env.example .env.local
npm run dev
```

Run tests and benchmarks:

```bash
npm test
npm run benchmark
```

---

## My Contributions

- `[TODO: fill in specific modules owned]`
