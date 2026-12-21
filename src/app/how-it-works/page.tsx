"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Zap,
  Fingerprint,
  GitBranch,
  Shield,
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Globe,
  Lock,
  Database,
  Play,
} from "lucide-react";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import {
  ArrowRelay,
  BlurIconSwap,
  CursorRingSurface,
  DrawCheckIcon,
  ExpandableSearch,
  HoldToConfirmButton,
  LetterRoll,
  LiftTiltCard,
  LiquidHeartButton,
  MagneticButton,
  PlusCrossIcon,
  ProgressMorphButton,
  SlidingTabBar,
  SquashToggle,
  VelocityTiltBadge,
} from "@/components/MicroInteractions";
import { Copy } from "lucide-react";

const stages = [
  {
    title: "Web2 Upload",
    subtitle: "Fast UI, Search & Access Codes",
    icon: Zap,
    bg: "bg-blue-50",
    iconColor: "text-blue-600",
    borderColor: "border-blue-500",
    description:
      "Institutions and graduates interact with a responsive Next.js interface—instant CSV parsing, access-code gating, and zero wallet friction.",
  },
  {
    title: "SHA-256 Fingerprint",
    subtitle: "Client-Side Digital Identity",
    icon: Fingerprint,
    bg: "bg-emerald-50",
    iconColor: "text-emerald-600",
    borderColor: "border-emerald-500",
    description:
      "Every credential is canonicalized and hashed in-browser into a unique 256-bit fingerprint. Change one character and the entire digest flips.",
  },
  {
    title: "Merkle Tree Batching",
    subtitle: "Many Certificates -> One Root",
    icon: GitBranch,
    bg: "bg-indigo-50",
    iconColor: "text-indigo-600",
    borderColor: "border-indigo-500",
    description:
      "Batches of student credential hashes pair up through intermediate branches and compress into a single Merkle Root hash.",
  },
  {
    title: "Blockchain Lock",
    subtitle: "CertificateRegistry.sol + IPFS",
    icon: Shield,
    bg: "bg-amber-50",
    iconColor: "text-amber-600",
    borderColor: "border-amber-500",
    description:
      "The root hash is anchored on-chain via CertificateRegistry.sol while metadata artifacts are pinned to IPFS for permanent, tamper-evident lookup.",
  },
];

function RevealOnScroll({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      const t = setTimeout(() => setVisible(true), 0);
      return () => clearTimeout(t);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`transition-all duration-500 ease-out ${
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
      } ${className}`}
    >
      {children}
    </div>
  );
}

