"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Building2,
  FileSearch,
  GraduationCap,
  Lock,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Clock,
  FileCheck2,
  Send,
  Copy,
} from "lucide-react";

const USE_CASES = [
  {
    segment: "Background Screening (BGV)",
    icon: ShieldCheck,
    badge: "US & Global Screening Ops",
    pain: "Manual registrar email/phone verification loops add days to candidate onboarding and expose hiring teams to edited PDF transcripts.",
    solution:
      "FileOk computes deterministic SHA-256 byte hashes directly in the browser, validates Merkle inclusion proofs against CertificateRegistry.sol, and outputs printable Recruiter Clearance PDFs in seconds.",
  },
  {
    segment: "Universities & EdTech Issuers",
    icon: GraduationCap,
    badge: "Cohort & Degree Governance",
    pain: "Single-admin certificate portals risk unauthorized issuance or silent post-issue database alterations.",
    solution:
      "Mandatory Two-Person Approval requires an Exam Clerk to upload CSV batches and a distinct Registrar identity to countersign before anchoring one Merkle root on-chain.",
  },
  {
    segment: "Enterprise Employers & Recruiters",
    icon: FileSearch,
    badge: "Zero-Login Triage",
    pain: "Hiring managers will not create new accounts or install blockchain wallets just to check one applicant marksheet.",
    solution:
      "Zero-login drag-and-drop file check and live webcam QR scanner detect even a 1-byte modification and surface real-time revocation status clearly.",
  },
];

const SECURITY_BOUNDARIES = [
  {
    capability: "Drag-and-Drop PDF/Image SHA-256 Check",
    publicEvaluator: "Full Read-Only Access (Zero Login)",
    authenticatedStaff: "Included",
  },
  {
    capability: "Webcam QR Scan & Clearance Report PDF",
    publicEvaluator: "Full Read-Only Access (Zero Login)",
    authenticatedStaff: "Included",
  },
  {
    capability: "Interactive 1-Byte Tamper Lab",
    publicEvaluator: "Isolated Local Sandbox Only",
    authenticatedStaff: "N/A",
  },
  {
    capability: "CSV Batch Issuance & Merkle Root Proposal",
    publicEvaluator: "Blocked (No Admin Access)",
    authenticatedStaff: "Requires CLERK / ADMIN Session",
  },
  {
    capability: "Two-Person Approval & On-Chain Anchoring",
    publicEvaluator: "Blocked (No Admin Access)",
    authenticatedStaff: "Distinct REGISTRAR + Wallet Signer",
  },
  {
    capability: "Credential Revocation & Audit Logs",
    publicEvaluator: "Public Status Check Only",
    authenticatedStaff: "Institution-Scoped Authority Only",
  },
];

