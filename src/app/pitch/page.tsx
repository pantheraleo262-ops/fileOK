"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Printer,
  Maximize2,
  Minimize2,
  ArrowLeft,
  ArrowRight,
  AlertTriangle,
  Clock,
  Building2,
  GraduationCap,
  FileSearch,
  Zap,
  Fingerprint,
  GitBranch,
  Database,
  EyeOff,
  Eye,
  UserCheck,
  Ban,
  FileCheck2,
  Users,
  Sparkles,
} from "lucide-react";
import { MiniTamperLab } from "@/components/MiniTamperLab";

const TOTAL_SLIDES = 7;
const AUTO_PLAY_INTERVAL_MS = 8000;

export default function PitchPage() {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isAutoPlay, setIsAutoPlay] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hideCgpaDemo, setHideCgpaDemo] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [liveOrigin, setLiveOrigin] = useState<string>("https://fileok.vercel.app");

  const nextSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev + 1) % TOTAL_SLIDES);
    setProgress(0);
  }, []);

  const prevSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev - 1 + TOTAL_SLIDES) % TOTAL_SLIDES);
    setProgress(0);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (typeof document === "undefined") return;
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen errors if blocked by browser
    }
  }, []);

  // Generate QR code for live deployment URL
  useEffect(() => {
    const origin =
      typeof window !== "undefined" && window.location.origin
        ? window.location.origin
        : "https://fileok.vercel.app";

    QRCode.toDataURL(origin, {
      width: 240,
      margin: 1,
      color: { dark: "#0F172A", light: "#FFFFFF" },
    })
      .then((url) => {
        setLiveOrigin(origin);
        setQrDataUrl(url);
      })
      .catch(() => {});
  }, []);

  // Sync fullscreen state with browser
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  // Keyboard navigation: Left/Right arrows and F for fullscreen
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        nextSlide();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prevSlide();
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [nextSlide, prevSlide, toggleFullscreen]);

  // Auto-Play Video Mode (8s per slide with smooth progress bar)
  useEffect(() => {
    if (!isAutoPlay) return;

    const tickMs = 80;
    const step = (tickMs / AUTO_PLAY_INTERVAL_MS) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev + step >= 100) {
          setCurrentSlide((s) => (s + 1) % TOTAL_SLIDES);
          return 0;
        }
        return prev + step;
      });
    }, tickMs);

    return () => clearInterval(timer);
  }, [isAutoPlay]);

  const handleToggleAutoPlay = () => {
    setIsAutoPlay((prev) => !prev);
    setProgress(0);
  };

  const handlePrint = () => {
    setIsAutoPlay(false);
    window.print();
  };

  const slideContainerClass = (index: number) =>
    `pitch-slide w-full min-h-screen flex-col justify-center px-8 sm:px-16 lg:px-24 py-16 print:py-12 ${
      index === currentSlide ? "flex" : "hidden print:flex"
    }`;

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#0F172A] relative selection:bg-emerald-100 selection:text-emerald-900">
      {/* Subtle Top Exit Link (hidden in print & fullscreen) */}
      <div className="fixed top-5 left-6 z-40 print:hidden">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-medium text-[#64748B] hover:text-[#0F172A] hover:border-[#CBD5E1] transition-all"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Exit Pitch
        </Link>
      </div>

      {/* SLIDE 1: TITLE */}
      <section className={slideContainerClass(0)}>
        <div className="max-w-5xl mx-auto w-full space-y-8">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ECFDF5] border border-emerald-200 text-emerald-700 text-xs font-semibold tracking-wide uppercase">
            <Sparkles className="w-3.5 h-3.5" />
            GDGC Blockchain Team
          </div>

          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-[#ECFDF5] border border-emerald-200 flex items-center justify-center">
                <ShieldCheck className="w-8 h-8 text-[#10B981]" />
              </div>
              <span className="text-2xl font-bold tracking-tight text-[#0F172A]">
                FileOk
              </span>
            </div>

            <h1 className="text-4xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-[#0F172A] leading-[1.08]">
              Tamper-Proof Academic{" "}
              <span className="text-[#10B981]">Credential Verification</span>
            </h1>

            <p className="text-xl sm:text-2xl text-[#64748B] max-w-3xl leading-relaxed">
              Instant degree authentication combining Web2 speed with Web3
              immutability — zero wallets, zero friction.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-4">
            <span className="px-4 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-sm font-medium text-[#0F172A]">
              Zero-Login Recruiter Check
            </span>
            <span className="px-4 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-sm font-medium text-[#0F172A]">
              SHA-256 + Merkle Anchoring
            </span>
            <span className="px-4 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-sm font-medium text-[#0F172A]">
              Arbitrum Sepolia + IPFS
            </span>
          </div>
        </div>
      </section>

      {/* SLIDE 2: THE REAL PROBLEM */}
      <section className={slideContainerClass(1)}>
        <div className="max-w-5xl mx-auto w-full space-y-10">
          <div className="space-y-3">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-600">
              02 // The Real Problem
            </span>
            <h2 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#0F172A]">
              Academic Verification Is Slow &amp; Broken
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-7 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
              <div className="w-11 h-11 rounded-xl bg-red-50 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6 text-red-500" />
              </div>
              <div className="text-3xl font-bold text-[#0F172A]">Fake Degrees</div>
              <p className="text-sm text-[#64748B] leading-relaxed">
                PDF transcripts and CGPA numbers are trivially edited in seconds
                with zero visual trace.
              </p>
            </div>

            <div className="p-7 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
              <div className="w-11 h-11 rounded-xl bg-amber-50 flex items-center justify-center">
                <Clock className="w-6 h-6 text-amber-500" />
              </div>
              <div className="text-3xl font-bold text-[#0F172A]">5–15 Days</div>
              <p className="text-sm text-[#64748B] leading-relaxed">
                Manual registrar emails, sealed envelopes, and siloed portals
                stall international hiring.
              </p>
            </div>

            <div className="p-7 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
              <div className="w-11 h-11 rounded-xl bg-blue-50 flex items-center justify-center">
                <Zap className="w-6 h-6 text-[#2563EB]" />
              </div>
              <div className="text-3xl font-bold text-[#0F172A]">Speed vs. Trust</div>
              <p className="text-sm text-[#64748B] leading-relaxed">
                HR teams skip rigorous background checks to close offers fast —
                inviting credential fraud.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SLIDE 3: THE SOLUTION (3-TIER ARCHITECTURE) */}
      <section className={slideContainerClass(2)}>
        <div className="max-w-5xl mx-auto w-full space-y-10">
          <div className="space-y-3">
            <span className="text-xs font-bold uppercase tracking-widest text-[#10B981]">
              03 // The Solution
            </span>
            <h2 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#0F172A]">
              Three-Tier Trust Architecture
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-7 rounded-2xl bg-[#EEF2FF]/60 border border-indigo-200 space-y-4">
              <div className="w-12 h-12 rounded-xl bg-[#6366F1] text-white flex items-center justify-center">
                <Building2 className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-[#0F172A]">University Portal</h3>
              <ul className="space-y-2 text-sm text-[#475569]">
                <li>• Institution Access Code gate</li>
                <li>• Bulk CSV &amp; Merkle issuance</li>
                <li>• Clerk → Registrar approval</li>
              </ul>
            </div>

            <div className="p-7 rounded-2xl bg-[#EFF6FF]/60 border border-blue-200 space-y-4">
              <div className="w-12 h-12 rounded-xl bg-[#2563EB] text-white flex items-center justify-center">
                <GraduationCap className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-[#0F172A]">Student Hub</h3>
              <ul className="space-y-2 text-sm text-[#475569]">
                <li>• Roll-number self-service</li>
                <li>• Stamped PDF + QR export</li>
                <li>• Privacy-first CGPA redaction</li>
              </ul>
            </div>

            <div className="p-7 rounded-2xl bg-[#ECFDF5]/70 border border-emerald-200 space-y-4">
              <div className="w-12 h-12 rounded-xl bg-[#10B981] text-white flex items-center justify-center">
                <FileSearch className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-[#0F172A]">
                Zero-Login Verifier
              </h3>
              <ul className="space-y-2 text-sm text-[#475569]">
                <li>• Drop PDF, scan QR, or ID lookup</li>
                <li>• Instant Authentic / Revoked check</li>
                <li>• 1-click HR Clearance Report</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* SLIDE 4: HOW WEB2 + WEB3 WORK TOGETHER */}
      <section className={slideContainerClass(3)}>
        <div className="max-w-5xl mx-auto w-full space-y-10">
          <div className="space-y-3">
            <span className="text-xs font-bold uppercase tracking-widest text-[#6366F1]">
              04 // Hybrid Pipeline
            </span>
            <h2 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#0F172A]">
              How Web2 + Web3 Work Together
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
            {[
              {
                step: "01",
                title: "Next.js UI",
                desc: "Fast Web2 uploads, CSV parsing, and zero-wallet UX.",
                icon: Zap,
                tint: "bg-[#EFF6FF] border-blue-200 text-[#2563EB]",
              },
              {
                step: "02",
                title: "SHA-256 Fingerprint",
                desc: "Canonical degree data hashed in-browser in <50ms.",
                icon: Fingerprint,
                tint: "bg-[#ECFDF5] border-emerald-200 text-[#10B981]",
              },
              {
                step: "03",
                title: "Merkle Tree Batch",
                desc: "Hundreds of student hashes compress into one Merkle Root.",
                icon: GitBranch,
                tint: "bg-[#EEF2FF] border-indigo-200 text-[#6366F1]",
              },
              {
                step: "04",
                title: "IPFS + Solidity",
                desc: "Pinned on IPFS & anchored in CertificateRegistry.sol.",
                icon: Database,
                tint: "bg-amber-50 border-amber-200 text-amber-600",
              },
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="relative p-6 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col justify-between space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center ${item.tint}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="font-mono text-xs font-bold text-[#94A3B8]">
                      STEP {item.step}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-[#0F172A]">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[#64748B] mt-1 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                  {idx < 3 && (
                    <ArrowRight className="hidden lg:block w-4 h-4 text-[#94A3B8] absolute -right-3 top-1/2 -translate-y-1/2 z-10 bg-white rounded-full" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SLIDE 5: INTERACTIVE LIVE DEMO (SPLIT-SCREEN) */}
      <section className={slideContainerClass(4)}>
        <div className="max-w-5xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left: Explanation + Privacy Toggle */}
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#2563EB]">
                05 // Live Interactive Demo
              </span>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A]">
                Tamper Detection &amp; Selective Privacy
              </h2>
            </div>

            <ul className="space-y-3 text-sm text-[#475569]">
              <li className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] mt-2 shrink-0" />
                <span>
                  Edit the CGPA on the right to see the SHA-256 avalanche effect
                  invalidate the document immediately.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB] mt-2 shrink-0" />
                <span>
                  Students can share portable proofs while hiding sensitive
                  grades from third-party viewers.
                </span>
              </li>
            </ul>

            {/* Live Hide CGPA Toggle */}
            <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Selective Disclosure Preview
                </span>
                <button
                  type="button"
                  onClick={() => setHideCgpaDemo((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    hideCgpaDemo
                      ? "bg-[#2563EB] text-white"
                      : "bg-white border border-[#E2E8F0] text-[#0F172A] hover:bg-[#F1F5F9]"
                  }`}
                >
                  {hideCgpaDemo ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      Hide CGPA: ON
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      Hide CGPA: OFF
                    </>
                  )}
                </button>
              </div>
              <div className="flex items-center justify-between text-sm pt-1 border-t border-[#E2E8F0]">
                <span className="text-[#64748B]">Rahul Sharma • B.Tech CSE</span>
                <span className="font-mono font-semibold text-[#0F172A]">
                  {hideCgpaDemo ? "CGPA: [REDACTED]" : "CGPA: 8.85 / 10"}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Live MiniTamperLab */}
          <div className="lg:col-span-7">
            <MiniTamperLab />
          </div>
        </div>
      </section>

      {/* SLIDE 6: BUILT FOR REAL-WORLD TRUST */}
      <section className={slideContainerClass(5)}>
        <div className="max-w-5xl mx-auto w-full space-y-10">
          <div className="space-y-3">
            <span className="text-xs font-bold uppercase tracking-widest text-[#10B981]">
              06 // Institutional Governance
            </span>
            <h2 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#0F172A]">
              Built for Real-World Trust
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-7 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
              <div className="w-11 h-11 rounded-xl bg-[#EEF2FF] flex items-center justify-center">
                <UserCheck className="w-6 h-6 text-[#6366F1]" />
              </div>
              <h3 className="text-xl font-bold text-[#0F172A]">
                Two-Person Approval
              </h3>
              <p className="text-sm text-[#64748B] leading-relaxed">
                Exam Clerk prepares records; Registrar reviews and signs before
                any degree is anchored.
              </p>
            </div>

            <div className="p-7 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
              <div className="w-11 h-11 rounded-xl bg-amber-50 flex items-center justify-center">
                <Ban className="w-6 h-6 text-amber-600" />
              </div>
              <h3 className="text-xl font-bold text-[#0F172A]">
                Transparent Revocation
              </h3>
              <p className="text-sm text-[#64748B] leading-relaxed">
                Authorized signers can revoke compromised credentials on-chain
                with an official Senate Order reason.
              </p>
            </div>

            <div className="p-7 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
              <div className="w-11 h-11 rounded-xl bg-[#ECFDF5] flex items-center justify-center">
                <FileCheck2 className="w-6 h-6 text-[#10B981]" />
              </div>
              <h3 className="text-xl font-bold text-[#0F172A]">
                HR Clearance Reports
              </h3>
              <p className="text-sm text-[#64748B] leading-relaxed">
                Recruiters export a 1-page signed audit PDF with cryptographic
                proof for compliance files.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SLIDE 7: LIVE QR & TEAM */}
      <section className={slideContainerClass(6)}>
        <div className="max-w-5xl mx-auto w-full grid grid-cols-1 md:grid-cols-12 gap-10 items-center">
          <div className="md:col-span-7 space-y-6">
            <div className="space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#10B981]">
                07 // Try It Live
              </span>
              <h2 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#0F172A]">
                Scan &amp; Verify Now
              </h2>
              <p className="text-base text-[#64748B] max-w-md">
                Point your phone camera at the QR code to test FileOk live on
                your device.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                <Users className="w-4 h-4 text-[#6366F1]" />
                GDGC Blockchain Team
              </div>
              <div className="flex flex-wrap gap-3">
                {["Shruti", "Shaurya", "Misha"].map((member) => (
                  <span
                    key={member}
                    className="px-4 py-2 rounded-xl bg-white border border-[#E2E8F0] text-sm font-semibold text-[#0F172A]"
                  >
                    {member}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="md:col-span-5 flex flex-col items-center">
            <div className="p-6 rounded-3xl bg-white border border-[#E2E8F0] shadow-sm text-center space-y-3">
              {qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrDataUrl}
                  alt="Scan to open live FileOk deployment"
                  className="w-52 h-52 mx-auto rounded-xl"
                />
              ) : (
                <div className="w-52 h-52 mx-auto rounded-xl bg-[#F8FAFC] flex items-center justify-center text-xs text-[#94A3B8]">
                  Generating QR...
                </div>
              )}
              <div className="font-mono text-xs text-[#64748B] break-all max-w-[220px]">
                {liveOrigin}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BOTTOM FLOATING MINIMAL CONTROL BAR (hidden on print) */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 print:hidden">
        <div className="relative overflow-hidden flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/95 backdrop-blur-md border border-[#E2E8F0] shadow-lg">
          {/* Slide Counter */}
          <span className="font-mono text-xs font-semibold text-[#0F172A] px-2">
            {String(currentSlide + 1).padStart(2, "0")} /{" "}
            {String(TOTAL_SLIDES).padStart(2, "0")}
          </span>

          <div className="w-px h-4 bg-[#E2E8F0]" />

          {/* Prev / Next */}
          <button
            type="button"
            onClick={prevSlide}
            aria-label="Previous slide"
            className="p-1.5 rounded-full text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={nextSlide}
            aria-label="Next slide"
            className="p-1.5 rounded-full text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <div className="w-px h-4 bg-[#E2E8F0]" />

          {/* Auto-Play Video Mode */}
          <button
            type="button"
            onClick={handleToggleAutoPlay}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              isAutoPlay
                ? "bg-[#10B981] text-white"
                : "bg-[#F8FAFC] text-[#0F172A] hover:bg-[#F1F5F9] border border-[#E2E8F0]"
            }`}
          >
            {isAutoPlay ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Auto-Play</span>
              </>
            )}
          </button>

          {/* Export PDF */}
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>

          {/* Fullscreen */}
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label="Toggle fullscreen"
            title="Fullscreen (F)"
            className="p-1.5 rounded-full text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>

          {/* Sleek bottom progress bar for Auto-Play */}
          {isAutoPlay && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#E2E8F0]">
              <div
                className="h-full bg-[#10B981] transition-all duration-75"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
