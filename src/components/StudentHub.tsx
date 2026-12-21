"use client";

import React, { useState, useEffect } from "react";
import QRCode from "qrcode";
import {
  Download,
  Share2,
  ExternalLink,
  CheckCircle,
  Copy,
  Lock,
  ArrowRight,
  LogOut,
  QrCode,
} from "lucide-react";
import { Certificate } from "@/types";
import {
  SUPPORTED_UNIVERSITIES,
  getCertificateByRoll,
} from "@/lib/registry";
import { generateCertificatePDF } from "@/lib/pdfGenerator";
import {
  generateVerificationUrl,
  PRIVACY_DISCLOSURE_NOTICE,
} from "@/lib/credential";
import { BottomSheet } from "./BottomSheet";
import {
  BlurIconSwap,
  DrawCheckIcon,
  ProgressMorphButton,
  SquashToggle,
} from "./MicroInteractions";

export const StudentHub: React.FC = () => {
  const [selectedUniCode, setSelectedUniCode] = useState<number>(1042);
  const [rollNumber, setRollNumber] = useState("");
  const [activeCertificate, setActiveCertificate] =
    useState<Certificate | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoadingCert, setIsLoadingCert] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [downloadMorph, setDownloadMorph] = useState<"idle" | "loading" | "sent">("idle");
  const [isPrivacyMode, setIsPrivacyMode] = useState(false);
  const [showLinkedInModal, setShowLinkedInModal] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  useEffect(() => {
    let active = true;
    if (!activeCertificate) {
      return () => {
        active = false;
      };
    }
    const url = generateVerificationUrl(activeCertificate, {
      hideCgpa: isPrivacyMode,
    });
    QRCode.toDataURL(url, {
      width: 180,
      margin: 1,
      color: { dark: "#0F172A", light: "#FFFFFF" },
    })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [activeCertificate, isPrivacyMode]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (!rollNumber.trim()) {
      setErrorMessage("Please enter your official student roll number.");
      return;
    }

    setIsLoadingCert(true);
    try {
      const res = await fetch(
        `/api/certificates?universityCode=${encodeURIComponent(selectedUniCode)}&studentRoll=${encodeURIComponent(rollNumber.trim())}`
      );
      if (res.ok) {
        const data = await res.json();
        const dbCert = data?.certificates?.[0];
        if (dbCert) {
          setActiveCertificate({
            id: dbCert.id,
            digitalFingerprint: dbCert.document_sha256,
            studentName: dbCert.student_name,
            studentRoll: dbCert.student_roll,
            degree: dbCert.degree,
            graduationYear: dbCert.graduation_year,
            cgpa: Number(dbCert.cgpa),
            honors: dbCert.honors,
            universityCode: dbCert.university_code,
            universityName: dbCert.university_name,
            issuanceDate: dbCert.created_at,
            blockTimestamp: Math.floor(new Date(dbCert.created_at).getTime() / 1000),
            blockNumber: dbCert.block_number || 0,
            institutionalSigner: dbCert.institutional_signer,
            transactionId: dbCert.tx_hash,
            isValid: dbCert.issuance_status !== "REVOKED",
            ipfsCid: dbCert.ipfs_cid || undefined,
            preparedBy: dbCert.prepared_by,
            approvedBy: dbCert.approved_by,
          });
          return;
        }
      }
    } catch {
      // Fall through to isolated Demo store when DB is not configured
    } finally {
      setIsLoadingCert(false);
    }

    const cert = getCertificateByRoll(selectedUniCode, rollNumber.trim());
    if (!cert) {
      setErrorMessage(
        "No certificates yet — they'll appear here once your institution issues them"
      );
      return;
    }

    setActiveCertificate(cert);
  };

  const handleDemoLogin = (uniCode: number, roll: string) => {
    setSelectedUniCode(uniCode);
    setRollNumber(roll);
    setErrorMessage("");
    const cert = getCertificateByRoll(uniCode, roll);
    if (cert) {
      setActiveCertificate(cert);
    }
  };

  const handleDownloadPDF = async () => {
    if (!activeCertificate) return;
    setIsDownloading(true);
    setDownloadMorph("loading");
    try {
      await generateCertificatePDF(activeCertificate, { download: true });
      setDownloadMorph("sent");
      window.setTimeout(() => setDownloadMorph("idle"), 1600);
    } catch (e) {
      console.error("PDF generation failed:", e);
      setDownloadMorph("idle");
    } finally {
      setIsDownloading(false);
    }
  };

  const getPublicVerificationUrl = (cert: Certificate) => {
    return generateVerificationUrl(cert, { hideCgpa: isPrivacyMode });
  };

  const handleCopyLink = () => {
    if (!activeCertificate) return;
    const url = getPublicVerificationUrl(activeCertificate);
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const getLinkedInAddCertificationUrl = (cert: Certificate) => {
    const baseUrl = "https://www.linkedin.com/profile/add";
    const params = new URLSearchParams({
      startTask: "CERTIFICATION_NAME",
      name: cert.degree,
      organizationName: cert.universityName,
      issueYear: cert.graduationYear.toString(),
      issueMonth: "6",
      certId: cert.id,
      certUrl: getPublicVerificationUrl(cert),
    });
    return `${baseUrl}?${params.toString()}`;
  };

  return (
    <div className="max-w-4xl mx-auto py-6 space-y-6">
      {/* Head banner */}
      <div className="text-center space-y-2">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F0F0F] tracking-tight">
          Student Self-Service Hub
        </h1>
        <p className="text-sm text-[#606060] max-w-lg mx-auto">
          Access and share your tamper-proof academic degrees. Sign in with your
          University Code and Roll Number.
        </p>
      </div>

      {!activeCertificate ? (
        /* Access Gate Form (YouTube Light Card) */
        <div className="max-w-md mx-auto p-6 sm:p-8 rounded-2xl bg-white border border-[#E5E5E5] shadow-xs space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-[#E5E5E5]">
            <div className="w-10 h-10 rounded-full bg-[#F2F2F2] flex items-center justify-center text-[#0F0F0F]">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0F0F0F]">
                Student Credential Access
              </h2>
              <p className="text-xs text-[#606060]">
                Official Institutional Registry Login
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F0F0F] mb-1">
                Issuing University
              </label>
              <select
                value={selectedUniCode}
                onChange={(e) => setSelectedUniCode(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#F8F9FA] border border-[#CCCCCC] focus:border-[#065FD4] focus:bg-white text-[#0F0F0F] text-base md:text-sm outline-none transition-all"
              >
                {SUPPORTED_UNIVERSITIES.map((uni) => (
                  <option key={uni.code} value={uni.code}>
                    {uni.code} — {uni.name} ({uni.shortName})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F0F0F] mb-1">
                Student Roll / Registration Number
              </label>
              <input
                type="text"
                value={rollNumber}
                onChange={(e) => setRollNumber(e.target.value)}
                placeholder="e.g. 2022-CSE-0482"
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#F8F9FA] border border-[#CCCCCC] focus:border-[#065FD4] focus:bg-white text-[#0F0F0F] text-base md:text-sm outline-none transition-all placeholder:text-[#909090]"
              />
            </div>

            {errorMessage && (
              <p className="text-xs text-[#C5221F] bg-[#FCE8E6] rounded-xl p-3">
                {errorMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={isLoadingCert}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-full bg-[#0F0F0F] hover:bg-[#272727] active:scale-95 disabled:opacity-50 text-white text-sm font-semibold transition-all duration-150 shadow-xs hover:shadow-sm"
            >
              <span>{isLoadingCert ? "Checking Registry..." : "Access My Credentials"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Demo Login Chips (YouTube List Style with Tactile Hover) */}
          <div className="pt-4 border-t border-[#E5E5E5] space-y-2">
            <span className="text-[11px] font-semibold text-[#606060] uppercase tracking-wider block">
              1-Click Demo Graduate Logins:
            </span>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => handleDemoLogin(1042, "2022-CSE-0482")}
                className="flex items-center justify-between p-3 rounded-xl bg-[#F8F9FA] hover:bg-indigo-50/30 hover:border-indigo-200 border border-[#E5E5E5] text-left hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] transition-all duration-150 shadow-2xs"
              >
                <div>
                  <span className="text-sm font-semibold text-[#0F0F0F]">
                    Rahul Sharma
                  </span>
                  <p className="text-xs text-[#606060]">
                    HSTU (1042) • Roll: 2022-CSE-0482
                  </p>
                </div>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#E6F4EA] text-[#137333] font-medium">
                  Active
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleDemoLogin(2091, "2022-ECE-1092")}
                className="flex items-center justify-between p-3 rounded-xl bg-[#F8F9FA] hover:bg-indigo-50/30 hover:border-indigo-200 border border-[#E5E5E5] text-left hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] transition-all duration-150 shadow-2xs"
              >
                <div>
                  <span className="text-sm font-semibold text-[#0F0F0F]">
                    Priya Patel
                  </span>
                  <p className="text-xs text-[#606060]">
                    DTU (2091) • Roll: 2022-ECE-1092
                  </p>
                </div>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#E6F4EA] text-[#137333] font-medium">
                  Active
                </span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Authenticated Student Dashboard */
        <div className="space-y-6">
          {/* Top Actions Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-2xl bg-white border border-[#E5E5E5] gap-3 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#E6F4EA] flex items-center justify-center text-[#137333]">
                <CheckCircle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-[#0F0F0F]">
                  Welcome, {activeCertificate.studentName}
                </h2>
                <p className="text-xs text-[#606060]">
                  Official Academic Record // {activeCertificate.universityName}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="px-3 py-1 rounded-full bg-[#F8FAFC] border border-[#E2E8F0]">
                <SquashToggle
                  checked={isPrivacyMode}
                  onChange={() => setIsPrivacyMode((prev) => !prev)}
                  label={isPrivacyMode ? "CGPA Hidden" : "Hide CGPA"}
                  ariaLabel="Toggle Hide CGPA"
                />
              </div>

              <button
                type="button"
                onClick={handleCopyLink}
                className="btn-square-fill flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-[#F2F2F2] hover:bg-[#E5E5E5] active:scale-95 text-[#0F0F0F] text-xs font-semibold transition-all duration-150 shadow-2xs cursor-pointer"
              >
                <BlurIconSwap
                  swapped={copiedLink}
                  iconA={<Copy className="w-3.5 h-3.5" />}
                  iconB={<DrawCheckIcon className="w-3.5 h-3.5 text-[#137333]" />}
                />
                <span>{copiedLink ? "Copied!" : "Copy Public Link"}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowLinkedInModal(true)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0A66C2] hover:bg-[#004182] hover:-translate-y-0.5 active:translate-y-0 active:scale-95 text-white text-xs font-semibold transition-all duration-150 shadow-xs hover:shadow-sm"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Add to LinkedIn</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveCertificate(null)}
                className="flex items-center gap-1 px-3 py-2 rounded-full bg-[#F2F2F2] hover:bg-[#E5E5E5] active:scale-95 text-[#606060] hover:text-[#0F0F0F] text-xs transition-all duration-150"
                title="Logout"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Elegant Certificate Preview Card */}
          <div className="relative rounded-3xl border-2 border-[#D4AF37] bg-gradient-to-b from-[#FEFEFC] to-[#FAF8F2] p-8 sm:p-12 shadow-sm overflow-hidden text-[#0F0F0F]">
            {/* Corner Decorative Lines */}
            <div className="absolute top-4 left-4 w-6 h-6 border-t-2 border-l-2 border-[#D4AF37]" />
            <div className="absolute top-4 right-4 w-6 h-6 border-t-2 border-r-2 border-[#D4AF37]" />
            <div className="absolute bottom-4 left-4 w-6 h-6 border-b-2 border-l-2 border-[#D4AF37]" />
            <div className="absolute bottom-4 right-4 w-6 h-6 border-b-2 border-r-2 border-[#D4AF37]" />

            <div className="relative z-10 text-center space-y-6">
              {/* Seal */}
              <div className="flex justify-center">
                <div className="w-14 h-14 rounded-full bg-[#1E3A8A] flex items-center justify-center text-[#D4AF37] font-serif font-bold text-xs shadow-md ring-4 ring-[#D4AF37]/30">
                  VERITAS
                </div>
              </div>

              {/* Institution Title */}
              <div>
                <h3 className="text-2xl sm:text-3xl font-serif font-bold text-[#1E3A8A] tracking-wide uppercase">
                  {activeCertificate.universityName}
                </h3>
                <p className="text-xs text-[#606060] tracking-widest uppercase font-mono mt-1">
                  OFFICIAL DEGREE OF CONFERMENT // CODE:{" "}
                  {activeCertificate.universityCode}
                </p>
              </div>

              <div className="w-28 h-[1px] bg-[#D4AF37] mx-auto" />

              <p className="text-xs sm:text-sm text-[#606060] italic font-serif">
                This is to certify that
              </p>

              {/* Student Name */}
              <div className="space-y-1">
                <h2 className="text-3xl sm:text-4xl font-serif font-extrabold text-[#0F0F0F] tracking-tight">
                  {activeCertificate.studentName}
                </h2>
                <p className="text-xs font-mono text-[#065FD4] font-semibold tracking-wider">
                  REGISTRATION NO: {activeCertificate.studentRoll}
                </p>
              </div>

              <p className="text-xs sm:text-sm text-[#606060] italic font-serif max-w-lg mx-auto">
                having satisfied all the curriculum requirements and Senate
                regulations, is admitted to the degree of
              </p>

              {/* Degree */}
              <div className="py-2">
                <h4 className="text-xl sm:text-2xl font-serif font-bold text-[#1E3A8A]">
                  {activeCertificate.degree}
                </h4>
                <div className="inline-flex items-center gap-2 mt-2 px-4 py-1 rounded-full bg-amber-50 border border-amber-200 text-[#B06000] text-xs font-semibold">
                  <span>Class of {activeCertificate.graduationYear}</span>
                  <span>•</span>
                  <span>
                    CGPA:{" "}
                    {isPrivacyMode
                      ? "Hidden (Privacy Mode)"
                      : `${activeCertificate.cgpa.toFixed(2)} / 10.00`}
                  </span>
                  <span>•</span>
                  <span>{activeCertificate.honors}</span>
                </div>
              </div>

              {/* Signatures & Footer metadata */}
              <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-left text-[11px] text-slate-700 space-y-1">
                <div className="font-semibold text-blue-900">
                  Privacy Scope (Hide CGPA Toggle):
                </div>
                <p>• {PRIVACY_DISCLOSURE_NOTICE.uiHide}</p>
                <p>• {PRIVACY_DISCLOSURE_NOTICE.pdfRedact}</p>
                <p>• {PRIVACY_DISCLOSURE_NOTICE.documentAccess}</p>
              </div>

              <div className="pt-6 border-t border-[#E5E5E5] flex flex-col sm:flex-row items-center justify-between gap-4 text-left">
                <div>
                  <span className="text-[10px] text-[#606060] font-mono uppercase block">
                    Certificate Credential ID
                  </span>
                  <span className="text-xs font-mono font-bold text-[#0F0F0F]">
                    {activeCertificate.id}
                  </span>
                  <span className="block text-[11px] text-[#137333] font-semibold mt-1">
                    Status: {activeCertificate.isValid ? "Active & Verified" : "Revoked"}
                  </span>
                </div>

                <div className="text-center sm:text-right">
                  <span className="text-[10px] text-[#606060] font-mono uppercase block">
                    Digital Fingerprint
                  </span>
                  <span className="text-[11px] font-mono text-[#137333] font-medium break-all">
                    {activeCertificate.digitalFingerprint.slice(0, 22)}...
                    {activeCertificate.digitalFingerprint.slice(-10)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Live QR Code & Privacy Share Card */}
          <div className="rounded-2xl border border-[#E5E5E5] bg-white p-5 shadow-xs flex flex-col sm:flex-row items-center gap-5 animate-stagger-in">
            <div className="shrink-0 p-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
              {qrDataUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={qrDataUrl}
                  alt="Portable Verification QR Code"
                  className="w-28 h-28 rounded-lg"
                />
              ) : (
                <div className="w-28 h-28 flex items-center justify-center text-[#94A3B8]">
                  <QrCode className="w-8 h-8" />
                </div>
              )}
            </div>
            <div className="flex-1 space-y-2 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h3 className="text-sm font-bold text-[#0F0F0F]">
                  Instant Recruiter QR Code
                </h3>
                <span
                  className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold ${
                    isPrivacyMode
                      ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                      : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  }`}
                >
                  {isPrivacyMode ? "CGPA Redacted" : "Full Transcript Link"}
                </span>
              </div>
              <p className="text-xs text-[#606060] leading-relaxed">
                Employers can scan this QR with any smartphone or FileOk Scanner.{" "}
                {isPrivacyMode
                  ? "Privacy Mode is ON — your CGPA is omitted from the shared link."
                  : "Toggle Hide CGPA above to mask numeric scores automatically."}
              </p>
              <div className="text-[11px] font-mono text-[#475569] truncate max-w-md mx-auto sm:mx-0">
                Issued:{" "}
                {new Date(activeCertificate.issuanceDate).toLocaleDateString()} •
                Signer: {activeCertificate.institutionalSigner.slice(0, 10)}...
              </div>
            </div>
          </div>

          {/* Primary Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-3">
            <ProgressMorphButton
              state={downloadMorph}
              onClick={handleDownloadPDF}
              disabled={isDownloading}
              icon={<Download className="w-4 h-4" />}
              idleLabel="Download Official Certified PDF"
              loadingLabel="Generating Stamped PDF..."
              sentLabel="PDF Downloaded"
              className="flex-1 py-3 px-6 bg-[#0F0F0F] hover:bg-[#272727] text-white shadow-xs hover:shadow-sm"
            />

            <button
              type="button"
              onClick={handleCopyLink}
              className="flex items-center justify-center gap-2 min-h-[44px] py-3 px-6 rounded-full bg-[#F2F2F2] hover:bg-[#E5E5E5] hover:-translate-y-0.5 active:translate-y-0 active:scale-98 text-[#0F0F0F] font-semibold text-sm transition-all duration-150 shadow-2xs cursor-pointer"
            >
              <BlurIconSwap
                swapped={copiedLink}
                iconA={<Copy className="w-4 h-4" />}
                iconB={<DrawCheckIcon className="w-4 h-4 text-[#137333]" />}
              />
              <span>
                {copiedLink ? "Link Copied!" : "Copy Public Verification Link"}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* LinkedIn Certification Bottom Sheet Drawer */}
      <BottomSheet
        open={Boolean(showLinkedInModal && activeCertificate)}
        onClose={() => setShowLinkedInModal(false)}
        title="Add Degree to LinkedIn Profile"
      >
        {activeCertificate && (
          <div className="space-y-4">
            <p className="text-xs text-[#606060]">
              Recruiters can click the credential link directly on your LinkedIn
              profile to verify your degree authenticity in 1-click.
            </p>

            <div className="p-3.5 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5] space-y-2 text-xs">
              <div>
                <span className="text-[#606060]">Degree:</span>{" "}
                <span className="text-[#0F0F0F] font-semibold">
                  {activeCertificate.degree}
                </span>
              </div>
              <div>
                <span className="text-[#606060]">Issuing Org:</span>{" "}
                <span className="text-[#0F0F0F] font-semibold">
                  {activeCertificate.universityName}
                </span>
              </div>
              <div>
                <span className="text-[#606060]">Credential ID:</span>{" "}
                <span className="text-[#065FD4] font-mono font-medium">
                  {activeCertificate.id}
                </span>
              </div>
              <div>
                <span className="text-[#606060]">Verification URL:</span>{" "}
                <span className="text-[#137333] font-mono text-[10px] break-all">
                  {getPublicVerificationUrl(activeCertificate)}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowLinkedInModal(false)}
                className="min-h-[44px] px-4 py-2 rounded-full bg-[#F2F2F2] hover:bg-[#E5E5E5] active:scale-95 text-[#0F0F0F] text-xs font-medium transition-all"
              >
                Close
              </button>
              <a
                href={getLinkedInAddCertificationUrl(activeCertificate)}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0A66C2] hover:bg-[#004182] active:scale-95 text-white text-xs font-semibold transition-all shadow-xs"
              >
                <span>Open LinkedIn Form</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
