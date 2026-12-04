import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canonicalizeCredential,
  computeDigitalFingerprint,
  hashArrayBuffer,
  extractCertMetadataFromText,
} from "@/lib/crypto";
import {
  computeSelectiveDisclosureHashes,
  computeSaltedHash,
  encodePortableProof,
  decodePortableProof,
  generateVerificationUrl,
} from "@/lib/credential";
import { serverStore } from "@/lib/server-store";
import type { Certificate } from "@/types";

const sampleInput = {
  studentName: "  Rahul Sharma ",
  studentRoll: "2022-cse-0482",
  degree: " Bachelor of Technology in Computer Science & Engineering ",
  graduationYear: 2026,
  cgpa: 8.85,
  honors: " First Class with Distinction ",
  universityCode: 1042,
};

const sampleCert: Certificate = {
  id: "CERT-HSTU-2026-0482",
  digitalFingerprint:
    "0x4b785e783427187123bf04505f9f60cb57c91ad9fec0e3c5a61066c878931a22",
  studentName: "Rahul Sharma",
  studentRoll: "2022-CSE-0482",
  degree: "Bachelor of Technology in Computer Science & Engineering",
  graduationYear: 2026,
  cgpa: 8.85,
  honors: "First Class with Distinction",
  universityCode: 1042,
  universityName: "Haryana State Tech University",
  issuanceDate: "2026-06-15T10:30:00Z",
  blockTimestamp: 1781520600,
  blockNumber: 19842103,
  institutionalSigner: "0x89205A3A3b2A55388eC73170ce2FF0396542765A",
  transactionId:
    "0x91e84762c954df6a94fb21ec3d7790b83b3e0c0347209cf296541f53e6b72a44",
  isValid: true,
};

describe("Cryptographic Canonicalization & Tamper Detection", () => {
  it("normalizes whitespace, roll casing, and CGPA precision deterministically", () => {
    const a = canonicalizeCredential(sampleInput);
    const b = canonicalizeCredential({
      ...sampleInput,
      studentName: "Rahul Sharma",
      studentRoll: "2022-CSE-0482",
      cgpa: 8.850001,
    });
    assert.equal(a, b);
    assert.equal(
      a,
      '{"cgpa":"8.85","degree":"Bachelor of Technology in Computer Science & Engineering","graduationYear":2026,"honors":"First Class with Distinction","studentName":"Rahul Sharma","studentRoll":"2022-CSE-0482","universityCode":1042}'
    );
  });

  it("produces valid 66-char SHA-256 hex and fails verification on minimal 1-digit tamper", async () => {
    const cleanHash = await computeDigitalFingerprint(
      canonicalizeCredential(sampleInput)
    );
    const tamperedHash = await computeDigitalFingerprint(
      canonicalizeCredential({ ...sampleInput, cgpa: 8.86 })
    );
    assert.match(cleanHash, /^0x[0-9a-f]{64}$/);
    assert.match(tamperedHash, /^0x[0-9a-f]{64}$/);
    assert.notEqual(cleanHash, tamperedHash);
  });

  it("detects a single-bit flip in raw binary file buffers via hashArrayBuffer", async () => {
    const original = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    const modified = new Uint8Array(original);
    modified[7] ^= 0x01; // flip lowest bit of last byte

    const hashA = await hashArrayBuffer(original.buffer);
    const hashB = await hashArrayBuffer(modified.buffer);
    assert.match(hashA, /^0x[0-9a-f]{64}$/);
    assert.notEqual(hashA, hashB);
  });

  it("extracts certificate IDs and 0x fingerprints from text while ignoring malformed input", () => {
    const fp =
      "0x4b785e783427187123bf04505f9f60cb57c91ad9fec0e3c5a61066c878931a22";
    const found = extractCertMetadataFromText(
      `Audit copy for cert-hstu-2026-0482 | digest ${fp.toUpperCase()}`
    );
    assert.equal(found.id, "CERT-HSTU-2026-0482");
    assert.equal(found.hash, fp);

    const empty = extractCertMetadataFromText("corrupted payload without markers");
    assert.equal(empty.id, undefined);
    assert.equal(empty.hash, undefined);
  });
});

