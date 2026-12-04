import {
  createPublicClient,
  createWalletClient,
  custom,
  http,
  type Address,
  type WalletClient,
  type PublicClient,
} from "viem";
import { arbitrumSepolia } from "viem/chains";
import { CONTRACT_ABI, CONTRACT_ADDRESS_ARBITRUM_SEPOLIA } from "./registry";

export interface WalletState {
  isConnected: boolean;
  address?: Address;
  chainId?: number;
  isCorrectNetwork: boolean;
  error?: string;
}

const DEFAULT_RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL || "https://sepolia-rollup.arbitrum.io/rpc";

const CONTRACT_ADDRESS =
  (process.env.NEXT_PUBLIC_CONTRACT_ADDRESS as `0x${string}` | undefined) ||
  CONTRACT_ADDRESS_ARBITRUM_SEPOLIA;

export function getPublicClient(): PublicClient {
  return createPublicClient({
    chain: arbitrumSepolia,
    transport: http(DEFAULT_RPC_URL),
  });
}

export async function connectBrowserWallet(): Promise<{
  walletClient: WalletClient;
  address: Address;
  chainId: number;
}> {
  if (typeof window === "undefined" || !("ethereum" in window)) {
    throw new Error(
      "No Web3 browser wallet detected. Install MetaMask or Rabby, or continue in Demo Mode."
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ethereum = (window as unknown as { ethereum: any }).ethereum;
  const walletClient = createWalletClient({
    chain: arbitrumSepolia,
    transport: custom(ethereum),
  });

  const [address] = await walletClient.requestAddresses();
  const chainId = await walletClient.getChainId();

  if (chainId !== arbitrumSepolia.id) {
    try {
      await walletClient.switchChain({ id: arbitrumSepolia.id });
    } catch {
      throw new Error(
        "Please switch your wallet network to Arbitrum Sepolia (Chain ID 421614)."
      );
    }
  }

  return { walletClient, address, chainId };
}

export async function anchorCertificateOnChain(
  walletClient: WalletClient,
  account: Address,
  certHash: `0x${string}`,
  universityCode: bigint,
  certId: string,
  studentRoll: string
): Promise<`0x${string}`> {
  if (!certId.trim() || !studentRoll.trim()) {
    throw new Error("Certificate ID and Student Roll are required for on-chain anchoring.");
  }

  return walletClient.writeContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: "issueCertificate",
    args: [certHash, universityCode, certId, studentRoll],
    account,
    chain: arbitrumSepolia,
  });
}

export async function issueBatchOnChain(
  walletClient: WalletClient,
  account: Address,
  certHashes: `0x${string}`[],
  universityCode: bigint,
  certIds: string[],
  studentRolls: string[]
): Promise<`0x${string}`> {
  if (certHashes.length === 0 || certHashes.length > 200) {
    throw new Error("Batch size must be between 1 and 200 records.");
  }

  return walletClient.writeContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: "issueBatch",
    args: [certHashes, universityCode, certIds, studentRolls],
    account,
    chain: arbitrumSepolia,
  });
}

export async function anchorMerkleRootOnChain(
  walletClient: WalletClient,
  account: Address,
  merkleRoot: `0x${string}`,
  universityCode: bigint,
  batchSize: bigint
): Promise<`0x${string}`> {
  if (batchSize <= BigInt(0) || batchSize > BigInt(200)) {
    throw new Error("Merkle batch size must be between 1 and 200.");
  }

  return walletClient.writeContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: "issueBatchRoot",
    args: [merkleRoot, universityCode, batchSize],
    account,
    chain: arbitrumSepolia,
  });
}

export async function revokeCertificateOnChain(
  walletClient: WalletClient,
  account: Address,
  certHash: `0x${string}`,
  reason: string
): Promise<`0x${string}`> {
  if (!reason.trim()) {
    throw new Error("A revocation reason is required.");
  }

  return walletClient.writeContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: "revokeCertificate",
    args: [certHash, reason.trim()],
    account,
    chain: arbitrumSepolia,
  });
}

export async function verifyCertificateOnChain(certHash: `0x${string}`) {
  const client = getPublicClient();
  const res = await client.readContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: "verifyCertificate",
    args: [certHash],
  });
  return {
    exists: res[0],
    isValid: res[1],
    universityCode: res[2],
    universityName: res[3],
    certId: res[4],
    studentRoll: res[5],
    timestamp: res[6],
    signer: res[7],
    revocationReason: res[8],
  };
}
