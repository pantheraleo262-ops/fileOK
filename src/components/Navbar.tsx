"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck, Wallet, CheckCircle2, HelpCircle } from "lucide-react";
import { ExecutionMode } from "@/types";

interface NavbarProps {
  currentAction: "verify" | "student" | "institution" | "tamper" | "info";
  onSelectAction: (action: "verify" | "student" | "institution" | "tamper") => void;
  mode: ExecutionMode;
  onToggleMode: (mode: ExecutionMode) => void;
  walletConnected: boolean;
  walletAddress?: string;
  onConnectWallet: () => void;
  showGuide?: boolean;
  onToggleGuide?: () => void;
}

const navItems: { key: "verify" | "student" | "institution"; label: string }[] = [
  { key: "verify", label: "Verify" },
  { key: "student", label: "Student Hub" },
  { key: "institution", label: "Institution Portal" },
];

export const Navbar: React.FC<NavbarProps> = ({
  currentAction,
  onSelectAction,
  mode,
  onToggleMode,
  walletConnected,
  walletAddress,
  onConnectWallet,
  showGuide = false,
  onToggleGuide,
}) => {
  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 md:h-16 gap-3 md:gap-4">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
            <div className="flex items-center justify-center w-8 h-8 md:w-9 md:h-9 rounded-xl bg-emerald-100 group-hover:bg-emerald-200 transition-colors">
              <ShieldCheck className="w-4 h-4 md:w-5 md:h-5 text-emerald-600" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg md:text-xl font-bold tracking-tight text-[#0F172A]">FileOk</span>
              <span className="hidden sm:inline text-xs text-[#64748B]">{"// Verification"}</span>
            </div>
          </Link>

          {/* Center Nav (Desktop >= 768px only) */}
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectAction(item.key)}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-all duration-150 cursor-pointer ${
                  currentAction === item.key
                    ? "text-emerald-700 bg-emerald-50"
                    : "text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Mobile Compact Live Network Status Pill (< 768px only) */}
          <button
            type="button"
            onClick={() => onToggleMode(mode === "DEMO" ? "TESTNET" : "DEMO")}
            className={`md:hidden inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full text-xs font-medium border active:scale-95 transition-all ${
              mode === "TESTNET"
                ? "bg-blue-50 text-blue-700 border-blue-200"
                : "bg-emerald-50 text-emerald-700 border-emerald-200"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full animate-pulse ${
                mode === "TESTNET" ? "bg-amber-400" : "bg-emerald-500"
              }`}
            />
            <span>{mode === "TESTNET" ? "Arbitrum Sepolia" : "Live Demo"}</span>
          </button>

          {/* Right side (Desktop >= 768px only) */}
          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            {onToggleGuide ? (
              <button
                type="button"
                onClick={onToggleGuide}
                aria-pressed={showGuide}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-colors cursor-pointer border ${
                  showGuide
                    ? "bg-amber-100 text-amber-800 border-amber-300 shadow-sm"
                    : "bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A] hover:bg-[#E2E8F0] border-[#E2E8F0]"
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>First-Time Guide</span>
              </button>
            ) : (
              <Link
                href="/?guide=1"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A] hover:bg-[#E2E8F0] border border-[#E2E8F0] text-xs sm:text-sm font-medium transition-colors"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>First-Time Guide</span>
              </Link>
            )}

            <Link
              href="/how-it-works"
              className="inline-flex px-3 py-1.5 rounded-full bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-sm font-medium transition-colors"
            >
              How It Works
            </Link>

            {/* Mode toggle */}
            <div className="inline-flex items-center p-1 rounded-full bg-[#F1F5F9] border border-[#E2E8F0] text-xs">
              <button
                type="button"
                onClick={() => onToggleMode("DEMO")}
                className={`px-3 py-1 rounded-full font-medium transition-all cursor-pointer ${
                  mode === "DEMO"
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                Demo
              </button>
              <button
                type="button"
                onClick={() => onToggleMode("TESTNET")}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full font-medium transition-all cursor-pointer ${
                  mode === "TESTNET"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                Testnet
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
              </button>
            </div>

            {/* Wallet */}
            {mode === "TESTNET" ? (
              walletConnected ? (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 font-mono">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  {walletAddress ? `${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)}` : "Connected"}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onConnectWallet}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  Connect
                </button>
              )
            ) : (
              <div className="hidden lg:flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-medium border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Live Demo
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
