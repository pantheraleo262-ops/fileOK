/**
 * Creates a deterministic, canonical JSON representation of degree credential attributes.
 * Guarantees key order, whitespace, and numeric formatting do not alter the SHA-256 digest.
 */
export function canonicalizeCredential(data: {
  studentName: string;
  studentRoll: string;
  degree: string;
  graduationYear: number;
  cgpa: number;
  honors: string;
  universityCode: number;
}): string {
  return JSON.stringify({
    cgpa: Number(data.cgpa).toFixed(2),
    degree: data.degree.trim(),
    graduationYear: Number(data.graduationYear),
    honors: data.honors.trim(),
    studentName: data.studentName.trim(),
    studentRoll: data.studentRoll.trim().toUpperCase(),
    universityCode: Number(data.universityCode),
  });
}

function getSubtleCrypto(): SubtleCrypto {
  if (
    typeof globalThis !== "undefined" &&
    globalThis.crypto &&
    globalThis.crypto.subtle
  ) {
    return globalThis.crypto.subtle;
  }
  throw new Error(
    "SHA-256 Web Crypto API (crypto.subtle) is unavailable in this environment. Refusing to substitute another hash algorithm."
  );
}

/**
 * Computes a strict 256-bit SHA-256 digest using Web Crypto SubtleCrypto.
 * Never falls back to Keccak-256 so SHA-256 labels always guarantee SHA-256 output.
 */
export async function computeDigitalFingerprint(
  input: string | object
): Promise<`0x${string}`> {
  const subtle = getSubtleCrypto();
  const text = typeof input === "string" ? input : JSON.stringify(input);
  const data = new TextEncoder().encode(text);
  const hashBuffer = await subtle.digest("SHA-256", data);
  const hashHex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `0x${hashHex}`;
}

/**
 * Computes a strict SHA-256 digest from raw bytes (e.g., uploaded PDF or image).
 */
export async function hashArrayBuffer(
  buffer: ArrayBuffer
): Promise<`0x${string}`> {
  const subtle = getSubtleCrypto();
  const hashBuffer = await subtle.digest("SHA-256", buffer);
  const hashHex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `0x${hashHex}`;
}

/**
 * Computes SHA-256 over raw Uint8Array bytes.
 */
export async function sha256Bytes(bytes: Uint8Array): Promise<`0x${string}`> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return hashArrayBuffer(copy.buffer);
}

/**
 * Reads a File as raw bytes and computes its SHA-256 digest.
 */
export async function hashFile(file: File): Promise<`0x${string}`> {
  const buffer = await file.arrayBuffer();
  return hashArrayBuffer(buffer);
}

/**
 * Extracts embedded FileOk credential ID or 256-bit hex fingerprint from text.
 */
export function extractCertMetadataFromText(text: string): {
  id?: string;
  hash?: string;
} {
  const idMatch = text.match(/(?:CERT|FILEOK)-[A-Z0-9]+-\d{4}-[A-Z0-9]+/i);
  const hashMatch = text.match(/0x[a-fA-F0-9]{64}/i);

  return {
    id: idMatch ? idMatch[0].toUpperCase() : undefined,
    hash: hashMatch ? hashMatch[0].toLowerCase() : undefined,
  };
}