export default function HowItWorksPage() {
  const [activeStage, setActiveStage] = useState(0);
  const [activeArchNode, setActiveArchNode] = useState(0);
  const [demoSquash, setDemoSquash] = useState(false);
  const [demoTab, setDemoTab] = useState("verify");
  const [demoMorph, setDemoMorph] = useState<"idle" | "loading" | "sent">("idle");
  const [demoHoldDone, setDemoHoldDone] = useState(false);
  const [demoSwap, setDemoSwap] = useState(false);
  const [demoPlus, setDemoPlus] = useState(false);
  const [demoSearch, setDemoSearch] = useState("");
  const [hashInput, setHashInput] = useState(
    "Rahul Sharma — B.Tech CSE — CGPA 8.85"
  );
  const [liveHash, setLiveHash] = useState("");
  const [merkleStep, setMerkleStep] = useState<0 | 1 | 2 | 3>(3);

  const computeHash = useCallback(async (text: string) => {
    if (typeof window === "undefined" || !window.crypto?.subtle) return "";
    const encoder = new TextEncoder();
    const data = encoder.encode(text);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return (
      "0x" + hashArray.map((b) => b.toString(16).padStart(2, "0")).join("")
    );
  }, []);

  useEffect(() => {
    computeHash(hashInput).then(setLiveHash);
  }, [hashInput, computeHash]);

  const animateMerkleTree = () => {
    setMerkleStep(1);
    setTimeout(() => setMerkleStep(2), 450);
    setTimeout(() => setMerkleStep(3), 900);
  };

  const active = stages[activeStage];

  return (
    <div className="min-h-[100dvh] pb-24 md:pb-0 bg-[#F8FAFC]">
      {/* Minimal Top Bar */}
      <div className="bg-white border-b border-[#E2E8F0] sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm font-medium text-[#64748B] hover:text-[#0F172A] transition-colors min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to FileOk</span>
          </Link>
          <span className="text-xs text-[#64748B] font-mono">
            4-Stage Architecture
          </span>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-14">
        {/* Hero */}
        <RevealOnScroll className="text-center max-w-2xl mx-auto space-y-3">
          <span className="inline-block px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold">
            Hybrid Web2 + Web3 Pipeline
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#0F172A]">
            How FileOk Verifies Credentials
          </h1>
          <p className="text-base sm:text-lg text-[#64748B]">
            Click any stage below to see how documents stay fast in Web2 and
            tamper-proof on-chain.
          </p>
        </RevealOnScroll>

        {/* Clickable 4-Stage Pipeline */}
        <RevealOnScroll className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {stages.map((stage, i) => {
              const Icon = stage.icon;
              const isActive = activeStage === i;
              return (
                <button
                  key={stage.title}
                  type="button"
                  onClick={() => setActiveStage(i)}
                  className={`p-4 rounded-2xl border-2 text-left transition-all duration-200 cursor-pointer min-h-[44px] active:scale-[0.98] ${
                    isActive
                      ? `${stage.borderColor} ${stage.bg} shadow-sm`
                      : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1]"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <div
                      className={`w-9 h-9 rounded-xl ${stage.bg} flex items-center justify-center`}
                    >
                      <Icon className={`w-5 h-5 ${stage.iconColor}`} />
                    </div>
                    <span className="font-mono text-xs font-bold text-[#94A3B8]">
                      0{i + 1}
                    </span>
                  </div>
                  <div className="font-semibold text-sm text-[#0F172A]">
                    {stage.title}
                  </div>
                  <div className="text-xs text-[#64748B] mt-0.5">
                    {stage.subtitle}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Interactive Stage Detail Panel */}
          <div
            key={activeStage}
            className="rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs animate-tab-fade"
          >
            <div className="flex items-center gap-3 mb-4">
              <div
                className={`w-11 h-11 rounded-xl ${active.bg} flex items-center justify-center shrink-0`}
              >
                <active.icon className={`w-6 h-6 ${active.iconColor}`} />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-[#0F172A]">
                  Stage {activeStage + 1}: {active.title}
                </h2>
                <p className="text-xs sm:text-sm text-[#64748B]">
                  {active.subtitle}
                </p>
              </div>
            </div>

            <p className="text-sm sm:text-base text-[#334155] leading-relaxed mb-6">
              {active.description}
            </p>

            {/* Stage 1: Web2 Upload */}
            {activeStage === 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  {
                    icon: Zap,
                    label: "Instant Parsing",
                    desc: "Drop PDFs or CSV graduate batches directly in the browser.",
                  },
                  {
                    icon: Globe,
                    label: "Zero Wallet Friction",
                    desc: "Recruiters and students never install extensions to verify.",
                  },
                  {
                    icon: CheckCircle,
                    label: "Access Code Gating",
                    desc: "Institutions unlock batch issuance with a single code.",
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="p-4 rounded-xl bg-blue-50/50 border border-blue-100"
                  >
                    <item.icon className="w-5 h-5 text-blue-600 mb-2" />
                    <div className="text-sm font-semibold text-[#0F172A]">
                      {item.label}
                    </div>
                    <div className="text-xs text-[#64748B] mt-1">
                      {item.desc}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Stage 2: Live SHA-256 Fingerprint */}
            {activeStage === 1 && (
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="live-sha256-input"
                    className="text-sm font-medium text-[#0F172A] mb-2 block"
                  >
                    Type into the demo input to watch the SHA-256 fingerprint
                    update live:
                  </label>
                  <input
                    id="live-sha256-input"
                    type="text"
                    value={hashInput}
                    onChange={(e) => setHashInput(e.target.value)}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-base md:text-sm focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 outline-none transition-all"
                  />
                </div>
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-xs text-emerald-700 font-semibold mb-1">
                    SHA-256 Digital Fingerprint:
                  </div>
                  <div className="font-mono text-xs text-emerald-900 break-all leading-relaxed">
                    {liveHash || "Computing..."}
                  </div>
                </div>
              </div>
            )}

            {/* Stage 3: Animated Merkle Tree Batching */}
            {activeStage === 2 && (
              <div className="flex flex-col items-center gap-4 py-2">
                <button
                  type="button"
                  onClick={animateMerkleTree}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-full bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-xs font-semibold transition-all cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Animate Batch Compression</span>
                </button>

                {/* Root */}
                <div
                  className={`px-5 py-2.5 rounded-xl border-2 text-xs sm:text-sm font-mono font-bold transition-all duration-300 ${
                    merkleStep >= 3
                      ? "bg-indigo-600 border-indigo-700 text-white scale-105 shadow-md"
                      : "bg-indigo-50 border-indigo-200 text-indigo-400 opacity-60"
                  }`}
                >
                  Merkle Root: 0x8a4f...c91b
                </div>

                {/* Branches */}
                <div className="grid grid-cols-2 gap-4 sm:gap-14 w-full max-w-md">
                  <div
                    className={`text-center px-3 py-2 rounded-lg border text-xs font-mono transition-all duration-300 ${
                      merkleStep >= 2
                        ? "bg-indigo-100 border-indigo-400 text-indigo-800 shadow-xs"
                        : "bg-slate-50 border-slate-200 text-slate-400"
                    }`}
                  >
                    Branch Hash(1+2)
                  </div>
                  <div
                    className={`text-center px-3 py-2 rounded-lg border text-xs font-mono transition-all duration-300 ${
                      merkleStep >= 2
                        ? "bg-indigo-100 border-indigo-400 text-indigo-800 shadow-xs"
                        : "bg-slate-50 border-slate-200 text-slate-400"
                    }`}
                  >
                    Branch Hash(3+4)
                  </div>
                </div>

                {/* Leaf Certificates */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full max-w-xl">
                  {["Cert #1", "Cert #2", "Cert #3", "Cert #4"].map((leaf) => (
                    <div
                      key={leaf}
                      className={`text-center px-3 py-2 rounded-lg border text-xs font-mono transition-all duration-300 ${
                        merkleStep >= 1
                          ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                          : "bg-slate-50 border-slate-200 text-slate-500"
                      }`}
                    >
                      {leaf}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Stage 4: Blockchain Lock */}
            {activeStage === 3 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-200 space-y-1.5">
                  <Lock className="w-5 h-5 text-amber-600" />
                  <div className="text-sm font-semibold text-[#0F172A]">
                    CertificateRegistry.sol
                  </div>
                  <div className="font-mono text-xs text-[#64748B]">
                    0x35Fa2DbBeA215E9110B6e80b2A6dE58f5C01009e
                  </div>
                  <div className="text-xs text-[#64748B]">
                    Stores fingerprint + Merkle root on Arbitrum Sepolia with
                    replay &amp; role checks.
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-200 space-y-1.5">
                  <Database className="w-5 h-5 text-amber-600" />
                  <div className="text-sm font-semibold text-[#0F172A]">
                    IPFS Pinning + Public Revocation
                  </div>
                  <div className="text-xs text-[#64748B] leading-relaxed">
                    Metadata CIDs are referenced off-chain via Pinata while
                    authorized signers can revoke compromised credentials
                    transparently.
                  </div>
                </div>
              </div>
            )}

            {/* Stage Controls */}
            <div className="flex justify-between items-center mt-6 pt-4 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setActiveStage(Math.max(0, activeStage - 1))}
                disabled={activeStage === 0}
                className="min-h-[44px] px-3 flex items-center gap-1 text-sm text-[#64748B] hover:text-[#0F172A] disabled:opacity-30 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Previous
              </button>
              <span className="text-xs text-[#94A3B8] font-mono">
                {activeStage + 1} / 4
              </span>
              <button
                type="button"
                onClick={() => setActiveStage(Math.min(3, activeStage + 1))}
                disabled={activeStage === 3}
                className="min-h-[44px] px-3 flex items-center gap-1 text-sm text-[#64748B] hover:text-[#0F172A] disabled:opacity-30 cursor-pointer"
              >
                Next <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </RevealOnScroll>

        {/* System Architecture & Data-Flow Representation */}
        <RevealOnScroll className="space-y-5">
          <div className="text-center max-w-2xl mx-auto space-y-1.5">
            <h2 className="text-2xl font-bold text-[#0F172A]">
              End-to-End Architecture Representation
            </h2>
            <p className="text-xs sm:text-sm text-[#64748B]">
              Click any node in the hybrid pipeline to see where credentials,
              hashes, encrypted PDFs, and blockchain proofs live.
            </p>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-7 shadow-xs space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {[
                {
                  title: "Browser Client",
                  sub: "SHA-256 & AES-GCM",
                  role: "Computes deterministic SHA-256 digests and encrypts sensitive files client-side before upload—never exposing raw academic documents during verification.",
                  tone: "border-blue-300 bg-blue-50 text-blue-900",
                },
                {
                  title: "Next.js APIs",
                  sub: "Auth, Batch, Verify",
                  role: "Stateless route handlers enforce scrypt/HMAC sessions, rate limits, batch idempotency, and cryptographic verification without exposing private service keys.",
                  tone: "border-slate-300 bg-slate-50 text-slate-900",
                },
                {
                  title: "PostgreSQL",
                  sub: "Supabase + RLS",
                  role: "Persists institution members, two-person approval state, Merkle proofs, issued certificates, revocations, and immutable audit logs.",
                  tone: "border-emerald-300 bg-emerald-50 text-emerald-900",
                },
                {
                  title: "Pinata IPFS",
                  sub: "Encrypted Blobs",
                  role: "Stores AES-256-GCM encrypted credential artifacts (never plaintext PII) and returns content-addressed CIDs pinned into batch metadata.",
                  tone: "border-indigo-300 bg-indigo-50 text-indigo-900",
                },
                {
                  title: "Arbitrum RPC",
                  sub: "viem Verification",
                  role: "Connects Next.js APIs and Registrar wallets to EVM nodes to read Merkle roots, parse logs, and fail closed if the network is unreachable.",
                  tone: "border-amber-300 bg-amber-50 text-amber-900",
                },
                {
                  title: "Smart Contract",
                  sub: "CertificateRegistry",
                  role: "On-chain Solidity contract enforcing institution-scoped RBAC, two-person approval, replay guards, Merkle inclusion checks, and revocation.",
                  tone: "border-purple-300 bg-purple-50 text-purple-900",
                },
              ].map((node, i) => (
                <button
                  key={node.title}
                  type="button"
                  onClick={() => setActiveArchNode(i)}
                  className={`p-3 rounded-xl border text-left transition-all duration-150 card-interactive cursor-pointer ${
                    activeArchNode === i
                      ? `${node.tone} ring-2 ring-blue-500/30`
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
                  }`}
                >
                  <div className="text-[10px] font-mono opacity-70">
                    Layer 0{i + 1}
                  </div>
                  <div className="text-xs font-bold mt-0.5 truncate">
                    {node.title}
                  </div>
                  <div className="text-[10px] opacity-80 truncate">
                    {node.sub}
                  </div>
                </button>
              ))}
            </div>

            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs sm:text-sm text-[#334155] leading-relaxed animate-tab-fade">
              {[
                "Browser Client: Computes deterministic SHA-256 digests and encrypts sensitive files client-side before upload—never exposing raw academic documents during verification.",
                "Next.js APIs: Stateless route handlers enforce scrypt/HMAC sessions, rate limits, batch idempotency, and cryptographic verification without exposing private service keys.",
                "PostgreSQL / Supabase: Persists institution members, two-person approval state, Merkle proofs, issued certificates, revocations, and immutable audit logs.",
                "Pinata IPFS: Stores AES-256-GCM encrypted credential artifacts (never plaintext PII) and returns content-addressed CIDs pinned into batch metadata.",
                "Arbitrum Sepolia RPC (viem): Connects Next.js APIs and Registrar wallets to EVM nodes to verify receipts, parse logs, and fail closed if the network is unreachable.",
                "CertificateRegistry.sol: On-chain Solidity contract enforcing institution-scoped RBAC, two-person approval, replay guards, Merkle inclusion checks, and revocation.",
              ][activeArchNode]}
            </div>

            {/* Dual-Flow Visual Summary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="p-4 rounded-xl bg-blue-50/40 border border-blue-200 space-y-2">
                <div className="text-xs font-bold text-blue-900 uppercase tracking-wider">
                  Issuance Governance Flow
                </div>
                <p className="text-xs text-[#334155] leading-relaxed font-mono">
                  Clerk CSV/Form → SHA-256 + Merkle Tree → DB Pending Batch →
                  Distinct Registrar Approve → Blockchain Tx Receipt →
                  Confirmed Certificates
                </p>
              </div>
              <div className="p-4 rounded-xl bg-emerald-50/40 border border-emerald-200 space-y-2">
                <div className="text-xs font-bold text-emerald-900 uppercase tracking-wider">
                  Public Verification Flow
                </div>
                <p className="text-xs text-[#334155] leading-relaxed font-mono">
                  Drop PDF / Scan QR → Local SHA-256 → DB Lookup → Merkle Proof
                  Check → Blockchain Contract + Revocation Check → Clear Verdict
                </p>
              </div>
            </div>
          </div>
        </RevealOnScroll>

        {/* Web2 vs Web3 Split Card */}
        <RevealOnScroll className="space-y-5">
          <h2 className="text-2xl font-bold text-[#0F172A] text-center">
            Web2 vs. Web3
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-6 space-y-3">
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-[#0F172A]">
                  Web2 = Fast UI, Search &amp; Access Codes
                </h3>
              </div>
              <ul className="space-y-2 text-sm text-[#334155]">
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                  <span>Instant certificate ID lookup and CSV batch parsing</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                  <span>Institution access codes without crypto wallets</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                  <span>QR scanning and 1-click PDF clearance reports</span>
                </li>
              </ul>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-6 space-y-3">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-[#0F172A]">
                  Web3 = Tamper-Proof Hashes &amp; Transparent Revocation
                </h3>
              </div>
              <ul className="space-y-2 text-sm text-[#334155]">
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  <span>SHA-256 fingerprints catch 1-character alterations</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  <span>Immutable Merkle root anchoring via Solidity</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  <span>Public, auditable revocation records on-chain</span>
                </li>
              </ul>
            </div>
          </div>
        </RevealOnScroll>

        {/* Interactive Micro-Interactions & Transitions Showcase */}
        <RevealOnScroll className="space-y-5">
          <div className="text-center max-w-2xl mx-auto space-y-1.5">
            <h2 className="text-2xl font-bold text-[#0F172A]">
              High-Craft UI Micro-Interactions in Action
            </h2>
            <p className="text-xs sm:text-sm text-[#64748B]">
              Every control below is active across FileOk&apos;s verifier, student
              privacy hub, and registrar governance tools.
            </p>
          </div>

          <CursorRingSurface className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-7 shadow-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <LiftTiltCard className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
                <div className="text-xs font-bold text-[#0F172A]">
                  1. Magnetic, Brackets &amp; Arrow Relay
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <MagneticButton
                    type="button"
                    className="btn-brackets px-4 py-2 min-h-[44px] rounded-full bg-[#0F172A] text-white text-xs font-semibold cursor-pointer"
                  >
                    <span className="bracket-l">[</span>
                    <span className="letter-roll-trigger">
                      <LetterRoll text="Hover CTA" />
                    </span>
                    <ArrowRelay className="w-3.5 h-3.5" />
                    <span className="bracket-r">]</span>
                  </MagneticButton>
                  <button
                    type="button"
                    onClick={() => setDemoPlus((p) => !p)}
                    aria-label="Toggle plus to cross"
                    className="min-h-[44px] px-3 rounded-full bg-white border border-[#E2E8F0] text-xs font-semibold inline-flex items-center gap-1.5 btn-trace-outline cursor-pointer"
                  >
                    <PlusCrossIcon active={demoPlus} className="w-4 h-4 text-indigo-600" />
                    <span>{demoPlus ? "Open" : "Expand"}</span>
                  </button>
                </div>
              </LiftTiltCard>

              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
                <div className="text-xs font-bold text-[#0F172A]">
                  2. Toggle Squash, Blur Swap &amp; Liquid Heart
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <SquashToggle
                    checked={demoSquash}
                    onChange={() => setDemoSquash((v) => !v)}
                    label={demoSquash ? "Private" : "Public"}
                  />
                  <button
                    type="button"
                    onClick={() => setDemoSwap((v) => !v)}
                    className="min-h-[44px] px-3 rounded-full bg-white border border-[#E2E8F0] text-xs font-semibold inline-flex items-center gap-1.5 btn-square-fill cursor-pointer"
                  >
                    <BlurIconSwap
                      swapped={demoSwap}
                      iconA={<Copy className="w-3.5 h-3.5" />}
                      iconB={<DrawCheckIcon className="w-3.5 h-3.5 text-emerald-600" />}
                    />
                    <span>{demoSwap ? "Copied" : "Copy"}</span>
                  </button>
                  <LiquidHeartButton label="Endorse" activeLabel="Endorsed" />
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
                <div className="text-xs font-bold text-[#0F172A]">
                  3. Hold to Confirm &amp; Button to Sent
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <HoldToConfirmButton
                    onConfirm={() => {
                      setDemoHoldDone(true);
                      window.setTimeout(() => setDemoHoldDone(false), 1600);
                    }}
                    idleLabel={demoHoldDone ? "Confirmed!" : "Hold to Revoke"}
                    holdingLabel="Keep holding..."
                    className="bg-amber-600 hover:bg-amber-700 text-white"
                  />
                  <ProgressMorphButton
                    state={demoMorph}
                    onClick={() => {
                      setDemoMorph("loading");
                      window.setTimeout(() => setDemoMorph("sent"), 650);
                      window.setTimeout(() => setDemoMorph("idle"), 2000);
                    }}
                    idleLabel="Submit Batch"
                    loadingLabel="Anchoring..."
                    sentLabel="Sent"
                    className="bg-blue-600 hover:bg-blue-700 text-white"
                  />
                </div>
              </div>

              <div className="md:col-span-2 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
                <div className="text-xs font-bold text-[#0F172A]">
                  4. Elastic Tab Pill Glide &amp; Search Expand
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <SlidingTabBar
                    activeTab={demoTab}
                    onChange={setDemoTab}
                    tabs={[
                      { id: "verify", label: "Verify File" },
                      { id: "merkle", label: "Merkle Proof", badge: 4 },
                      { id: "audit", label: "Audit Log" },
                    ]}
                  />
                  <ExpandableSearch
                    value={demoSearch}
                    onChange={setDemoSearch}
                    placeholder="Type ID..."
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3 flex flex-col justify-between">
                <div className="text-xs font-bold text-[#0F172A]">
                  5. Velocity Drag Tilt &amp; Cursor Ring
                </div>
                <div className="flex items-center justify-center py-1">
                  <VelocityTiltBadge label="Drag Me Left / Right" />
                </div>
                <div className="text-[11px] text-[#64748B] pen-underline self-start cursor-default">
                  Move cursor over card for subtle ring
                </div>
              </div>
            </div>
          </CursorRingSurface>
        </RevealOnScroll>

        <div className="text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-semibold shadow-sm transition-all"
          >
            <span>Try FileOk Now</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      <MobileBottomNav activeTab="info" />
    </div>
  );
}