describe("Selective Disclosure & Portable Proof Encoding", () => {
  it("computes verifiable salted commitments for degree and CGPA", async () => {
    const commitments = await computeSelectiveDisclosureHashes({
      degree: sampleCert.degree,
      cgpa: sampleCert.cgpa,
      studentRoll: sampleCert.studentRoll,
    });
    assert.equal(commitments.salt.length, 32);
    const recomputedCgpa = await computeSaltedHash(
      "8.85",
      `${commitments.salt}_cgpa`
    );
    const wrongCgpa = await computeSaltedHash("9.85", `${commitments.salt}_cgpa`);
    assert.equal(recomputedCgpa, commitments.cgpaHash);
    assert.notEqual(wrongCgpa, commitments.cgpaHash);
  });

  it("round-trips portable proofs with CGPA redaction enabled", () => {
    const proof = encodePortableProof(sampleCert, { hideCgpa: true });
    const decoded = decodePortableProof(proof);
    assert.ok(decoded);
    assert.equal(decoded.isCgpaRedacted, true);
    assert.equal(decoded.cert.cgpa, 0);
    assert.equal(decoded.cert.id, sampleCert.id);
    assert.equal(decoded.cert.digitalFingerprint, sampleCert.digitalFingerprint);

    const url = generateVerificationUrl(sampleCert, {
      hideCgpa: true,
      baseUrl: "https://file-ok.vercel.app",
      useVerifyRoute: true,
    });
    assert.ok(url.startsWith("https://file-ok.vercel.app/verify?"));
    assert.ok(url.includes("redacted=cgpa"));
    assert.ok(url.includes(`proof=${proof}`));
  });

  it("returns null for corrupted base64 or incomplete portable proof payloads", () => {
    assert.equal(decodePortableProof("%%%not-valid-base64%%%"), null);
    const incomplete = Buffer.from(JSON.stringify({ id: "ONLY-ID" })).toString(
      "base64url"
    );
    assert.equal(decodePortableProof(incomplete), null);
  });
});

describe("Server Store Verification & Institution Auth", () => {
  it("verifies authentic, revoked, tampered, and missing credentials accurately", () => {
    const authentic = serverStore.verifyDocument({ id: "cert-hstu-2026-0482" });
    assert.equal(authentic.status, "AUTHENTIC");
    assert.equal(authentic.certificate?.studentRoll, "2022-CSE-0482");

    const byHashNoPrefix = serverStore.verifyDocument({
      hash: sampleCert.digitalFingerprint.replace(/^0x/, ""),
    });
    assert.equal(byHashNoPrefix.status, "AUTHENTIC");

    const revoked = serverStore.verifyDocument({ id: "CERT-NIT-2025-0314" });
    assert.equal(revoked.status, "REVOKED");
    assert.ok(revoked.certificate?.revocationReason?.includes("Senate Order"));

    const tampered = serverStore.verifyDocument({
      fileHash: `0x${"f".repeat(64)}`,
    });
    assert.equal(tampered.status, "TAMPERED");

    const notFound = serverStore.verifyDocument({});
    assert.equal(notFound.status, "NOT_FOUND");
  });

  it("validates authorized institution access codes and rejects invalid ones", () => {
    const valid = serverStore.validateInstitutionCode("  UIET-KUK-2026  ");
    assert.ok(valid);
    assert.equal(valid.authorized, true);
    assert.equal(valid.universityCode, 1042);

    assert.equal(serverStore.validateInstitutionCode("INVALID-CODE-999"), null);
    assert.equal(serverStore.validateInstitutionCode(""), null);
  });

  it("persists newly issued certificates in serverStore and verifies them by ID and hash", async () => {
    const issuedHash = await computeDigitalFingerprint(
      canonicalizeCredential({
        studentName: "Test Candidate",
        studentRoll: "2026-TEST-9991",
        degree: "B.Tech AI",
        graduationYear: 2026,
        cgpa: 9.1,
        honors: "Distinction",
        universityCode: 1042,
      })
    );
    const customCert: Certificate = {
      ...sampleCert,
      id: "CERT-HSTU-2026-9991",
      studentName: "Test Candidate",
      studentRoll: "2026-TEST-9991",
      digitalFingerprint: issuedHash,
    };
    serverStore.saveCertificate(customCert);
    const byId = serverStore.verifyDocument({ id: "CERT-HSTU-2026-9991" });
    const byHash = serverStore.verifyDocument({ hash: issuedHash });
    assert.equal(byId.status, "AUTHENTIC");
    assert.equal(byHash.status, "AUTHENTIC");
    assert.equal(byHash.certificate?.id, "CERT-HSTU-2026-9991");
  });
});
