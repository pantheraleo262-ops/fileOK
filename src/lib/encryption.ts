/**
 * Client-side AES-256-GCM encryption via native Web Crypto API.
 * Keys remain strictly with the user/institution and are never sent to the blockchain or public DB.
 */
export async function encryptBytesAesGcm(plaintext: ArrayBuffer): Promise<{
  ciphertextWithIv: Uint8Array;
  exportableKeyBase64Url: string;
}> {
  if (typeof globalThis === "undefined" || !globalThis.crypto?.subtle) {
    throw new Error("Web Crypto AES-GCM is unavailable in this environment.");
  }

  const key = await globalThis.crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );

  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const encryptedBuffer = await globalThis.crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    plaintext
  );

  const rawKey = new Uint8Array(
    await globalThis.crypto.subtle.exportKey("raw", key)
  );
  const exportableKeyBase64Url = Buffer.from(rawKey).toString("base64url");

  const encryptedBytes = new Uint8Array(encryptedBuffer);
  const combined = new Uint8Array(iv.length + encryptedBytes.length);
  combined.set(iv, 0);
  combined.set(encryptedBytes, iv.length);

  return {
    ciphertextWithIv: combined,
    exportableKeyBase64Url,
  };
}

export async function decryptBytesAesGcm(
  ciphertextWithIv: Uint8Array,
  keyBase64Url: string
): Promise<ArrayBuffer> {
  if (typeof globalThis === "undefined" || !globalThis.crypto?.subtle) {
    throw new Error("Web Crypto AES-GCM is unavailable in this environment.");
  }
  if (ciphertextWithIv.length <= 12) {
    throw new Error("Encrypted payload is malformed.");
  }

  const iv = ciphertextWithIv.slice(0, 12);
  const ciphertext = ciphertextWithIv.slice(12);
  const rawKey = Uint8Array.from(Buffer.from(keyBase64Url, "base64url"));

  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    rawKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );

  return globalThis.crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ciphertext
  );
}
