import { encodePacked, hexToBytes } from "viem";
import { sha256Bytes } from "./crypto";

/**
 * FileOk V3 Deterministic SHA-256 Merkle Tree Specification (matches CertificateRegistry.sol)
 *
 * 1. Leaf encoding (domain tag 0x00):
 *    leaf = sha256(abi.encodePacked(uint8(0x00), certId, documentSha256, uint256(universityCode)))
 * 2. Internal node encoding (domain tag 0x01, sorted child pair):
 *    (left, right) = a <= b ? (a, b) : (b, a)
 *    parent = sha256(abi.encodePacked(uint8(0x01), left, right))
 * 3. Odd level handling:
 *    Duplicate the trailing node so every pair has a sibling in the inclusion proof.
 * 4. Single-leaf tree:
 *    root = leaves[0], proof = []
 */

export const MERKLE_VERSION = "FILEOK-MERKLE-SHA256-V1";

export interface MerkleLeafInput {
  certId: string;
  documentSha256: `0x${string}`;
  universityCode: number;
}

export interface BuiltMerkleTree {
  version: typeof MERKLE_VERSION;
  root: `0x${string}`;
  leaves: `0x${string}`[];
  proofs: `0x${string}`[][];
}

export async function computeMerkleLeaf(
  input: MerkleLeafInput
): Promise<`0x${string}`> {
  const packed = encodePacked(
    ["uint8", "string", "bytes32", "uint256"],
    [0, input.certId, input.documentSha256, BigInt(input.universityCode)]
  );
  return sha256Bytes(hexToBytes(packed));
}

export async function hashMerklePair(
  a: `0x${string}`,
  b: `0x${string}`
): Promise<`0x${string}`> {
  const aNorm = a.toLowerCase() as `0x${string}`;
  const bNorm = b.toLowerCase() as `0x${string}`;
  const [left, right] = aNorm <= bNorm ? [aNorm, bNorm] : [bNorm, aNorm];
  const packed = encodePacked(
    ["uint8", "bytes32", "bytes32"],
    [1, left, right]
  );
  return sha256Bytes(hexToBytes(packed));
}

export async function buildMerkleTree(
  items: MerkleLeafInput[]
): Promise<BuiltMerkleTree> {
  if (items.length === 0) {
    throw new Error("Cannot build Merkle tree from an empty batch.");
  }

  const leaves = await Promise.all(items.map((item) => computeMerkleLeaf(item)));
  const levels: `0x${string}`[][] = [leaves];

  let current = leaves;
  while (current.length > 1) {
    const padded =
      current.length % 2 === 1
        ? [...current, current[current.length - 1]]
        : current;

    const nextLevel: `0x${string}`[] = [];
    for (let i = 0; i < padded.length; i += 2) {
      nextLevel.push(await hashMerklePair(padded[i], padded[i + 1]));
    }
    levels.push(nextLevel);
    current = nextLevel;
  }

  const root = current[0];
  const proofs: `0x${string}`[][] = leaves.map((_, leafIndex) => {
    const proof: `0x${string}`[] = [];
    let idx = leafIndex;
    for (let levelIdx = 0; levelIdx < levels.length - 1; levelIdx++) {
      const level = levels[levelIdx];
      const padded =
        level.length % 2 === 1 ? [...level, level[level.length - 1]] : level;
      const siblingIdx = idx % 2 === 0 ? idx + 1 : idx - 1;
      proof.push(padded[siblingIdx]);
      idx = Math.floor(idx / 2);
    }
    return proof;
  });

  return {
    version: MERKLE_VERSION,
    root,
    leaves,
    proofs,
  };
}

export async function verifyMerkleInclusion(params: {
  root: `0x${string}`;
  leaf: `0x${string}`;
  proof: `0x${string}`[];
}): Promise<boolean> {
  let computed = params.leaf.toLowerCase() as `0x${string}`;
  for (const sibling of params.proof) {
    computed = await hashMerklePair(computed, sibling);
  }
  return computed === params.root.toLowerCase();
}
