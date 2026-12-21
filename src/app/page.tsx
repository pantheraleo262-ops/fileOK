"use client";

import React, { useState, useSyncExternalStore, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { MobileBottomNav, MobileNavTab } from "@/components/MobileBottomNav";
import { VerifyPortal } from "@/components/VerifyPortal";
import { StudentHub } from "@/components/StudentHub";
import { UniversityPortal } from "@/components/UniversityPortal";
import { MiniTamperLab } from "@/components/MiniTamperLab";
import {
  ArrowRelay,
  LetterRoll,
  LiftTiltCard,
  PlusCrossIcon,
} from "@/components/MicroInteractions";
import { ExecutionMode } from "@/types";
import { connectBrowserWallet } from "@/lib/web3";
import {
  FileSearch,
  GraduationCap,
  Building2,
  ArrowRight,
  Zap,
  ShieldCheck,
  HelpCircle,
  X,
  Lock,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";

type ActionType = "verify" | "student" | "institution" | "tamper" | "info";

const ONBOARDING_STORAGE_KEY = "fileok_onboarding_dismissed_v1";

function subscribeOnboarding(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener("fileok-onboarding-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("fileok-onboarding-change", callback);
  };
}

function getOnboardingSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(ONBOARDING_STORAGE_KEY) !== "true";
  } catch {
    return false;
  }
}

function getServerOnboardingSnapshot(): boolean {
  return false;
}

const ONBOARDING_STEPS: Array<{
  step: 1 | 2 | 3;
  title: string;
  body: string;
}> = [
  {
    step: 1,
    title: "Pick what you need",
    body: "Choose Check a File (zero login), Add & Manage My Files, or Institution Portal.",
  },
  {
    step: 2,
    title: "Drop a file or scan a QR",
    body: "Your browser computes a SHA-256 fingerprint privately — no file is uploaded to verify.",
  },
  {
    step: 3,
    title: "Verify authenticity or test tampering",
    body: "Inspect valid, revoked, or altered results — or try editing a grade in the Tamper Lab below.",
  },
];

