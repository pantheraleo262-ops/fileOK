"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck, Wallet, HelpCircle } from "lucide-react";
import { ExecutionMode } from "@/types";
import { PlusCrossIcon } from "./MicroInteractions";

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

export const Navbar: React.FC<NavbarProps> = ({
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
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 md:h-16 gap-3">
          {/* Minimalist Brand Logo */}
          <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
            <div className="flex items-center justify-center w-8 h-8 md:w-9 md:h-9 rounded-xl bg-emerald-100 group-hover:bg-emerald-200 transition-colors">
              <ShieldCheck className="w-4 h-4 md:w-5 md:h-5 text-emerald-600" />
            </div>
            <span className="text-lg md:text-xl font-bold tracking-tight text-[#0F172A]">
              FileOk
            </span>
          </Link>

          {/* Mobile Compact Status Pill (< 768px only) */}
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
            <span>{mode === "TESTNET" ? "Arbitrum Sepolia" : "Instant Mode"}</span>
          </button>

          {/* Restrained Desktop Actions (>= 768px only) */}
          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            <Link
              href="/solutions"
              className="px-3.5 py-1.5 rounded-full text-sm font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors group"
            >
              <span className="pen-underline">Solutions</span>
            </Link>

            <Link
              href="/how-it-works"
              className="px-3.5 py-1.5 rounded-full text-sm font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors group"
            >
              <span className="pen-underline">How It Works</span>
            </Link>

            <Link
              href="/login"
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors"
            >
              Staff Login
            </Link>

            {onToggleGuide ? (
              <button
                type="button"
                onClick={onToggleGuide}
                aria-pressed={showGuide}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer border active:scale-95 ${
                  showGuide
                    ? "bg-amber-100 text-amber-800 border-amber-300"
                    : "bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] border-[#E2E8F0]"
                }`}
              >
                <PlusCrossIcon active={showGuide} className="w-3.5 h-3.5" />
                <span>Quick Tour</span>
              </button>
            ) : (
              <Link
                href="/?guide=1"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] border border-[#E2E8F0] text-xs font-medium transition-colors"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Quick Tour</span>
              </Link>
            )}

            <div className="inline-flex items-center p-1 rounded-full bg-[#F1F5F9] border border-[#E2E8F0] text-xs">
              <button
                type="button"
                onClick={() => onToggleMode("DEMO")}
                className={`px-3 py-1 rounded-full font-medium transition-all cursor-pointer ${
                  mode === "DEMO"
                    ? "bg-emerald-600 text-white shadow-xs"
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
                    ? "bg-blue-600 text-white shadow-xs"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                Testnet
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              </button>
            </div>

            {mode === "TESTNET" &&
              (walletConnected ? (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 font-mono">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  {walletAddress
                    ? `${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)}`
                    : "Connected"}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onConnectWallet}
                  className="btn-brackets flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer active:scale-95"
                >
                  <span className="bracket-l">[</span>
                  <Wallet className="w-3.5 h-3.5" />
                  <span>Connect Wallet</span>
                  <span className="bracket-r">]</span>
                </button>
              ))}
          </div>
        </div>
      </div>
    </header>
  );
};
