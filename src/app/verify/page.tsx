"use client";

import React, { useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { VerifyPortal } from "@/components/VerifyPortal";
import { ExecutionMode } from "@/types";
import { connectBrowserWallet } from "@/lib/web3";
import { ShieldCheck, AlertCircle, X } from "lucide-react";

function VerifyPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialId = searchParams.get("id") || undefined;
  const initialHash = searchParams.get("hash") || undefined;
  const initialProof = searchParams.get("proof") || undefined;
  const initialRedacted = searchParams.get("redacted") || undefined;

  const [mode, setMode] = useState<ExecutionMode>("DEMO");
  const [walletConnected, setWalletConnected] = useState(false);
  const [walletAddress, setWalletAddress] = useState<string | undefined>(undefined);
  const [walletError, setWalletError] = useState<string | null>(null);

  const handleConnectWallet = async () => {
    setWalletError(null);
    try {
      const { address } = await connectBrowserWallet();
      setWalletConnected(true);
      setWalletAddress(address);
    } catch (err) {
      setWalletError(
        err instanceof Error
          ? err.message
          : "Could not connect wallet. Use Demo Mode for zero-setup testing."
      );
    }
  };

  const handleSelectTab = (tab: "verify" | "student" | "institution" | "tamper") => {
    router.push(`/?action=${tab}`);
  };

  return (
    <div className="min-h-[100dvh] pb-24 md:pb-0 bg-[#F8FAFC] text-[#0F172A] flex flex-col font-sans">
      <Navbar
        currentAction="verify"
        onSelectAction={handleSelectTab}
        mode={mode}
        onToggleMode={setMode}
        walletConnected={walletConnected}
        walletAddress={walletAddress}
        onConnectWallet={handleConnectWallet}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4">
        {walletError && (
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{walletError}</span>
            </div>
            <button
              type="button"
              onClick={() => setWalletError(null)}
              className="p-1 rounded-full hover:bg-amber-100 text-amber-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-2 sm:p-4 shadow-xs">
          <VerifyPortal
            initialCertId={initialId}
            initialHash={initialHash}
            initialProof={initialProof}
            initialRedacted={initialRedacted}
            mode={mode}
            onNavigateToTamperLab={() => router.push("/?action=tamper")}
          />
        </div>
      </main>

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

      <MobileBottomNav activeTab="verify" />
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] bg-[#F8FAFC] flex items-center justify-center text-[#64748B] text-sm">
          Loading FileOk Verifier...
        </div>
      }
    >
      <VerifyPageContent />
    </Suspense>
  );
}
