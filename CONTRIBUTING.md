# Contributing to FileOk

Thank you for helping improve FileOk!

## Architecture & Engineering Conventions

1. **Preserve Stack Constraints:**
   - Next.js App Router + React + TypeScript strict mode (`npx tsc --noEmit`).
   - Use **Tailwind CSS v4** (`@import "tailwindcss"` in `src/app/globals.css`). Do not introduce a `tailwind.config.js`.
   - Use **`viem`** exclusively for Web3 / Ethereum RPC interactions (do not add `ethers` or `web3.js`).
   - Pinata IPFS calls use raw `fetch` to Pinata REST endpoints inside server routes.
2. **Security Rules:**
   - Never commit `.env`, `.env.local`, private keys, JWTs, or real student PII.
   - All server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `PINATA_JWT`, `AUTH_SESSION_SECRET`) must stay server-side and never carry a `NEXT_PUBLIC_` prefix.
   - Public verification must always fail closed (`UNABLE_TO_VERIFY`, HTTP `503`) if persistent database or RPC verification fails in `TESTNET` / production mode.
   - Document uploads to public IPFS must be encrypted client-side first (`AES-256-GCM`).
3. **Code Verification Before Opening a PR:**
   Run the complete local verification pipeline:
   ```bash
   npm test
   npx tsc --noEmit
   npm run lint
   npm run build
   ```
4. **Honest Reporting:**
   Clearly note whether your changes were tested against Demo Mode, mocked API integration tests, a local EVM node, or live Arbitrum Sepolia / Supabase instances.
