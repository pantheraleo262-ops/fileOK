"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import {
  Zap, Fingerprint, GitBranch, Shield,
  ArrowLeft, ArrowRight, CheckCircle, Globe, Lock, Database,
} from "lucide-react";

const stages = [
  {
    title: "Web2 Speed",
    subtitle: "Next.js & Institution Gateway",
    icon: Zap,
    color: "blue",
    bg: "bg-blue-50",
    iconColor: "text-blue-600",
    borderColor: "border-blue-500",
    description: "Fast uploads, role routing, and institution access validation — no blockchain lag.",
  },
  {
    title: "SHA-256 Fingerprinting",
    subtitle: "Digital Identity",
    icon: Fingerprint,
    color: "emerald",
    bg: "bg-emerald-50",
    iconColor: "text-emerald-600",
    borderColor: "border-emerald-500",
    description: "Every credential gets a unique 256-bit mathematical fingerprint. Change one character and the entire hash transforms.",
  },
  {
    title: "Merkle Tree Compression",
    subtitle: "Batch Efficiency",
    icon: GitBranch,
    color: "indigo",
    bg: "bg-indigo-50",
    iconColor: "text-indigo-600",
    borderColor: "border-indigo-500",
    description: "Multiple hashes pair up into branches and compress into a single Merkle Root — saving gas and enabling bulk issuance.",
  },
  {
    title: "Smart Contract Immutability",
    subtitle: "On-Chain Anchoring",
    icon: Shield,
    color: "amber",
    bg: "bg-amber-50",
    iconColor: "text-amber-600",
    borderColor: "border-amber-500",
    description: "The Merkle Root is anchored to CertificateRegistry.sol on Arbitrum Sepolia. Once written, it can never be altered.",
  },
];

