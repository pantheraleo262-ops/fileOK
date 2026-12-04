import type { Certificate, VerificationResult, InstitutionConfig } from "@/types";

const VALID_INSTITUTION_CODES: Map<string, InstitutionConfig> = new Map([
  ["1042", { code: "1042", name: "Haryana State Tech University", shortName: "HSTU", universityCode: 1042, authorized: true }],
  ["2091", { code: "2091", name: "Delhi Technological University", shortName: "DTU", universityCode: 2091, authorized: true }],
  ["3054", { code: "3054", name: "National Institute of Technology", shortName: "NIT", universityCode: 3054, authorized: true }],
  ["4108", { code: "4108", name: "Indian Institute of Science & Technology", shortName: "IIST", universityCode: 4108, authorized: true }],
  ["UIET-KUK-2026", { code: "UIET-KUK-2026", name: "University Institute of Engineering & Technology", shortName: "UIET", universityCode: 1042, authorized: true }],
  ["ACME-HR-8841", { code: "ACME-HR-8841", name: "ACME Corporation HR Division", shortName: "ACME", universityCode: 9001, authorized: true }],
  ["GDGC-DEMO-01", { code: "GDGC-DEMO-01", name: "Google Developer Groups on Campus", shortName: "GDGC", universityCode: 7777, authorized: true }],
]);

const SEED_CERTIFICATES: Certificate[] = [
  {
    id: "CERT-HSTU-2026-0482", digitalFingerprint: "0x4b785e783427187123bf04505f9f60cb57c91ad9fec0e3c5a61066c878931a22",
    studentName: "Rahul Sharma", studentRoll: "2022-CSE-0482", degree: "Bachelor of Technology in Computer Science & Engineering",
    graduationYear: 2026, cgpa: 8.85, honors: "First Class with Distinction", universityCode: 1042,
    universityName: "Haryana State Tech University", issuanceDate: "2026-06-15T10:30:00Z", blockTimestamp: 1781520600,
    blockNumber: 19842103, institutionalSigner: "0x89205A3A3b2A55388eC73170ce2FF0396542765A",
    transactionId: "0x91e84762c954df6a94fb21ec3d7790b83b3e0c0347209cf296541f53e6b72a44", isValid: true,
    ipfsCid: "QmXoypizjW3WknFiJnKLwHCnL72vedxjQkDDP1mXWo6uco",
    preparedBy: "Exam Clerk (Academic Section)", approvedBy: "Prof. S. K. Bansal (Registrar)", approvalTimestamp: 1781520600,
  },
  {
    id: "CERT-DTU-2026-1092", digitalFingerprint: "0xa72f5d94719b35e26b1a7741d476839441ec96307137b7fa84cbffef8720aa01",
    studentName: "Priya Patel", studentRoll: "2022-ECE-1092", degree: "Bachelor of Technology in Electronics & Communications",
    graduationYear: 2026, cgpa: 9.2, honors: "First Class with Distinction", universityCode: 2091,
    universityName: "Delhi Technological University", issuanceDate: "2026-06-20T14:15:00Z", blockTimestamp: 1781966100,
    blockNumber: 19845920, institutionalSigner: "0x4B0897b0513fdC7C541B6d9D7E929C4e5364D2dB",
    transactionId: "0x42cbf1064eeecbd0176840d25687cf65adfc01c10714c6e9ff9d618d7ef20491", isValid: true,
    ipfsCid: "QmZ4tDuvesekSs4qM5ZBKpXiZGun7S2CYtEZRB3DYXkjGx",
    preparedBy: "Exam Clerk (Academic Section)", approvedBy: "Dr. Arvind Rao (Registrar)", approvalTimestamp: 1781966100,
  },
  {
    id: "CERT-NIT-2025-0314", digitalFingerprint: "0x89b6dc0835f8e53995f32b8aa844df0e7ca1bf8703a9f022ef7c0502157a9120",
    studentName: "Amit Verma", studentRoll: "2021-MECH-0314", degree: "Bachelor of Technology in Mechanical Engineering",
    graduationYear: 2025, cgpa: 7.6, honors: "Second Class Division", universityCode: 3054,
    universityName: "National Institute of Technology", issuanceDate: "2025-07-10T11:00:00Z", blockTimestamp: 1752145200,
    blockNumber: 18210412, institutionalSigner: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
    transactionId: "0xdc439f0714b26715f3ecab4458f310f846e91cb345a90d4538965f7c358f2882", isValid: false,
    ipfsCid: "QmPZ9gcCEpqKTo6aq61g2nXGUhM49wbdukSeaTGDvKnWax",
    revocationReason: "Senate Order #SO-2025/44 — Academic misconduct", revocationDate: "2025-09-18T09:30:00Z",
    preparedBy: "Exam Clerk (Academic Section)", approvedBy: "Prof. M. K. Sharma (Registrar)",
  },
  {
    id: "CERT-HSTU-2026-0771", digitalFingerprint: "0x3f5108b34007119e7ca85651c6c5ad35b75f82ce6a84eb1a646c21e64908bd18",
    studentName: "Ananya Iyer", studentRoll: "2022-CSE-0771", degree: "Bachelor of Technology in Computer Science & Engineering",
    graduationYear: 2026, cgpa: 9.65, honors: "Chancellor's Gold Medalist", universityCode: 1042,
    universityName: "Haryana State Tech University", issuanceDate: "2026-06-15T11:00:00Z", blockTimestamp: 1781522400,
    blockNumber: 19842210, institutionalSigner: "0x89205A3A3b2A55388eC73170ce2FF0396542765A",
    transactionId: "0xfe0843ca2058e0a16c35fb1925b6e4e5b3ec0fa508ffb8c5697274da51139e72", isValid: true,
    ipfsCid: "QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG",
    preparedBy: "Exam Clerk (Academic Section)", approvedBy: "Prof. S. K. Bansal (Registrar)", approvalTimestamp: 1781522400,
  },
];