function HomeContent() {
  const searchParams = useSearchParams();
  const initialAction = (searchParams.get("action") as ActionType) || "verify";
  const initialId = searchParams.get("id") || undefined;
  const initialHash = searchParams.get("hash") || undefined;
  const initialProof = searchParams.get("proof") || undefined;
  const initialRedacted = searchParams.get("redacted") || undefined;

  const [currentAction, setCurrentAction] = useState<ActionType>(initialAction);
  const [mode, setMode] = useState<ExecutionMode>("DEMO");
  const [walletConnected, setWalletConnected] = useState(false);
  const [walletAddress, setWalletAddress] = useState<string | undefined>();
  const [walletNotice, setWalletNotice] = useState<string | null>(null);

  // First-run onboarding persisted in localStorage
  const firstVisitGuide = useSyncExternalStore(
    subscribeOnboarding,
    getOnboardingSnapshot,
    getServerOnboardingSnapshot
  );
  const [manualGuideOpen, setManualGuideOpen] = useState<boolean | null>(() =>
    searchParams.get("guide") === "1" ? true : null
  );
  const [guideStep, setGuideStep] = useState<1 | 2 | 3>(1);

  const showGuide = manualGuideOpen !== null ? manualGuideOpen : firstVisitGuide;

  // Inline flip state for Card 3 ("Institution Portal")
  const [isInstitutionFlipped, setIsInstitutionFlipped] = useState(false);
  const [accessCode, setAccessCode] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  const [accessCodeError, setAccessCodeError] = useState<string | null>(null);
  const [dbUnconfiguredForPortal, setDbUnconfiguredForPortal] = useState(false);
  const [isCheckingCode, setIsCheckingCode] = useState(false);
  const [authorizedInstitution, setAuthorizedInstitution] = useState<{
    code: number;
    accessCode: string;
    name: string;
    session?: {
      memberId: string;
      institutionId: string;
      institutionName: string;
      universityCode: number;
      email: string;
      displayName: string;
      role: "CLERK" | "REGISTRAR" | "ADMIN";
    };
  } | null>(null);

  // Restore server-verified HttpOnly session if staff already signed in via /login
  useEffect(() => {
    let active = true;
    fetch("/api/institution/auth", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = await res.json();
        return data?.authenticated ? data.session : null;
      })
      .then((session) => {
        if (!active || !session) return;
        setAuthorizedInstitution({
          code: session.universityCode,
          accessCode: "session-cookie",
          name: session.institutionName,
          session,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const dismissOnboarding = () => {
    try {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, "true");
      window.dispatchEvent(new Event("fileok-onboarding-change"));
    } catch {
      // Ignore storage failures
    }
    setManualGuideOpen(false);
  };

  const handleToggleGuide = () => {
    if (showGuide) {
      dismissOnboarding();
    } else {
      setGuideStep(1);
      setManualGuideOpen(true);
    }
  };

  const handleConnectWallet = async () => {
    setWalletNotice(null);
    try {
      const { address } = await connectBrowserWallet();
      setWalletConnected(true);
      setWalletAddress(address);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Could not connect wallet. Use Demo Mode for zero-setup testing.";
      setWalletNotice(msg);
    }
  };

  const handleInstitutionCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = accessCode.trim();
    const email = staffEmail.trim();
    if (!trimmed || !email || !staffPassword) {
      setAccessCodeError(
        "Enter institution code, staff email, and staff password."
      );
      return;
    }

    setIsCheckingCode(true);
    setAccessCodeError(null);
    setDbUnconfiguredForPortal(false);
    try {
      const res = await fetch("/api/institution/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: trimmed,
          email,
          password: staffPassword,
        }),
      });
      const data = await res.json();
      if (res.status === 503 && data.code === "DB_UNCONFIGURED") {
        setDbUnconfiguredForPortal(true);
        setAccessCodeError(
          data.message ||
            "Persistent database is not configured on this server."
        );
        return;
      }
      if (!res.ok || !data.authorized) {
        setAccessCodeError(
          data.message ||
            "That code doesn't match any institution — double-check with your admin"
        );
        return;
      }

      setAuthorizedInstitution({
        code: data.institution?.universityCode || 1042,
        accessCode: trimmed,
        name: data.institution?.name || "Authorized Institution",
        session: data.session,
      });
      setCurrentAction("institution");
    } catch {
      setAccessCodeError(
        "Unable to reach the authentication server right now. Check your connection and retry."
      );
    } finally {
      setIsCheckingCode(false);
    }
  };

  const activeGuideContent = ONBOARDING_STEPS[guideStep - 1];

  return (
    <div className="min-h-[100dvh] pb-24 md:pb-0 bg-[#F8FAFC] flex flex-col">
      <Navbar
        currentAction={currentAction}
        onSelectAction={(action) => {
          setCurrentAction(action);
          if (action === "institution" && !authorizedInstitution) {
            setIsInstitutionFlipped(true);
          }
        }}
        mode={mode}
        onToggleMode={setMode}
        walletConnected={walletConnected}
        walletAddress={walletAddress}
        onConnectWallet={handleConnectWallet}
        showGuide={showGuide}
        onToggleGuide={handleToggleGuide}
      />

      {/* Dismissible First-Run Onboarding Tooltip Tour */}
      {showGuide && (
        <div className="bg-amber-50/90 border-b border-amber-200 animate-tab-fade">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5 text-sm text-amber-950">
              <HelpCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <span className="font-semibold">Here&apos;s how FileOk works</span>{" "}
                <span className="text-xs text-amber-800 font-medium">
                  ({guideStep}/3 — {activeGuideContent.title}):
                </span>{" "}
                <span className="text-xs sm:text-sm text-amber-900">
                  {activeGuideContent.body}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={dismissOnboarding}
                className="min-h-[36px] px-3 py-1 rounded-full text-xs font-medium text-amber-800 hover:bg-amber-100 transition-colors cursor-pointer"
              >
                Skip
              </button>
              {guideStep < 3 ? (
                <button
                  type="button"
                  onClick={() => setGuideStep((s) => (s === 1 ? 2 : 3))}
                  className="min-h-[36px] px-3.5 py-1 rounded-full bg-amber-600 hover:bg-amber-700 active:scale-95 text-white text-xs font-semibold transition-all cursor-pointer"
                >
                  Next ({guideStep + 1}/3)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={dismissOnboarding}
                  className="min-h-[36px] px-3.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-semibold transition-all cursor-pointer"
                >
                  Got it
                </button>
              )}
              <button
                type="button"
                onClick={dismissOnboarding}
                aria-label="Dismiss onboarding tour"
                className="p-1.5 rounded-full text-amber-700 hover:bg-amber-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Friendly Inline Wallet / RPC Notice */}
      {walletNotice && (
        <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-4">
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{walletNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setWalletNotice(null)}
              aria-label="Close notice"
              className="p-1 rounded-full hover:bg-amber-100 text-amber-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Above-the-Fold Guided 3-Path Entry */}
      <section className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-8 pb-6 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2.5">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#0F172A] leading-tight">
            Prove any certificate is real —{" "}
            <span className="text-emerald-600 letter-roll-trigger cursor-default">
              <LetterRoll text="in seconds" />
            </span>
          </h1>
          <p className="text-sm sm:text-base text-[#64748B]">
            Inspired by established academic credential standards. Zero login required to verify.
          </p>
        </div>

        {/* 3 Large Role Cards */}
        <div
          className={`grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 rounded-2xl transition-all ${
            showGuide && guideStep === 1
              ? "ring-2 ring-amber-400 ring-offset-4 bg-amber-50/20 p-2"
              : ""
          }`}
        >
          {/* Card 1: Check a File */}
          <LiftTiltCard className="h-full">
            <button
              type="button"
              onClick={() => {
                setCurrentAction("verify");
                setIsInstitutionFlipped(false);
              }}
              className={`group btn-trace-outline w-full h-full text-left p-6 rounded-2xl border transition-all duration-200 cursor-pointer active:scale-[0.99] min-h-[140px] flex flex-col justify-between ${
                currentAction === "verify"
                  ? "bg-white border-emerald-500 ring-2 ring-emerald-500/15 shadow-md"
                  : "bg-white border-[#E2E8F0] hover:border-emerald-300 hover:shadow-sm"
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center">
                  <FileSearch className="w-5 h-5 text-emerald-600" />
                </div>
                {currentAction === "verify" ? (
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 animate-badge-pop">
                    Active
                  </span>
                ) : (
                  <ArrowRelay className="w-4 h-4 text-emerald-600" />
                )}
              </div>
              <div className="mt-4 space-y-1">
                <h2 className="text-lg font-bold text-[#0F172A]">Check a File</h2>
                <p className="text-sm text-[#64748B]">
                  Drop a file or scan QR — zero login for recruiters.
                </p>
              </div>
            </button>
          </LiftTiltCard>

          {/* Card 2: Add & Manage My Files */}
          <LiftTiltCard className="h-full">
            <button
              type="button"
              onClick={() => {
                setCurrentAction("student");
                setIsInstitutionFlipped(false);
              }}
              className={`group btn-trace-outline w-full h-full text-left p-6 rounded-2xl border transition-all duration-200 cursor-pointer active:scale-[0.99] min-h-[140px] flex flex-col justify-between ${
                currentAction === "student"
                  ? "bg-white border-blue-600 ring-2 ring-blue-600/15 shadow-md"
                  : "bg-white border-[#E2E8F0] hover:border-blue-300 hover:shadow-sm"
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center">
                  <GraduationCap className="w-5 h-5 text-blue-600" />
                </div>
                {currentAction === "student" ? (
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 animate-badge-pop">
                    Active
                  </span>
                ) : (
                  <ArrowRelay className="w-4 h-4 text-blue-600" />
                )}
              </div>
              <div className="mt-4 space-y-1">
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Add &amp; Manage My Files
                </h2>
                <p className="text-sm text-[#64748B]">
                  Download credentials and hide CGPA with one click.
                </p>
              </div>
            </button>
          </LiftTiltCard>

          {/* Card 3: Institution Portal (flips inline into Access Code input) */}
          <LiftTiltCard
            className={`p-6 rounded-2xl border transition-all duration-200 min-h-[140px] flex flex-col justify-between ${
              currentAction === "institution" || isInstitutionFlipped
                ? "bg-white border-indigo-500 ring-2 ring-indigo-500/15 shadow-md"
                : "bg-white border-[#E2E8F0] hover:border-indigo-300 hover:shadow-sm"
            }`}
          >
            {!isInstitutionFlipped && !authorizedInstitution ? (
              <button
                type="button"
                onClick={() => {
                  setIsInstitutionFlipped(true);
                  setAccessCodeError(null);
                }}
                className="group text-left w-full h-full flex flex-col justify-between cursor-pointer active:scale-[0.99]"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center">
                    <Building2 className="w-5 h-5 text-indigo-600" />
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569]">
                    <PlusCrossIcon active={false} className="w-3 h-3" />
                    <span>Access Code</span>
                  </span>
                </div>
                <div className="mt-4 space-y-1">
                  <h2 className="text-lg font-bold text-[#0F172A]">
                    Institution Portal
                  </h2>
                  <p className="text-sm text-[#64748B]">
                    Batch CSV upload, approvals, and revocation control.
                  </p>
                </div>
              </button>
            ) : authorizedInstitution && !isInstitutionFlipped ? (
              <div className="flex flex-col justify-between h-full space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Unlocked</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthorizedInstitution(null);
                      setIsInstitutionFlipped(true);
                      setAccessCode("");
                    }}
                    className="text-xs text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                  >
                    Switch Code
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setCurrentAction("institution")}
                  className="text-left cursor-pointer"
                >
                  <h2 className="text-lg font-bold text-[#0F172A]">
                    {authorizedInstitution.name}
                  </h2>
                  <p className="text-sm text-indigo-600 font-medium flex items-center gap-1 mt-0.5">
                    <span>Open Admin Dashboard</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </p>
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleInstitutionCodeSubmit}
                className="space-y-2.5 animate-tab-fade"
              >
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="inline-institution-code"
                    className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5"
                  >
                    <Lock className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Enter Institution Access Code</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsInstitutionFlipped(false);
                      setAccessCodeError(null);
                    }}
                    aria-label="Flip card back"
                    className="p-1 rounded-full text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-2">
                  <input
                    id="inline-institution-code"
                    type="text"
                    value={accessCode}
                    onChange={(e) => {
                      setAccessCode(e.target.value);
                      if (accessCodeError) setAccessCodeError(null);
                    }}
                    placeholder="Institution Code"
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:border-indigo-500 focus:bg-white text-base md:text-xs font-mono text-[#0F172A] outline-none"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="email"
                      value={staffEmail}
                      onChange={(e) => {
                        setStaffEmail(e.target.value);
                        if (accessCodeError) setAccessCodeError(null);
                      }}
                      placeholder="Staff Email"
                      className="w-1/2 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:border-indigo-500 focus:bg-white text-base md:text-xs text-[#0F172A] outline-none"
                    />
                    <input
                      type="password"
                      value={staffPassword}
                      onChange={(e) => {
                        setStaffPassword(e.target.value);
                        if (accessCodeError) setAccessCodeError(null);
                      }}
                      placeholder="Password"
                      className="w-1/2 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:border-indigo-500 focus:bg-white text-base md:text-xs text-[#0F172A] outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isCheckingCode}
                    className="w-full min-h-[40px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-xs font-semibold transition-all disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1"
                  >
                    {isCheckingCode ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <span>Sign In &amp; Unlock</span>
                    )}
                  </button>
                </div>

                {accessCodeError && (
                  <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-2.5 py-2 space-y-1.5">
                    <p className="flex items-start gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{accessCodeError}</span>
                    </p>
                    {dbUnconfiguredForPortal && (
                      <p className="text-[11px] text-red-600">
                        Administrative controls remain locked until server
                        database credentials are configured. Evaluators can test{" "}
                        <Link href="/solutions" className="underline font-semibold">
                          Enterprise Solutions &amp; Public Verifier
                        </Link>
                        .
                      </p>
                    )}
                  </div>
                )}
                <div className="pt-1 flex items-center justify-between text-[11px] text-[#64748B]">
                  <span>Need the full sign-in portal?</span>
                  <Link
                    href="/login"
                    className="font-semibold text-indigo-600 hover:underline"
                  >
                    Open /login →
                  </Link>
                </div>
              </form>
            )}
          </LiftTiltCard>
        </div>
      </section>

      {/* Active Workspace */}
      <section className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-10">
        <div
          className={`rounded-2xl border shadow-xs bg-white overflow-hidden transition-all ${
            showGuide && guideStep === 2
              ? "border-amber-400 ring-2 ring-amber-400 ring-offset-2"
              : "border-[#E2E8F0]"
          }`}
        >
          <div key={currentAction} className="p-2 sm:p-4 animate-tab-fade">
            {currentAction === "verify" && (
              <VerifyPortal
                initialCertId={initialId}
                initialHash={initialHash}
                initialProof={initialProof}
                initialRedacted={initialRedacted}
                mode={mode}
                onNavigateToTamperLab={() => setCurrentAction("tamper")}
              />
            )}

            {currentAction === "student" && <StudentHub />}

            {currentAction === "institution" && (
              <UniversityPortal
                key={authorizedInstitution?.accessCode || "gate"}
                mode={mode}
                walletConnected={walletConnected}
                walletAddress={walletAddress}
                authorizedInstitution={authorizedInstitution}
              />
            )}

            {currentAction === "tamper" && (
              <div className="p-4 sm:p-6">
                <MiniTamperLab />
              </div>
            )}

            {currentAction === "info" && (
              <div className="p-4 sm:p-6 space-y-4">
                <div className="space-y-1">
                  <h2 className="text-xl font-bold text-[#0F172A]">
                    Guide &amp; Architecture
                  </h2>
                  <p className="text-sm text-[#64748B]">
                    Learn how FileOk verifies credentials or open the quick tour.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3">
                  <button
                    type="button"
                    onClick={handleToggleGuide}
                    className="w-full min-h-[44px] flex items-center justify-between p-4 rounded-xl bg-amber-50 border border-amber-200 text-left active:scale-95 transition-transform"
                  >
                    <div>
                      <div className="font-semibold text-sm text-amber-900">
                        {showGuide ? "Hide Quick Tour" : "Start Quick Tour"}
                      </div>
                      <div className="text-xs text-amber-700">
                        3-step guided walkthrough
                      </div>
                    </div>
                    <HelpCircle className="w-5 h-5 text-amber-600 shrink-0" />
                  </button>
                  <Link
                    href="/how-it-works"
                    className="w-full min-h-[44px] flex items-center justify-between p-4 rounded-xl bg-indigo-50 border border-indigo-200 active:scale-95 transition-transform"
                  >
                    <div>
                      <div className="font-semibold text-sm text-indigo-900">
                        How It Works
                      </div>
                      <div className="text-xs text-indigo-700">
                        Interactive 4-stage pipeline explorer
                      </div>
                    </div>
                    <ArrowRight className="w-5 h-5 text-indigo-600 shrink-0" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Secondary Bento Highlights: Interactive Tamper Lab & /how-it-works */}
      <section className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-16">
        <div
          className={`grid grid-cols-1 md:grid-cols-2 gap-6 rounded-2xl transition-all ${
            showGuide && guideStep === 3
              ? "ring-2 ring-amber-400 ring-offset-4 bg-amber-50/20 p-2"
              : ""
          }`}
        >
          <MiniTamperLab />

          <Link
            href="/how-it-works"
            className="block rounded-2xl border border-[#E2E8F0] bg-gradient-to-br from-indigo-50/70 via-white to-emerald-50/70 p-6 hover-lift group"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-indigo-100 flex items-center justify-center">
                <Zap className="w-5 h-5 text-indigo-600" />
              </div>
              <div>
                <h3 className="font-semibold text-[#0F172A]">How It Works</h3>
                <p className="text-sm text-[#64748B]">
                  4-stage Web2 + Web3 architecture explorer
                </p>
              </div>
            </div>
            <p className="text-sm text-[#64748B] leading-relaxed">
              Test live SHA-256 fingerprinting, watch Merkle tree batch
              compression, and compare Web2 speed vs. Web3 immutability.
            </p>
            <span className="mt-4 inline-flex text-sm font-medium text-indigo-600 group-hover:text-indigo-700 items-center gap-1.5 btn-brackets">
              <span className="bracket-l">[</span>
              <span className="pen-underline">Explore Pipeline &amp; Interactions</span>
              <ArrowRelay className="w-4 h-4" />
              <span className="bracket-r">]</span>
            </span>
          </Link>
        </div>

        {/* Commercial B2B Screening & Media Readiness Band */}
        <div className="mt-6 rounded-2xl border border-[#E2E8F0] bg-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-xs">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <ShieldCheck className="w-4 h-4" />
              <span>For Background Screening Teams, Universities &amp; Employers</span>
            </div>
            <h3 className="text-lg font-bold text-[#0F172A]">
              Integrate Instant Credential Verification Into Your Hiring Workflow
            </h3>
            <p className="text-xs sm:text-sm text-[#64748B]">
              Zero-login SHA-256 validation, Merkle inclusion proofs, and role-locked Two-Person Governance. Public demos never expose institutional admin controls.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/solutions"
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold transition-colors"
            >
              <span>Enterprise Solutions &amp; Pilot</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/login"
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white text-[#0F172A] text-xs font-semibold transition-colors"
            >
              <Lock className="w-3.5 h-3.5 text-indigo-600" />
              <span>Authenticated Staff Login</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-[#E2E8F0] bg-white py-8 mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span className="font-semibold text-[#0F172A]">FileOk</span>
            <span>• Inspired by established academic credential standards</span>
          </div>
          <div className="font-mono text-[11px]">
            Arbitrum Sepolia • CertificateRegistry.sol
          </div>
        </div>
      </footer>

      <MobileBottomNav
        activeTab={
          currentAction === "institution" ||
          currentAction === "student" ||
          currentAction === "info"
            ? currentAction
            : "verify"
        }
        onSelectTab={(tab: MobileNavTab) => {
          setCurrentAction(tab);
          if (tab === "institution" && !authorizedInstitution) {
            setIsInstitutionFlipped(true);
          }
        }}
      />
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] bg-[#F8FAFC] flex items-center justify-center text-[#64748B] text-sm">
          Loading FileOk...
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