export default function HowItWorksPage() {
  const [activeStage, setActiveStage] = useState(0);
  const [hashInput, setHashInput] = useState("Rahul Sharma — B.Tech CSE — CGPA 8.85");
  const [liveHash, setLiveHash] = useState("");

  const computeHash = useCallback(async (text: string) => {
    if (typeof window === "undefined" || !window.crypto?.subtle) return "";
    const encoder = new TextEncoder();
    const data = encoder.encode(text);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return "0x" + hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }, []);

  useEffect(() => {
    computeHash(hashInput).then(setLiveHash);
  }, [hashInput, computeHash]);

  const active = stages[activeStage];

  return (
    <div className="min-h-[100dvh] pb-24 md:pb-0 bg-[#F8FAFC]">
      {/* Top bar */}
      <div className="bg-white border-b border-[#E2E8F0]">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-sm text-[#64748B] hover:text-[#0F172A] transition-colors">
            <ArrowLeft className="w-4 h-4" />
            Back to FileOk
          </Link>
          <span className="text-xs text-[#94A3B8] font-mono">Architecture Deep-Dive</span>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-12 space-y-16">
        {/* Hero */}
        <div className="text-center max-w-2xl mx-auto">
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#0F172A]">
            How FileOk Protects<br />Your Credentials
          </h1>
          <p className="mt-4 text-lg text-[#64748B]">
            A hybrid Web2 + Web3 architecture that keeps things fast, simple, and tamper-proof
          </p>
        </div>

        {/* 4-Stage Pipeline */}
        <div className="space-y-8">
          <h2 className="text-2xl font-bold text-[#0F172A] text-center">The 4-Stage Pipeline</h2>

          {/* Stage cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {stages.map((stage, i) => {
              const Icon = stage.icon;
              const isActive = activeStage === i;
              return (
                <button
                  key={i}
                  onClick={() => setActiveStage(i)}
                  className={`p-4 rounded-xl border-2 text-left transition-all duration-200 cursor-pointer ${
                    isActive
                      ? `${stage.borderColor} ${stage.bg} shadow-md`
                      : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1] hover:shadow-sm"
                  }`}
                >
                  <div className={`w-10 h-10 rounded-xl ${stage.bg} flex items-center justify-center mb-3`}>
                    <Icon className={`w-5 h-5 ${stage.iconColor}`} />
                  </div>
                  <div className="font-semibold text-sm text-[#0F172A]">{stage.title}</div>
                  <div className="text-xs text-[#64748B] mt-0.5">{stage.subtitle}</div>
                </button>
              );
            })}
          </div>

          {/* Detail panel */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 shadow-sm">
            <div className="flex items-center gap-3 mb-4">
              <div className={`w-12 h-12 rounded-xl ${active.bg} flex items-center justify-center`}>
                <active.icon className={`w-6 h-6 ${active.iconColor}`} />
              </div>
              <div>
                <h3 className="text-xl font-bold text-[#0F172A]">Stage {activeStage + 1}: {active.title}</h3>
                <p className="text-sm text-[#64748B]">{active.subtitle}</p>
              </div>
            </div>
            <p className="text-[#334155] leading-relaxed mb-6">{active.description}</p>

            {/* Stage-specific interactive content */}
            {activeStage === 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  { icon: Zap, label: "Instant file hashing", desc: "SHA-256 computed in-browser in <50ms" },
                  { icon: Globe, label: "Role-based access", desc: "Students, recruiters, and admins get tailored views" },
                  { icon: CheckCircle, label: "Zero-setup verification", desc: "No wallet, no login, no gas fees needed" },
                ].map((item, i) => (
                  <div key={i} className="p-4 rounded-xl bg-blue-50/50 border border-blue-100">
                    <item.icon className="w-5 h-5 text-blue-600 mb-2" />
                    <div className="text-sm font-semibold text-[#0F172A]">{item.label}</div>
                    <div className="text-xs text-[#64748B] mt-1">{item.desc}</div>
                  </div>
                ))}
              </div>
            )}

            {activeStage === 1 && (
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-[#0F172A] mb-2 block">Type anything and watch the hash update live:</label>
                  <input
                    type="text"
                    value={hashInput}
                    onChange={(e) => setHashInput(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 outline-none transition-all"
                  />
                </div>
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-xs text-emerald-700 font-medium mb-1">SHA-256 Digital Fingerprint:</div>
                  <div className="font-mono text-xs text-emerald-800 break-all leading-relaxed">
                    {liveHash || "Computing..."}
                  </div>
                </div>
                <p className="text-xs text-[#94A3B8]">Try changing a single letter — the entire 64-character hash transforms completely.</p>
              </div>
            )}

            {activeStage === 2 && (
              <div className="flex flex-col items-center gap-4 py-4">
                <div className="px-5 py-2.5 rounded-xl bg-indigo-100 border-2 border-indigo-400 text-sm font-mono font-bold text-indigo-800">
                  Merkle Root
                </div>
                <div className="flex items-center gap-2 text-[#94A3B8]">
                  <div className="w-px h-6 bg-indigo-300" />
                </div>
                <div className="flex gap-12 lg:gap-20">
                  <div className="flex flex-col items-center gap-2">
                    <div className="px-4 py-1.5 rounded-lg bg-indigo-50 border border-indigo-300 text-xs font-mono text-indigo-700">Hash(A+B)</div>
                    <div className="w-px h-4 bg-indigo-200" />
                    <div className="flex gap-4">
                      <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-xs font-mono text-emerald-700">Student 1</div>
                      <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-xs font-mono text-emerald-700">Student 2</div>
                    </div>
                  </div>
                  <div className="flex flex-col items-center gap-2">
                    <div className="px-4 py-1.5 rounded-lg bg-indigo-50 border border-indigo-300 text-xs font-mono text-indigo-700">Hash(C+D)</div>
                    <div className="w-px h-4 bg-indigo-200" />
                    <div className="flex gap-4">
                      <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-xs font-mono text-emerald-700">Student 3</div>
                      <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-xs font-mono text-emerald-700">Student 4</div>
                    </div>
                  </div>
                </div>
                <p className="text-sm text-[#64748B] text-center mt-4 max-w-md">
                  Instead of anchoring 4 separate hashes, only the single Merkle Root is written on-chain — reducing gas costs by 75%.
                </p>
              </div>
            )}

            {activeStage === 3 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-100">
                  <Lock className="w-5 h-5 text-amber-600 mb-2" />
                  <div className="text-sm font-semibold text-[#0F172A]">CertificateRegistry.sol</div>
                  <div className="font-mono text-xs text-[#64748B] mt-1">0x35Fa2DbBeA215E...009e</div>
                  <div className="text-xs text-[#64748B] mt-2">Deployed on Arbitrum Sepolia (Chain ID: 421614)</div>
                </div>
                <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-100">
                  <Database className="w-5 h-5 text-amber-600 mb-2" />
                  <div className="text-sm font-semibold text-[#0F172A]">Key Functions</div>
                  <ul className="text-xs text-[#64748B] mt-2 space-y-1 font-mono">
                    <li>• issueCertificate()</li>
                    <li>• verifyCertificate()</li>
                    <li>• revokeCertificate()</li>
                    <li>• issueBatch()</li>
                  </ul>
                </div>
              </div>
            )}

            {/* Stage navigation */}
            <div className="flex justify-between items-center mt-8 pt-4 border-t border-[#E2E8F0]">
              <button
                onClick={() => setActiveStage(Math.max(0, activeStage - 1))}
                disabled={activeStage === 0}
                className="flex items-center gap-1 text-sm text-[#64748B] hover:text-[#0F172A] disabled:opacity-30 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" /> Previous
              </button>
              <span className="text-xs text-[#94A3B8]">Stage {activeStage + 1} of 4</span>
              <button
                onClick={() => setActiveStage(Math.min(3, activeStage + 1))}
                disabled={activeStage === 3}
                className="flex items-center gap-1 text-sm text-[#64748B] hover:text-[#0F172A] disabled:opacity-30 transition-colors"
              >
                Next <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Web2 vs Web3 Comparison */}
        <div className="space-y-6">
          <h2 className="text-2xl font-bold text-[#0F172A] text-center">Web2 vs Web3 — Why Both?</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-blue-200 bg-blue-50/30 p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-[#0F172A]">Web2 Layer — Speed & Simplicity</h3>
              </div>
              <ul className="space-y-2 text-sm text-[#334155]">
                <li className="flex items-start gap-2"><CheckCircle className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />Instant file uploads and CSV parsing</li>
                <li className="flex items-start gap-2"><CheckCircle className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />PDF certificate generation with QR codes</li>
                <li className="flex items-start gap-2"><CheckCircle className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />Zero wallet or crypto knowledge needed</li>
                <li className="flex items-start gap-2"><CheckCircle className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />Role-based access for institutions</li>
              </ul>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/30 p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-[#0F172A]">Web3 Layer — Trust & Immutability</h3>
              </div>
              <ul className="space-y-2 text-sm text-[#334155]">
                <li className="flex items-start gap-2"><CheckCircle className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />SHA-256 cryptographic fingerprinting</li>
                <li className="flex items-start gap-2"><CheckCircle className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />Merkle tree batch anchoring</li>
                <li className="flex items-start gap-2"><CheckCircle className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />Smart contract on Arbitrum Sepolia</li>
                <li className="flex items-start gap-2"><CheckCircle className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />Public, verifiable, tamper-proof records</li>
              </ul>
            </div>
          </div>
        </div>

        {/* CTA */}
        <div className="text-center py-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-semibold shadow-sm transition-all"
          >
            Ready to Verify? <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      <MobileBottomNav activeTab="info" />
    </div>
  );
}
