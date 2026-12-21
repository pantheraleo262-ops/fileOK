import { NextResponse } from "next/server";
import {
  EXPECTED_CHAIN_ID,
  assertContractDeployed,
  getContractAddress,
  getPublicClient,
  getRpcUrl,
} from "@/lib/web3";
import { logger } from "@/lib/logger";

export async function GET() {
  const dbConfigured = Boolean(
    process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  );
  const ipfsConfigured = Boolean(process.env.PINATA_JWT);
  const authSecretConfigured = Boolean(
    process.env.AUTH_SESSION_SECRET &&
      process.env.AUTH_SESSION_SECRET.length >= 32
  );

  let dbReachable = false;
  let dbDetail = dbConfigured
    ? "Configured"
    : "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY";

  if (dbConfigured) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      try {
        const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
        const dbHeaders: Record<string, string> = {
          apikey: serviceKey,
        };
        if (!serviceKey.startsWith("sb_")) {
          dbHeaders.Authorization = `Bearer ${serviceKey}`;
        }
        const res = await fetch(
          `${process.env.SUPABASE_URL!.replace(/\/$/, "")}/rest/v1/institutions?select=id&limit=1`,
          {
            headers: dbHeaders,
            signal: controller.signal,
            cache: "no-store",
          }
        );
        dbReachable = res.ok;
        dbDetail = res.ok
          ? "Connected to Supabase PostgreSQL"
          : `Supabase responded with HTTP ${res.status}`;
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      dbDetail =
        err instanceof Error ? err.message : "Database health probe failed";
    }
  }

  let contractAddress: string = "";
  let rpcReachable = false;
  let chainIdMatches = false;
  let contractDeployed = false;
  let blockchainDetail = "Not checked";

  try {
    contractAddress = getContractAddress();
    const client = getPublicClient();
    const chainId = await client.getChainId();
    rpcReachable = true;
    chainIdMatches = chainId === EXPECTED_CHAIN_ID;
    try {
      await assertContractDeployed(client);
      contractDeployed = true;
      blockchainDetail = "RPC reachable and contract bytecode verified";
    } catch (contractErr) {
      blockchainDetail =
        contractErr instanceof Error
          ? contractErr.message
          : "Contract bytecode not deployed";
    }
  } catch (rpcErr) {
    blockchainDetail =
      rpcErr instanceof Error ? rpcErr.message : "Blockchain RPC unreachable";
  }

  const allProductionReady =
    dbConfigured &&
    dbReachable &&
    authSecretConfigured &&
    ipfsConfigured &&
    rpcReachable &&
    chainIdMatches &&
    contractDeployed;

  const status = allProductionReady ? "healthy" : "degraded";
  logger.info("health_check", {
    status,
    dbConfigured,
    dbReachable,
    ipfsConfigured,
    rpcReachable,
    contractDeployed,
  });

  return NextResponse.json(
    {
      status,
      timestamp: new Date().toISOString(),
      services: {
        database: {
          configured: dbConfigured,
          reachable: dbReachable,
          detail: dbDetail,
        },
        blockchain: {
          chainId: EXPECTED_CHAIN_ID,
          rpcUrl: getRpcUrl(),
          contractAddress,
          rpcReachable,
          chainIdMatches,
          contractDeployed,
          detail: blockchainDetail,
        },
        ipfs: {
          configured: ipfsConfigured,
          provider: "Pinata REST API",
        },
        auth: {
          sessionSecretConfigured:
            authSecretConfigured || process.env.NODE_ENV !== "production",
          productionSecretSet: authSecretConfigured,
        },
      },
    },
    { status: 200 }
  );
}
