"use client";

import React, { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { MobileBottomNav, MobileNavTab } from "@/components/MobileBottomNav";
import { VerifyPortal } from "@/components/VerifyPortal";
import { StudentHub } from "@/components/StudentHub";
import { UniversityPortal } from "@/components/UniversityPortal";
import { MiniTamperLab } from "@/components/MiniTamperLab";
import { ExecutionMode } from "@/types";
import { connectBrowserWallet } from "@/lib/web3";
import Link from "next/link";
import {
  FileSearch,
  Upload,
  Building2,
  ArrowRight,
  Zap,
  ShieldCheck,
  CheckCircle2,
  HelpCircle,
  X,
} from "lucide-react";

type ActionType = "verify" | "student" | "institution" | "tamper" | "info";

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
  const [showGuide, setShowGuide] = useState(() => searchParams.get("guide") === "1");
  const [guideStep, setGuideStep] = useState<1 | 2 | 3>(1);

  const handleToggleGuide = () => {
    setShowGuide((prev) => {
      const next = !prev;
      if (next) setGuideStep(1);
      return next;
    });
  };

  const handleConnectWallet = async () => {
    try {
      const { address } = await connectBrowserWallet();
      setWalletConnected(true);
      setWalletAddress(address);
    } catch (err) {
      console.error(err);
      alert("Could not connect wallet. Use Demo Mode for zero-setup testing!");
    }
  };

  const actionCards = [
    {
      key: "verify" as const,
      icon: FileSearch,
      title: "Check a File",
      badge: "Zero Login Required",
      description: "Drop a certificate, paste an ID, or scan a QR code",
      color: "emerald",
    },
    {
      key: "student" as const,
      icon: Upload,
      title: "My Credentials",
      badge: "Student / Individual Hub",
      description: "View, download, and share your verified certificates",
      color: "blue",
    },
    {
      key: "institution" as const,
      icon: Building2,
      title: "Institution Portal",
      badge: "Access Code Required",
      description: "Issue credentials, manage approvals, bulk CSV upload",
      color: "indigo",
    },
  ];

  const colorMap: Record<string, { bg: string; bgActive: string; icon: string; border: string; badge: string }> = {
    emerald: { bg: "bg-emerald-50", bgActive: "bg-emerald-50/60", icon: "text-emerald-600", border: "border-l-emerald-500", badge: "text-emerald-600" },
    blue: { bg: "bg-blue-50", bgActive: "bg-blue-50/60", icon: "text-blue-600", border: "border-l-blue-500", badge: "text-blue-600" },
    indigo: { bg: "bg-indigo-50", bgActive: "bg-indigo-50/60", icon: "text-indigo-600", border: "border-l-indigo-500", badge: "text-indigo-600" },
  };

  return (
    <div className="min-h-[100dvh] pb-24 md:pb-0 bg-[#F8FAFC] flex flex-col">
      <Navbar
        currentAction={currentAction}
        onSelectAction={(action) => setCurrentAction(action)}
        mode={mode}
        onToggleMode={setMode}
        walletConnected={walletConnected}
        walletAddress={walletAddress}
        onConnectWallet={handleConnectWallet}
        showGuide={showGuide}
        onToggleGuide={handleToggleGuide}
      />

      {showGuide && (
        <div className="bg-amber-50 border-b border-amber-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-amber-900">
              <HelpCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span className="font-semibold">First-Time Guide:</span>
              <div className="flex items-center gap-1.5 text-xs">
                {([1, 2, 3] as const).map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setGuideStep(step)}
                    className={`px-2.5 py-1 rounded-full font-medium transition-colors cursor-pointer ${
                      guideStep === step
                        ? "bg-amber-600 text-white"
                        : "bg-white text-amber-800 border border-amber-200 hover:bg-amber-100"
                    }`}
                  >
                    Step {step}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {guideStep > 1 && (
                <button
                  type="button"
                  onClick={() => setGuideStep((s) => (s === 3 ? 2 : 1))}
                  className="px-2.5 py-1 text-xs font-medium rounded-lg border border-amber-300 text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  Back
                </button>
              )}
              {guideStep < 3 ? (
                <button
                  type="button"
                  onClick={() => setGuideStep((s) => (s === 1 ? 2 : 3))}
                  className="px-3 py-1 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700 cursor-pointer"
                >
                  Next: Step {guideStep + 1}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="px-3 py-1 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                >
                  Finish Guide
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close First-Time Guide"
                className="p-1 rounded-lg text-amber-700 hover:bg-amber-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hero + Interactive Workspace */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-4 md:py-8 lg:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-start">
          {/* Left Column (Desktop >= 768px selector; hidden on mobile since MobileBottomNav handles switching) */}
          <div className={`hidden md:block lg:col-span-5 space-y-6 rounded-2xl transition-all ${
            showGuide && guideStep === 1 ? "ring-2 ring-amber-400 ring-offset-4 p-3 bg-amber-50/30" : ""
          }`}>
            {showGuide && guideStep === 1 && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex items-start justify-between gap-2">
                <div>
                  <span className="font-bold text-amber-700">Step 1 — Pick a Role:</span> Choose{" "}
                  <strong>Check a File</strong> to verify credentials, <strong>My Credentials</strong> for student downloads, or{" "}
                  <strong>Institution Portal</strong> to issue records.
                </div>
              </div>
            )}
            <div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#0F172A] leading-tight">
                Verify Any Credential{" "}
                <span className="text-emerald-600">in Seconds</span>
              </h1>
              <p className="mt-3 text-lg text-[#64748B] leading-relaxed">
                Zero login. Zero blockchain jargon. Just drop a file or enter an ID.
              </p>
            </div>

            <div className="space-y-3">
              {actionCards.map((card) => {
                const c = colorMap[card.color];
                const isActive = currentAction === card.key;
                const Icon = card.icon;
                return (
                  <button
                    key={card.key}
                    onClick={() => setCurrentAction(card.key)}
                    className={`w-full text-left p-4 rounded-xl border transition-all duration-200 cursor-pointer ${
                      isActive
                        ? `border-l-4 ${c.border} border-[#E2E8F0] ${c.bgActive} shadow-sm`
                        : "border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] hover:shadow-sm"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isActive ? c.bg : c.bg + "/50"}`}>
                        <Icon className={`w-5 h-5 ${c.icon}`} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-[#0F172A]">{card.title}</div>
                        <div className={`text-xs font-medium ${c.badge}`}>{card.badge}</div>
                        <p className="text-sm text-[#64748B] mt-1">{card.description}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column — Active Workspace */}
          <div className="lg:col-span-7 space-y-3">
            {showGuide && guideStep === 2 && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                <span className="font-bold text-amber-700">Step 2 — Run Verification or Issue:</span> Drop a PDF/JSON certificate, paste a Certificate ID, or load a sample in Demo Mode — no wallet required.
              </div>
            )}
            <div className={`rounded-2xl border shadow-sm bg-white overflow-hidden transition-all ${
              showGuide && guideStep === 2 ? "border-amber-400 ring-2 ring-amber-400 ring-offset-2" : "border-[#E2E8F0]"
            }`}>
              <div key={currentAction} className="p-2 sm:p-3 animate-tab-fade">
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
                    mode={mode}
                    walletConnected={walletConnected}
                    walletAddress={walletAddress}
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
                      <h2 className="text-xl font-bold text-[#0F172A]">Guide &amp; Architecture</h2>
                      <p className="text-sm text-[#64748B]">
                        Learn how FileOk verifies degrees in seconds or start the interactive tour.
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
                            {showGuide ? "Hide First-Time Guide" : "Start First-Time Guide"}
                          </div>
                          <div className="text-xs text-amber-700">Step-by-step walkthrough tooltips</div>
                        </div>
                        <HelpCircle className="w-5 h-5 text-amber-600 shrink-0" />
                      </button>
                      <Link
                        href="/how-it-works"
                        className="w-full min-h-[44px] flex items-center justify-between p-4 rounded-xl bg-indigo-50 border border-indigo-200 active:scale-95 transition-transform"
                      >
                        <div>
                          <div className="font-semibold text-sm text-indigo-900">How It Works</div>
                          <div className="text-xs text-indigo-700">4-stage Web2 + Web3 pipeline explorer</div>
                        </div>
                        <ArrowRight className="w-5 h-5 text-indigo-600 shrink-0" />
                      </Link>
                      <Link
                        href="/pitch"
                        className="w-full min-h-[44px] flex items-center justify-between p-4 rounded-xl bg-emerald-50 border border-emerald-200 active:scale-95 transition-transform"
                      >
                        <div>
                          <div className="font-semibold text-sm text-emerald-900">Presentation Mode (/pitch)</div>
                          <div className="text-xs text-emerald-700">7-slide deck &amp; PDF export</div>
                        </div>
                        <ArrowRight className="w-5 h-5 text-emerald-600 shrink-0" />
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bento Accent Row */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        {showGuide && guideStep === 3 && (
          <div className="mb-6 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
            <span className="font-bold text-amber-700">Step 3 — Explore Tamper Detection:</span> Edit the CGPA in the Interactive Tamper Lab below to see SHA-256 avalanche effects, or open How It Works.
          </div>
        )}
        <div className="text-center mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">Explore & Understand</h2>
          <p className="mt-2 text-[#64748B]">See how credential verification works under the hood</p>
        </div>
        <div className={`grid grid-cols-1 md:grid-cols-2 gap-6 rounded-2xl transition-all ${
          showGuide && guideStep === 3 ? "ring-2 ring-amber-400 ring-offset-4 p-2 bg-amber-50/30" : ""
        }`}>
          <MiniTamperLab />
          <Link
            href="/how-it-works"
            className="block rounded-2xl border border-[#E2E8F0] bg-gradient-to-br from-indigo-50 via-white to-emerald-50 p-6 hover-lift group"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-indigo-100 flex items-center justify-center">
                <Zap className="w-5 h-5 text-indigo-600" />
              </div>
              <div>
                <h3 className="font-semibold text-[#0F172A]">How It Works</h3>
                <p className="text-sm text-[#64748B]">Explore the hybrid Web2 + Web3 architecture</p>
              </div>
            </div>
            <p className="text-sm text-[#64748B]">
              SHA-256 fingerprinting, Merkle trees, smart contracts — explained without the jargon.
            </p>
            <span className="mt-4 inline-flex text-sm font-medium text-indigo-600 group-hover:text-indigo-700 items-center gap-1">
              Explore Architecture <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E2E8F0] bg-white py-10 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-emerald-100 flex items-center justify-center">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              </div>
              <span className="text-sm font-bold text-[#0F172A]">FileOk</span>
              <span className="text-xs text-[#64748B]">{"// Credential Verification Platform"}</span>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#64748B]">
              <span className="font-mono">Contract: 0x35Fa...009e</span>
              <span>•</span>
              <span>Arbitrum Sepolia</span>
              <span>•</span>
              <div className="flex items-center gap-1 text-emerald-600">
                <CheckCircle2 className="w-3 h-3" />
                <span>Dual Mode Active</span>
              </div>
            </div>
          </div>
          <div className="mt-4 text-center text-xs text-[#94A3B8]">
            © {new Date().getFullYear()} FileOk Academic Trust Network. All rights reserved.
          </div>
        </div>
      </footer>

      <MobileBottomNav
        activeTab={
          currentAction === "institution" || currentAction === "student" || currentAction === "info"
            ? currentAction
            : "verify"
        }
        onSelectTab={(tab: MobileNavTab) => setCurrentAction(tab)}
      />
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-[#64748B] text-sm">
          Loading FileOk...
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