export default function SolutionsPage() {
  const [companyName, setCompanyName] = useState("");
  const [workEmail, setWorkEmail] = useState("");
  const [useCase, setUseCase] = useState("Background Screening (BGV)");
  const [volume, setVolume] = useState("1,000 – 10,000 checks / month");
  const [copiedBrief, setCopiedBrief] = useState(false);

  const pilotBrief = `FileOk Enterprise Pilot Inquiry\nOrganization: ${
    companyName.trim() || "[Company Name]"
  }\nContact Email: ${
    workEmail.trim() || "[Work Email]"
  }\nPrimary Workflow: ${useCase}\nEstimated Monthly Volume: ${volume}\nRequested Access: Isolated evaluation walkthrough (Public Verify API + Tamper Lab + Clerk/Registrar Governance demo with zero production admin exposure)`;

  const handleCopyBrief = async () => {
    try {
      await navigator.clipboard.writeText(pilotBrief);
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 2000);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F8FAFC] flex flex-col">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
            </div>
            <span className="text-xl font-bold tracking-tight text-[#0F172A]">
              FileOk
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              href="/how-it-works"
              className="hidden sm:inline-flex px-3.5 py-1.5 rounded-full text-sm font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              Architecture
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Staff Login</span>
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Verifier</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-12">
        {/* Commercial Hero */}
        <section className="max-w-3xl space-y-4">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700">
            <Building2 className="w-3.5 h-3.5" />
            <span>Enterprise &amp; Screening Readiness</span>
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A] leading-tight">
            Cryptographic credential verification built for screening teams and
            issuing institutions
          </h1>
          <p className="text-base text-[#475569] leading-relaxed">
            Replace multi-day manual registrar verification loops with
            deterministic SHA-256 byte verification, Arbitrum Sepolia Merkle
            inclusion proofs, encrypted IPFS storage, and role-locked
            Two-Person Governance.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/?action=verify"
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
            >
              <span>Test Live Verifier</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/?action=tamper"
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] text-[#0F172A] text-sm font-semibold transition-colors"
            >
              <span>Try 1-Byte Tamper Lab</span>
            </Link>
            <Link
              href="/pitch"
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] text-[#0F172A] text-sm font-semibold transition-colors"
            >
              <span>View Interactive Deck</span>
            </Link>
          </div>
        </section>

        {/* Buyer Pain Points & Fit */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {USE_CASES.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.segment}
                className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-3 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center">
                    <Icon className="w-5 h-5 text-indigo-600" />
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569]">
                    {item.badge}
                  </span>
                </div>
                <h2 className="text-base font-bold text-[#0F172A]">
                  {item.segment}
                </h2>
                <div className="text-xs text-[#64748B] space-y-2">
                  <p>
                    <strong className="text-[#0F172A]">Bottleneck:</strong>{" "}
                    {item.pain}
                  </p>
                  <p>
                    <strong className="text-emerald-700">FileOk Fix:</strong>{" "}
                    {item.solution}
                  </p>
                </div>
              </article>
            );
          })}
        </section>

        {/* Security Access Boundary Table */}
        <section className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden shadow-xs">
          <div className="p-6 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#0F172A]">
                Zero-Trust Access Separation (No Full-Admin Exposure)
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Public prospect evaluation is strictly scoped away from
                institutional issuance and revocation controls.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold shrink-0">
              <Lock className="w-3.5 h-3.5" />
              <span>Server-Enforced Roles</span>
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                  <th className="py-3 px-5 font-semibold">Capability</th>
                  <th className="py-3 px-5 font-semibold">
                    Public / External Evaluator
                  </th>
                  <th className="py-3 px-5 font-semibold">
                    Authenticated Staff (`/login`)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {SECURITY_BOUNDARIES.map((row) => (
                  <tr key={row.capability}>
                    <td className="py-3 px-5 font-medium text-[#0F172A]">
                      {row.capability}
                    </td>
                    <td className="py-3 px-5 text-[#475569]">
                      {row.publicEvaluator}
                    </td>
                    <td className="py-3 px-5 font-semibold text-indigo-700">
                      {row.authenticatedStaff}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Enterprise Pilot Brief Builder */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <FileCheck2 className="w-4 h-4" />
              <span>Guided Evaluation Track</span>
            </div>
            <h2 className="text-2xl font-bold text-[#0F172A]">
              Request a Technical Pilot or Integration Walkthrough
            </h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Generate a clean pilot specification for your screening or
              academic governance workflow. We provision isolated institution
              sandboxes separately after mutual verification—never in public
              admin mode.
            </p>
            <ul className="space-y-2 text-xs text-[#475569] pt-1">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>SHA-256 + Merkle inclusion verification test vectors</span>
              </li>
              <li className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Client-side byte hashing with optional AES-GCM IPFS pinning</span>
              </li>
              <li className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>Audited Clerk + Registrar two-person sign-off workflow</span>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4 shadow-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Company / Institution Name
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Acme Screening Inc."
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs text-[#0F172A] outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Work Email
                </label>
                <input
                  type="email"
                  value={workEmail}
                  onChange={(e) => setWorkEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs text-[#0F172A] outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Primary Use Case
                </label>
                <select
                  value={useCase}
                  onChange={(e) => setUseCase(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs text-[#0F172A] outline-none focus:border-indigo-500"
                >
                  <option>Background Screening (BGV)</option>
                  <option>University / EdTech Batch Issuance</option>
                  <option>ATS / Hiring Pipeline Integration</option>
                  <option>International Transcript Evaluation</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Monthly Verification Volume
                </label>
                <select
                  value={volume}
                  onChange={(e) => setVolume(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs text-[#0F172A] outline-none focus:border-indigo-500"
                >
                  <option>Under 1,000 checks / month</option>
                  <option>1,000 – 10,000 checks / month</option>
                  <option>10,000+ enterprise volume</option>
                </select>
              </div>
            </div>

            <pre className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-mono text-[#334155] whitespace-pre-wrap">
              {pilotBrief}
            </pre>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleCopyBrief}
                className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedBrief ? "Copied Brief!" : "Copy Pilot Brief"}</span>
              </button>
              <a
                href={`mailto:shauryaverma2811@gmail.com?subject=${encodeURIComponent(
                  `FileOk Pilot Inquiry — ${companyName.trim() || useCase}`
                )}&body=${encodeURIComponent(pilotBrief)}`}
                className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Open in Email Client</span>
              </a>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