class ServerStore {
  private certificates: Map<string, Certificate> = new Map();
  private hashIndex: Map<string, string> = new Map();

  constructor() {
    for (const cert of SEED_CERTIFICATES) {
      this.saveCertificate(cert);
    }
  }

  private normalizeHash(hash: string): string {
    return hash.trim().toLowerCase().replace(/^0x/, "");
  }

  getAllCertificates(): Certificate[] {
    return Array.from(this.certificates.values());
  }

  getCertificateById(id: string): Certificate | undefined {
    return this.certificates.get(id.trim().toLowerCase());
  }

  getCertificateByHash(hash: string): Certificate | undefined {
    const id = this.hashIndex.get(this.normalizeHash(hash));
    return id ? this.certificates.get(id) : undefined;
  }

  saveCertificate(cert: Certificate): void {
    const key = cert.id.toLowerCase();
    this.certificates.set(key, cert);
    if (cert.digitalFingerprint) {
      this.hashIndex.set(this.normalizeHash(cert.digitalFingerprint), key);
    }
  }

  verifyDocument(query: { id?: string; hash?: string; fileHash?: string }): VerificationResult {
    if (query.id) {
      const cert = this.getCertificateById(query.id);
      if (cert) {
        if (!cert.isValid) {
          return { status: "REVOKED", certificate: cert, message: "This credential was officially revoked." };
        }
        return { status: "AUTHENTIC", certificate: cert, calculatedHash: cert.digitalFingerprint, message: "Official credential verified." };
      }
    }
    const targetHash = (query.hash || query.fileHash)?.trim().toLowerCase();
    if (targetHash) {
      const cert = this.getCertificateByHash(targetHash);
      if (cert) {
        if (!cert.isValid) {
          return { status: "REVOKED", certificate: cert, calculatedHash: targetHash, message: "Certificate found but REVOKED." };
        }
        return { status: "AUTHENTIC", certificate: cert, calculatedHash: targetHash, message: "Digital fingerprint matches the registry." };
      }
      return { status: "TAMPERED", calculatedHash: targetHash, message: "Fingerprint does not match any official record." };
    }
    return { status: "NOT_FOUND", message: "No credential matches the provided identifier." };
  }

  validateInstitutionCode(code: string): InstitutionConfig | null {
    return VALID_INSTITUTION_CODES.get(code.trim()) || null;
  }
}

export const serverStore = new ServerStore();
