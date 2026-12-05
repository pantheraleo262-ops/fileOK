import {
  createPublicClient,
  createWalletClient,
  custom,
  getAddress,
  http,
  isAddress,
  keccak256,
  toBytes,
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

export const EXPECTED_CHAIN_ID = Number(
  process.env.NEXT_PUBLIC_CHAIN_ID || arbitrumSepolia.id
);

export function getRpcUrl(): string {
  return (
    process.env.NEXT_PUBLIC_RPC_URL || "https://sepolia-rollup.arbitrum.io/rpc"
  );
}

export function getContractAddress(): `0x${string}` {
  const configured =
    process.env.NEXT_PUBLIC_CONTRACT_ADDRESS ||
    CONTRACT_ADDRESS_ARBITRUM_SEPOLIA;
  if (!isAddress(configured, { strict: false })) {
    throw new Error("Invalid smart contract address configured.");
  }
  return getAddress(configured.toLowerCase());
}

export async function assertContractDeployed(client: PublicClient) {
  const address = getContractAddress();
  const bytecode = await client.getBytecode({ address });
  if (!bytecode || bytecode === "0x") {
    throw new Error(
      `No contract bytecode deployed at ${address} on chain ${EXPECTED_CHAIN_ID}. Deploy CertificateRegistry.sol and set NEXT_PUBLIC_CONTRACT_ADDRESS.`
    );
  }
  return address;
}

export function getPublicClient(): PublicClient {
  return createPublicClient({
    chain: arbitrumSepolia,
    transport: http(getRpcUrl(), { timeout: 8000, retryCount: 1 }),
  });
}

export function batchIdToBytes32(batchId: string): `0x${string}` {
  return keccak256(toBytes(batchId.trim()));
}

export async function connectBrowserWallet(): Promise<{
  walletClient: WalletClient;
  address: Address;
  chainId: number;
}> {
  if (typeof window === "undefined" || !("ethereum" in window)) {
    throw new Error(
      "No Web3 browser wallet detected. Install MetaMask or Rabby to sign real on-chain transactions."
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

  if (chainId !== EXPECTED_CHAIN_ID) {
    try {
      await walletClient.switchChain({ id: EXPECTED_CHAIN_ID });
    } catch {
      throw new Error(
        `Wrong network (Chain ID ${chainId}). Please switch to Arbitrum Sepolia (Chain ID ${EXPECTED_CHAIN_ID}).`
      );
    }
  }

  return { walletClient, address, chainId: EXPECTED_CHAIN_ID };
}

async function waitForReceiptOrThrow(txHash: `0x${string}`) {
  const client = getPublicClient();
  const receipt = await client.waitForTransactionReceipt({
    hash: txHash,
    timeout: 60_000,
  });
  if (receipt.status !== "success") {
    throw new Error(`On-chain transaction reverted (${txHash}).`);
  }
  return receipt;
}

export async function proposeBatchOnChain(
  walletClient: WalletClient,
  account: Address,
  batchId: string,
  universityCode: bigint,
  merkleRoot: `0x${string}`,
  batchSize: bigint
): Promise<{ txHash: `0x${string}`; blockNumber: number }> {
  const txHash = await walletClient.writeContract({
    address: getContractAddress(),
    abi: CONTRACT_ABI,
    functionName: "proposeBatch",
    args: [batchIdToBytes32(batchId), universityCode, merkleRoot, batchSize],
    account,
    chain: arbitrumSepolia,
  });
  const receipt = await waitForReceiptOrThrow(txHash);
  return { txHash, blockNumber: Number(receipt.blockNumber) };
}

export async function approveAndAnchorBatchOnChain(
  walletClient: WalletClient,
  account: Address,
  batchId: string,
  approve: boolean
): Promise<{ txHash: `0x${string}`; blockNumber: number }> {
  const txHash = await walletClient.writeContract({
    address: getContractAddress(),
    abi: CONTRACT_ABI,
    functionName: "approveAndAnchorBatch",
    args: [batchIdToBytes32(batchId), approve],
    account,
    chain: arbitrumSepolia,
  });
  const receipt = await waitForReceiptOrThrow(txHash);
  return { txHash, blockNumber: Number(receipt.blockNumber) };
}

export async function anchorCertificateOnChain(
  walletClient: WalletClient,
  account: Address,
  certHash: `0x${string}`,
  universityCode: bigint,
  certId: string,
  studentRoll: string
): Promise<{ txHash: `0x${string}`; blockNumber: number }> {
  if (!certId.trim() || !studentRoll.trim()) {
    throw new Error("Certificate ID and Student Roll are required.");
  }

  const txHash = await walletClient.writeContract({
    address: getContractAddress(),
    abi: CONTRACT_ABI,
    functionName: "issueCertificate",
    args: [certHash, universityCode, certId, studentRoll],
    account,
    chain: arbitrumSepolia,
  });
  const receipt = await waitForReceiptOrThrow(txHash);
  return { txHash, blockNumber: Number(receipt.blockNumber) };
}

export async function issueBatchOnChain(
  walletClient: WalletClient,
  account: Address,
  certHashes: `0x${string}`[],
  universityCode: bigint,
  certIds: string[],
  studentRolls: string[]
): Promise<{ txHash: `0x${string}`; blockNumber: number }> {
  if (certHashes.length === 0 || certHashes.length > 200) {
    throw new Error("Batch size must be between 1 and 200 records.");
  }

  const txHash = await walletClient.writeContract({
    address: getContractAddress(),
    abi: CONTRACT_ABI,
    functionName: "issueBatch",
    args: [certHashes, universityCode, certIds, studentRolls],
    account,
    chain: arbitrumSepolia,
  });
  const receipt = await waitForReceiptOrThrow(txHash);
  return { txHash, blockNumber: Number(receipt.blockNumber) };
}

export async function revokeCertificateOnChain(
  walletClient: WalletClient,
  account: Address,
  certHash: `0x${string}`,
  reason: string
): Promise<{ txHash: `0x${string}`; blockNumber: number }> {
  if (!reason.trim()) {
    throw new Error("A revocation reason is required.");
  }

  const txHash = await walletClient.writeContract({
    address: getContractAddress(),
    abi: CONTRACT_ABI,
    functionName: "revokeCertificate",
    args: [certHash, reason.trim()],
    account,
    chain: arbitrumSepolia,
  });
  const receipt = await waitForReceiptOrThrow(txHash);
  return { txHash, blockNumber: Number(receipt.blockNumber) };
}

export async function revokeMerkleLeafOnChain(
  walletClient: WalletClient,
  account: Address,
  documentSha256: `0x${string}`,
  universityCode: bigint,
  certId: string,
  merkleRoot: `0x${string}`,
  proof: `0x${string}`[],
  reason: string
): Promise<{ txHash: `0x${string}`; blockNumber: number }> {
  const txHash = await walletClient.writeContract({
    address: getContractAddress(),
    abi: CONTRACT_ABI,
    functionName: "revokeMerkleLeaf",
    args: [
      documentSha256,
      universityCode,
      certId,
      merkleRoot,
      proof,
      reason.trim(),
    ],
    account,
    chain: arbitrumSepolia,
  });
  const receipt = await waitForReceiptOrThrow(txHash);
  return { txHash, blockNumber: Number(receipt.blockNumber) };
}

export async function verifyCertificateOnChain(certHash: `0x${string}`) {
  const client = getPublicClient();
  const chainId = await client.getChainId();
  if (chainId !== EXPECTED_CHAIN_ID) {
    throw new Error(`Unexpected RPC chain ID ${chainId}`);
  }
  const address = await assertContractDeployed(client);
  const res = await client.readContract({
    address,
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

export async function verifyMerkleCertificateOnChain(params: {
  documentSha256: `0x${string}`;
  universityCode: bigint;
  certId: string;
  merkleRoot: `0x${string}`;
  proof: `0x${string}`[];
}) {
  const client = getPublicClient();
  const chainId = await client.getChainId();
  if (chainId !== EXPECTED_CHAIN_ID) {
    throw new Error(`Unexpected RPC chain ID ${chainId}`);
  }
  const address = await assertContractDeployed(client);
  const res = await client.readContract({
    address,
    abi: CONTRACT_ABI,
    functionName: "verifyCertificateWithProof",
    args: [
      params.documentSha256,
      params.universityCode,
      params.certId,
      params.merkleRoot,
      params.proof,
    ],
  });
  return {
    anchored: res[0],
    proofValid: res[1],
    isRevoked: res[2],
    timestamp: res[3],
    proposer: res[4],
    approver: res[5],
    revocationReason: res[6],
  };
}
