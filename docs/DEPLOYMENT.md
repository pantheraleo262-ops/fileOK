# FileOk Production Deployment & Release Runbook

Use this checklist to move FileOk from **Local Demo Mode** to **Live Arbitrum Sepolia + Supabase + Pinata Production**.

---

## Deployment Maturity Tiers

| Tier | Description | External Dependencies Needed |
| :--- | :--- | :--- |
| **1. Local Demo Sandbox** | UI, client SHA-256 hashing, Tamper Lab, Hide CGPA, PDF/QR tools with synthetic sample records. | None (`npm run dev`). |
| **2. Local + External Services** | Persistent PostgreSQL approvals/certificates, server sessions, encrypted Pinata IPFS uploads. | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `AUTH_SESSION_SECRET`, `PINATA_JWT`. |
| **3. Arbitrum Sepolia Testnet** | Live wallet signing and smart-contract verification against `CertificateRegistry.sol`. | Deployed contract + Arbitrum Sepolia ETH + MetaMask/Rabby. |
| **4. Production (Vercel)** | Public deployment with HTTPS, server env vars, monitored `/api/health`. | Vercel project + production EVM network + backed-up PostgreSQL. |

---

## 1. Environment Variable Checklist

Set these in Vercel Project Settings (or `.env.local` locally — **never commit `.env*` files**):

| Variable | Visibility | Required For | Notes |
| :--- | :--- | :--- | :--- |
| `SUPABASE_URL` | Server-only | Database persistence | Project URL from Supabase Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only | Bypassing RLS safely in API routes | **Never** prefix with `NEXT_PUBLIC_` |
| `AUTH_SESSION_SECRET` | Server-only | Signing `HttpOnly` HMAC sessions | Generate 64 hex chars: `openssl rand -hex 32` |
| `PINATA_JWT` | Server-only | Encrypted `.enc` pinning via `/api/ipfs/upload` | Pinata Scoped JWT (`pinFileToIPFS`) |
| `NEXT_PUBLIC_CONTRACT_ADDRESS` | Public | `viem` contract reads/writes | Must be deployed EIP-55 address of `CertificateRegistry.sol` |
| `NEXT_PUBLIC_RPC_URL` | Public | EVM node queries | Default: `https://sepolia-rollup.arbitrum.io/rpc` |
| `NEXT_PUBLIC_CHAIN_ID` | Public | Network validation | `421614` for Arbitrum Sepolia |
| `NEXT_PUBLIC_GATEWAY_URL` | Public | IPFS gateway links | Default: `https://gateway.pinata.cloud/ipfs` |

---

## 2. Database Migration & Staff Provisioning

1. Execute [001_fileok_v3.sql](../supabase/migrations/001_fileok_v3.sql) via the Supabase SQL Editor or CLI (`supabase db push`).
2. Confirm Row Level Security is enabled on all 8 tables (`institutions`, `institution_members`, `issuance_batches`, `batch_approvals`, `certificates`, `revocations`, `audit_logs`, `auth_rate_limits`).
3. Provision distinct `CLERK` and `REGISTRAR` accounts with `scrypt` hashes as documented in [DATABASE_SETUP.md](./DATABASE_SETUP.md).

---

## 3. Smart Contract Compilation & Deployment (`contracts/CertificateRegistry.sol`)

Because this repository does not bundle Solidity compilers (`solc`, Foundry, or Hardhat), compile and deploy `contracts/CertificateRegistry.sol` (`pragma solidity ^0.8.20`) using Remix or Foundry before enabling live Testnet/Production mode:

```bash
# Example with Foundry (install from https://getfoundry.sh)
forge build
forge create contracts/CertificateRegistry.sol:CertificateRegistry \
  --rpc-url https://sepolia-rollup.arbitrum.io/rpc \
  --private-key $DEPLOYER_PRIVATE_KEY
```

After deployment:
1. Update `NEXT_PUBLIC_CONTRACT_ADDRESS` with the deployed EIP-55 contract address.
2. Call `registerUniversity(...)`, `setInstitutionIssuer(...)`, `setInstitutionRegistrar(...)`, and `setInstitutionRevoker(...)` as admin (`onlyAdmin`) so institution Clerk/Registrar wallets hold scoped permissions on-chain.

---

## 4. Production Build & Verification Checklist

```bash
npm ci
npx tsc --noEmit
npm run lint
npm test
npm run build
```

After deploying to Vercel:
1. Hit `GET https://<your-domain>/api/health` and confirm:
   - `services.database.configured === true` & `reachable === true`
   - `services.blockchain.rpcReachable === true` & `contractDeployed === true`
   - `services.ipfs.configured === true`
   - `services.auth.productionSecretSet === true`
2. Smoke test the full flow:
   - Clerk signs in → proposes 1-row batch (or CSV) → encrypts/pins sample PDF (`PINATA_JWT`) → `PENDING_APPROVAL` row appears.
   - Distinct Registrar signs in → approves in DB → signs Arbitrum Sepolia transaction → `PATCH /api/batches` confirms receipt & inserts record into `certificates`.
   - Recruiter verifies in `/verify` → all 7 verification steps pass, and toggling `Hide CGPA` masks numeric grades.

---

## 5. Rollback Instructions

- **Application Rollback (Vercel):** In Vercel Dashboard → *Deployments*, select the previous known-good deployment and click **Instant Rollback**.
- **Code Rollback (Git):** Create a clean revert commit (`git revert <commit-hash>`) rather than force-pushing `main`.
- **Smart Contract Immutability Note:** Deployed EVM smart contracts cannot be edited in place. If a contract upgrade is needed, deploy a new `CertificateRegistry.sol` instance, re-anchor active roots/certificates, update `NEXT_PUBLIC_CONTRACT_ADDRESS`, and pause usage of the old address.
