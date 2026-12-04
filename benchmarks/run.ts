import os from "node:os";
import { performance } from "node:perf_hooks";
import {
  canonicalizeCredential,
  computeDigitalFingerprint,
  hashArrayBuffer,
} from "@/lib/crypto";
import {
  encodePortableProof,
  decodePortableProof,
} from "@/lib/credential";
import { serverStore } from "@/lib/server-store";
import type { Certificate } from "@/types";

const BATCH_SIZES = [10, 100, 1000, 10000];

function makeSampleInput(i: number) {
  return {
    studentName: `Candidate ${i}`,
    studentRoll: `2026-CSE-${String(i).padStart(5, "0")}`,
    degree: "Bachelor of Technology in Computer Science & Engineering",
    graduationYear: 2026,
    cgpa: 7.5 + (i % 250) / 100,
    honors: i % 3 === 0 ? "First Class with Distinction" : "First Class",
    universityCode: 1042,
  };
}

function makeCertificate(i: number, fingerprint: string): Certificate {
  return {
    id: `CERT-BENCH-2026-${String(i).padStart(5, "0")}`,
    digitalFingerprint: fingerprint,
    studentName: `Candidate ${i}`,
    studentRoll: `2026-CSE-${String(i).padStart(5, "0")}`,
    degree: "Bachelor of Technology in Computer Science & Engineering",
    graduationYear: 2026,
    cgpa: 7.5 + (i % 250) / 100,
    honors: "First Class with Distinction",
    universityCode: 1042,
    universityName: "Haryana State Tech University",
    issuanceDate: "2026-06-15T10:30:00Z",
    blockTimestamp: 1781520600,
    blockNumber: 19842103 + i,
    institutionalSigner: "0x89205A3A3b2A55388eC73170ce2FF0396542765A",
    transactionId:
      "0x91e84762c954df6a94fb21ec3d7790b83b3e0c0347209cf296541f53e6b72a44",
    isValid: true,
  };
}

async function runBatchBenchmarks() {
  const cpus = os.cpus();
  console.log("=== FileOk Reproducible Benchmark ===");
  console.log(`Node: ${process.version}`);
  console.log(`OS: ${os.platform()} ${os.release()} (${os.arch()})`);
  console.log(
    `CPU: ${cpus[0]?.model || "unknown"} (${cpus.length} logical cores)`
  );
  console.log(
    `RAM: ${(os.totalmem() / (1024 * 1024 * 1024)).toFixed(2)} GB\n`
  );

  // Warmup Web Crypto & JIT
  await computeDigitalFingerprint(canonicalizeCredential(makeSampleInput(0)));

  const rows: Array<Record<string, string | number>> = [];

  for (const n of BATCH_SIZES) {
    const inputs = Array.from({ length: n }, (_, i) => makeSampleInput(i));

    // 1. Canonicalize + SHA-256 fingerprint batch
    const tHashStart = performance.now();
    const fingerprints: string[] = new Array(n);
    for (let i = 0; i < n; i++) {
      const canonical = canonicalizeCredential(inputs[i]);
      fingerprints[i] = await computeDigitalFingerprint(canonical);
    }
    const hashMs = performance.now() - tHashStart;

    // 2. Build Certificate objects & seed ServerStore
    const certs = fingerprints.map((fp, i) => makeCertificate(i, fp));
    for (const c of certs) {
      serverStore.saveCertificate(c);
    }

    // 3. Portable proof encode + decode round-trip
    let totalProofBytes = 0;
    const tProofStart = performance.now();
    for (let i = 0; i < n; i++) {
      const encoded = encodePortableProof(certs[i], { hideCgpa: i % 2 === 0 });
      totalProofBytes += Buffer.byteLength(encoded, "utf8");
      const decoded = decodePortableProof(encoded);
      if (!decoded) throw new Error("Portable proof decode failed");
    }
    const proofMs = performance.now() - tProofStart;

    // 4. Verification lookup latency (1000 queries split 50/50 ID vs Hash)
    const lookups = 1000;
    const tVerifyStart = performance.now();
    for (let q = 0; q < lookups; q++) {
      const idx = (q * 7) % n;
      if (q % 2 === 0) {
        serverStore.verifyDocument({ id: certs[idx].id });
      } else {
        serverStore.verifyDocument({ hash: certs[idx].digitalFingerprint });
      }
    }
    const verifyMs = performance.now() - tVerifyStart;

    const heapMB = process.memoryUsage().heapUsed / (1024 * 1024);

    rows.push({
      batchSize: n,
      hashTotalMs: Number(hashMs.toFixed(2)),
      hashPerItemUs: Number(((hashMs * 1000) / n).toFixed(2)),
      proofRoundTripMs: Number(proofMs.toFixed(2)),
      avgProofBytes: Math.round(totalProofBytes / n),
      verify1kQueriesMs: Number(verifyMs.toFixed(2)),
      verifyPerQueryUs: Number(((verifyMs * 1000) / lookups).toFixed(2)),
      heapUsedMB: Number(heapMB.toFixed(2)),
    });
  }

  console.log("Batch Scaling Results:");
  console.table(rows);

  // 5. Binary PDF Buffer Hashing Throughput (1 MB and 5 MB buffers)
  const fileSizesMB = [1, 5];
  const fileRows: Array<Record<string, string | number>> = [];
  for (const mb of fileSizesMB) {
    const buf = new Uint8Array(mb * 1024 * 1024);
    for (let i = 0; i < buf.length; i += 4096) {
      buf[i] = i & 0xff;
    }
    const iterations = 20;
    const t0 = performance.now();
    for (let k = 0; k < iterations; k++) {
      await hashArrayBuffer(buf.buffer);
    }
    const elapsedMs = performance.now() - t0;
    const avgMs = elapsedMs / iterations;
    const throughputMBs = (mb * 1000) / avgMs;
    fileRows.push({
      fileSizeMB: mb,
      iterations,
      avgHashMs: Number(avgMs.toFixed(2)),
      throughputMBs: Number(throughputMBs.toFixed(1)),
    });
  }

  console.log("\nBinary File SHA-256 Throughput:");
  console.table(fileRows);
}

runBatchBenchmarks().catch((err) => {
  console.error(err);
  process.exit(1);
});
