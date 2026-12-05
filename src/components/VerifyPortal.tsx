"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  FileSearch,
  UploadCloud,
  QrCode,
  Search,
  CheckCircle,
  AlertTriangle,
  XCircle,
  Hash,
  Download,
  Copy,
  ExternalLink,
  RefreshCw,
  Camera,
  StopCircle,
  ShieldCheck,
  FileText,
  FileCheck2,
} from "lucide-react";
import { Certificate, VerificationResult, ExecutionMode } from "@/types";
import { verifyDocument } from "@/lib/registry";
import { hashFile, extractCertMetadataFromText } from "@/lib/crypto";
import { decodeQrReferenceV3 } from "@/lib/credential";
import {
  generateCertificatePDF,
  generateHRClearanceReportPDF,
} from "@/lib/pdfGenerator";
import { BottomSheet } from "./BottomSheet";

interface VerifyPortalProps {
  initialCertId?: string;
  initialHash?: string;
  initialProof?: string;
  initialRedacted?: string;
  mode?: ExecutionMode;
  onNavigateToTamperLab?: () => void;
}

export const VerifyPortal: React.FC<VerifyPortalProps> = ({
  initialCertId,
  initialHash,
  initialProof,
  initialRedacted,
  mode = "DEMO",
  onNavigateToTamperLab,
}) => {
  const [activeMethod, setActiveMethod] = useState<"file" | "camera" | "search">(
    initialCertId || initialHash || initialProof ? "search" : "file"
  );
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationResult, setVerificationResult] =
    useState<VerificationResult | null>(null);
  const [searchQuery, setSearchQuery] = useState(initialCertId || initialHash || "");
  const [dragActive, setDragActive] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<string | null>(null);
  const [scannerActive, setScannerActive] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingHR, setDownloadingHR] = useState(false);
  const [showHRDrawer, setShowHRDrawer] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lastCalculatedFileHash, setLastCalculatedFileHash] = useState<
    string | null
  >(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const scannerContainerId = "html5qr-code-scanner";
  const scannerRef = useRef<unknown>(null);
  const verifySeqRef = useRef(0);

  const handleExecuteVerification = useCallback(
    async (query: {
      id?: string;
      hash?: string;
      fileHash?: string;
      extractedText?: string;
      proof?: string;
      redacted?: string;
    }) => {
      const seq = ++verifySeqRef.current;
      setIsVerifying(true);
      setVerificationResult(null);

      try {
        const result = await verifyDocument({ ...query, mode });
        if (seq !== verifySeqRef.current) return;
        setVerificationResult(result);
      } catch (err) {
        if (seq !== verifySeqRef.current) return;
        console.error("Verification error:", err);
        setVerificationResult({
          status: "UNABLE_TO_VERIFY",
          message:
            "Unable to verify right now: network or blockchain RPC connectivity failed.",
        });
      } finally {
        if (seq === verifySeqRef.current) {
          setIsVerifying(false);
        }
      }
    },
    [mode]
  );

  const stopCameraScanner = useCallback(async () => {
    if (scannerRef.current) {
      try {
        const scanner = scannerRef.current as {
          stop: () => Promise<void>;
          clear: () => void;
        };
        await scanner.stop();
        scanner.clear();
      } catch {
        // Ignore
      }
      scannerRef.current = null;
    }
    setScannerActive(false);
  }, []);

  useEffect(() => {
    if (!initialCertId && !initialHash && !initialProof) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      if (initialCertId) {
        setSearchQuery(initialCertId);
      } else if (initialHash) {
        setSearchQuery(initialHash);
      }
      setActiveMethod("search");
      void handleExecuteVerification({
        id: initialCertId,
        hash: initialHash,
        proof: initialProof,
        redacted: initialRedacted,
      });
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    initialCertId,
    initialHash,
    initialProof,
    initialRedacted,
    handleExecuteVerification,
  ]);

  useEffect(() => {
    return () => {
      void stopCameraScanner();
    };
  }, [stopCameraScanner]);

  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    if (searchQuery.startsWith("0x")) {
      handleExecuteVerification({ hash: searchQuery.trim() });
    } else {
      handleExecuteVerification({ id: searchQuery.trim() });
    }
  };

  const handleFileProcess = async (file: File) => {
    setFileError(null);
    const allowedMime = ["application/pdf", "image/jpeg", "image/png"];
    const lowerName = file.name.toLowerCase();
    const hasAllowedExt =
      lowerName.endsWith(".pdf") ||
      lowerName.endsWith(".jpg") ||
      lowerName.endsWith(".jpeg") ||
      lowerName.endsWith(".png");

    if (!allowedMime.includes(file.type) && !hasAllowedExt) {
      setFileName(null);
      setFileSize(null);
      setVerificationResult(null);
      setFileError("We accept PDF/JPG/PNG");
      return;
    }

    setFileName(file.name);
    setFileSize(`${(file.size / 1024).toFixed(1)} KB`);
    setIsVerifying(true);

    try {
      const digitalFingerprint = await hashFile(file);
      setLastCalculatedFileHash(digitalFingerprint);

      const extracted = extractCertMetadataFromText(file.name);
      let embeddedId = extracted.id;
      let embeddedHash = extracted.hash;

      try {
        const textSlice = await file.slice(0, 15000).text();
        const detected = extractCertMetadataFromText(textSlice);
        if (detected.id) embeddedId = detected.id;
        if (detected.hash) embeddedHash = detected.hash;
      } catch {
        // Continue
      }

      await handleExecuteVerification({
        id: embeddedId,
        hash: embeddedHash,
        fileHash: digitalFingerprint,
      });
    } catch (err) {
      console.error(err);
      setVerificationResult({
        status: "NOT_FOUND",
        message: "Failed to read digital fingerprint from the uploaded file.",
      });
      setIsVerifying(false);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileProcess(e.dataTransfer.files[0]);
    }
  };

  const startCameraScanner = async () => {
    setScannerActive(true);
    setCameraError(null);
    setVerificationResult(null);

    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode(scannerContainerId);
      scannerRef.current = scanner;

      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decodedText) => {
          stopCameraScanner();
          const qrV3 = decodeQrReferenceV3(decodedText);
          if (qrV3) {
            setSearchQuery(qrV3.certId);
            handleExecuteVerification({ id: qrV3.certId });
            return;
          }
          try {
            if (decodedText.startsWith("http")) {
              const url = new URL(decodedText);
              const qId = url.searchParams.get("id") || undefined;
              const qHash = url.searchParams.get("hash") || undefined;
              const qProof = url.searchParams.get("proof") || undefined;
              const qRedacted = url.searchParams.get("redacted") || undefined;
              if (qId || qHash || qProof) {
                setSearchQuery(qId || qHash || "");
                handleExecuteVerification({
                  id: qId,
                  hash: qHash,
                  proof: qProof,
                  redacted: qRedacted,
                });
                return;
              }
            }
          } catch {
            // Fall through to metadata extraction
          }
          const meta = extractCertMetadataFromText(decodedText);
          if (meta.id) {
            setSearchQuery(meta.id);
            handleExecuteVerification({ id: meta.id });
          } else if (meta.hash) {
            setSearchQuery(meta.hash);
            handleExecuteVerification({ hash: meta.hash });
          } else {
            setSearchQuery(decodedText);
            handleExecuteVerification({ id: decodedText });
          }
        },
        () => {}
      );
    } catch (err) {
      console.error("Camera scanner error:", err);
      setScannerActive(false);
      setCameraError(
        "Camera access failed or was denied. Allow camera permissions or switch to PDF/JPG/PNG upload."
      );
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadOfficialPDF = async (cert: Certificate) => {
    setDownloadingPdf(true);
    try {
      await generateCertificatePDF(cert, { download: true });
    } catch (e) {
      console.error(e);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadHRReport = async (cert: Certificate) => {
    setDownloadingHR(true);
    try {
      await generateHRClearanceReportPDF(cert, { download: true });
    } catch (e) {
      console.error(e);
    } finally {
      setDownloadingHR(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-6 space-y-6">
      {/* Friendly Header Hero */}
      <div className="text-center space-y-2">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F0F0F] tracking-tight">
          Verify Academic Credentials
        </h1>
        <p className="text-sm text-[#606060] max-w-xl mx-auto">
          Fast, effortless verification for recruiters, employers, and students.
          Upload a degree PDF, scan a physical QR code, or search by ID.
        </p>
      </div>

      {/* Input Method Switcher (Horizontally scrollable pills on mobile) */}
      <div className="flex justify-center">
        <div className="inline-flex max-w-full overflow-x-auto scrollbar-none p-1 rounded-full bg-[#F2F2F2] border border-[#E5E5E5] gap-1 shadow-2xs">
          <button
            type="button"
            onClick={() => {
              stopCameraScanner();
              setActiveMethod("file");
            }}
            className={`flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-full text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-all duration-150 active:scale-95 ${
              activeMethod === "file"
                ? "bg-[#0F0F0F] text-white shadow-xs"
                : "text-[#0F0F0F] hover:bg-[#E5E5E5]"
            }`}
          >
            <UploadCloud className="w-4 h-4 text-blue-500" />
            <span>Drop Degree PDF</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveMethod("camera");
              startCameraScanner();
            }}
            className={`flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-full text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-all duration-150 active:scale-95 ${
              activeMethod === "camera"
                ? "bg-[#0F0F0F] text-white shadow-xs"
                : "text-[#0F0F0F] hover:bg-[#E5E5E5]"
            }`}
          >
            <QrCode className="w-4 h-4 text-emerald-500" />
            <span>Camera QR Scanner</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopCameraScanner();
              setActiveMethod("search");
            }}
            className={`flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-full text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-all duration-150 active:scale-95 ${
              activeMethod === "search"
                ? "bg-[#0F0F0F] text-white shadow-xs"
                : "text-[#0F0F0F] hover:bg-[#E5E5E5]"
            }`}
          >
            <Search className="w-4 h-4 text-indigo-500" />
            <span>Search by ID</span>
          </button>
        </div>
      </div>

      {/* Method 1: Dropzone */}
      {activeMethod === "file" && (
        <div
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`cursor-pointer border-2 border-dashed rounded-2xl p-8 sm:p-12 text-center transition-all duration-200 bg-[#F8F9FA] ${
            dragActive
              ? "border-[#065FD4] bg-blue-50/50 scale-[1.01] ring-4 ring-[#065FD4]/10 shadow-sm"
              : "border-[#CCCCCC] hover:border-[#0F0F0F] hover:bg-[#F2F2F2] hover:shadow-xs"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,image/png,image/jpeg"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                handleFileProcess(e.target.files[0]);
              }
            }}
          />

          <div className="flex flex-col items-center justify-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-white border border-[#E5E5E5] flex items-center justify-center text-[#065FD4] shadow-xs group-hover:scale-105 transition-transform duration-200">
              <UploadCloud className="w-7 h-7" />
            </div>

            <div>
              <p className="text-base font-bold text-[#0F0F0F]">
                Drag and drop your degree PDF here
              </p>
              <p className="text-xs text-[#606060] mt-1">
                Supports official PDF credentials and certificate scans (SHA-256
                Web Crypto hashing runs privately in your browser)
              </p>
            </div>

            {fileName && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-[#CEEAD6] text-xs text-[#0F0F0F] shadow-2xs">
                <FileText className="w-3.5 h-3.5 text-[#065FD4]" />
                <span className="font-semibold">{fileName}</span>
                <span className="text-[#606060]">({fileSize})</span>
              </div>
            )}

            <button
              type="button"
              className="px-5 py-2 min-h-[44px] rounded-full bg-[#0F0F0F] hover:bg-[#272727] active:scale-95 text-white text-xs sm:text-sm font-medium transition-all duration-150 shadow-xs hover:shadow-sm"
            >
              Select File from Device
            </button>
          </div>
        </div>
      )}

      {activeMethod === "file" && fileError && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700 font-medium flex items-center justify-between gap-3">
          <span>{fileError}</span>
          <button
            type="button"
            onClick={() => setFileError(null)}
            className="text-xs underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Method 2: Camera QR Scanner */}
      {activeMethod === "camera" && (
        <div className="p-6 rounded-2xl bg-white border border-[#E5E5E5] text-center space-y-4 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E5]">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0F0F0F]">
              <Camera className="w-4 h-4 text-[#065FD4]" />
              <span>Camera QR Scanner</span>
            </div>
            {scannerActive ? (
              <button
                type="button"
                onClick={stopCameraScanner}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FCE8E6] text-[#C5221F] text-xs font-medium hover:bg-rose-100"
              >
                <StopCircle className="w-3.5 h-3.5" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={startCameraScanner}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F2F2F2] hover:bg-[#E5E5E5] text-[#0F0F0F] text-xs font-medium"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Restart</span>
              </button>
            )}
          </div>

          <div className="relative w-full max-w-[300px] aspect-square mx-auto overflow-hidden rounded-2xl border border-[#E5E5E5] bg-slate-950 flex items-center justify-center">
            <div
              id={scannerContainerId}
              className="w-full h-full flex items-center justify-center"
            />
            {/* Animated Viewfinder Corner Brackets */}
            <div className="pointer-events-none absolute inset-4">
              <span className="absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 border-emerald-400 rounded-tl-lg" />
              <span className="absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 border-emerald-400 rounded-tr-lg" />
              <span className="absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 border-emerald-400 rounded-bl-lg" />
              <span className="absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 border-emerald-400 rounded-br-lg" />
              {scannerActive && (
                <div className="absolute left-2 right-2 h-0.5 bg-emerald-400/90 shadow-[0_0_8px_#10B981] animate-qr-scan" />
              )}
            </div>
            {!scannerActive && (
              <div className="absolute inset-0 flex items-center justify-center p-6 text-slate-300 text-xs bg-slate-900/90">
                Camera is off. Click &quot;Restart&quot; to begin scanning.
              </div>
            )}
          </div>
          <p className="text-xs text-[#606060]">
            Point your camera at the QR code on any printed degree certificate.
          </p>
          {cameraError && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2 text-left">
              <p className="font-medium">{cameraError}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={startCameraScanner}
                  className="px-3 py-1.5 rounded-full bg-amber-600 text-white font-semibold cursor-pointer"
                >
                  Retry Camera
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCameraError(null);
                    setActiveMethod("file");
                  }}
                  className="px-3 py-1.5 rounded-full bg-white border border-amber-300 text-amber-900 font-semibold cursor-pointer"
                >
                  Use File Upload
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Method 3: Search by ID */}
      {activeMethod === "search" && (
        <form onSubmit={handleManualSearch} className="space-y-3">
          <div className="flex items-center rounded-full border border-[#CCCCCC] bg-[#F8F9FA] focus-within:border-[#065FD4] focus-within:bg-white pl-4 pr-1 py-1 transition-all shadow-inner">
            <Search className="w-4 h-4 text-[#606060] shrink-0 mr-2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="e.g. CERT-HSTU-2026-0482 or Digital Fingerprint (0x...)"
              className="w-full bg-transparent text-base md:text-sm text-[#0F0F0F] placeholder-[#606060] outline-none min-h-[44px]"
            />
            <button
              type="submit"
              disabled={isVerifying || !searchQuery.trim()}
              className="px-5 py-2 min-h-[44px] rounded-full bg-[#0F0F0F] hover:bg-[#272727] active:scale-95 text-white text-xs sm:text-sm font-medium transition-all shrink-0 disabled:opacity-50"
            >
              {isVerifying ? "Verifying..." : "Verify"}
            </button>
          </div>

          {/* Quick-fill Sample Chips */}
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[#606060]">
            <span>Try quick samples:</span>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("CERT-HSTU-2026-0482");
                handleExecuteVerification({ id: "CERT-HSTU-2026-0482" });
              }}
              className="px-3 py-1 rounded-full bg-[#E6F4EA] text-[#137333] font-medium border border-[#CEEAD6] hover:bg-emerald-100 hover:scale-[1.02] active:scale-95 transition-all duration-150 shadow-2xs"
            >
              Rahul Sharma (Valid)
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("CERT-NIT-2025-0314");
                handleExecuteVerification({ id: "CERT-NIT-2025-0314" });
              }}
              className="px-3 py-1 rounded-full bg-[#FEF7E0] text-[#B06000] font-medium border border-[#FEEFC3] hover:bg-amber-100 hover:scale-[1.02] active:scale-95 transition-all duration-150 shadow-2xs"
            >
              Amit Verma (Revoked)
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchQuery(
                  "0x9999999999999999999999999999999999999999999999999999999999999999"
                );
                handleExecuteVerification({
                  hash: "0x9999999999999999999999999999999999999999999999999999999999999999",
                });
              }}
              className="px-3 py-1 rounded-full bg-[#FCE8E6] text-[#C5221F] font-medium border border-[#FAD2CF] hover:bg-rose-100 hover:scale-[1.02] active:scale-95 transition-all duration-150 shadow-2xs"
            >
              Altered Hash (Fail)
            </button>
          </div>
        </form>
      )}

      {/* Loading Skeleton Shimmer */}
      {isVerifying && (
        <div className="p-6 sm:p-8 rounded-2xl bg-white border border-[#E2E8F0] space-y-5 animate-pulse">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-slate-200 shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-3 w-28 bg-slate-200 rounded-full" />
              <div className="h-5 w-48 bg-slate-200 rounded-lg" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="h-20 rounded-xl bg-slate-100" />
            <div className="h-20 rounded-xl bg-slate-100" />
            <div className="h-20 rounded-xl bg-slate-100" />
          </div>
          <p className="text-xs text-center text-[#64748B] font-medium">
            Comparing SHA-256 digital fingerprint against immutable ledger anchors...
          </p>
        </div>
      )}

      {/* 7-Step Live Verification Journey */}
      {(isVerifying || verificationResult) && (
        <div
          aria-label="Verification Journey"
          className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-6 shadow-xs space-y-4 animate-stagger-in"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#065FD4]" />
              <h3 className="text-xs sm:text-sm font-bold text-[#0F172A]">
                7-Step Cryptographic Verification Journey
              </h3>
            </div>
            <span
              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                mode === "TESTNET"
                  ? "bg-blue-50 text-blue-700 border-blue-200"
                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
              }`}
            >
              {mode === "TESTNET"
                ? "Arbitrum Sepolia + DB"
                : "Demo Sandbox Mode"}
            </span>
          </div>

          <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
            {(() => {
              const t = verificationResult?.telemetry;
              const status = verificationResult?.status;
              const isSuccess =
                status === "AUTHENTIC" || status === "VALID";
              const verdictLabel = isVerifying
                ? "Evaluating..."
                : isSuccess
                  ? "VERIFIED"
                  : status === "REVOKED"
                    ? "REVOKED"
                    : status === "TAMPERED"
                      ? "INVALID"
                      : status === "UNABLE_TO_VERIFY"
                        ? "UNABLE TO VERIFY"
                        : "NOT FOUND";

              const steps = [
                {
                  num: 1,
                  label: "Input Received",
                  state: isVerifying
                    ? "done"
                    : t?.fileReceived
                      ? "done"
                      : "done",
                  detail: fileName || searchQuery || "Credential query",
                },
                {
                  num: 2,
                  label: "SHA-256 Digest",
                  state: isVerifying
                    ? "active"
                    : t?.sha256Computed || lastCalculatedFileHash
                      ? "done"
                      : "neutral",
                  detail:
                    lastCalculatedFileHash ||
                    verificationResult?.calculatedHash
                      ? "256-bit computed"
                      : "Lookup by ID",
                },
                {
                  num: 3,
                  label: "Record Located",
                  state: isVerifying
                    ? "pending"
                    : t?.recordLocated || Boolean(verificationResult?.certificate)
                      ? "done"
                      : "fail",
                  detail: verificationResult?.certificate
                    ? verificationResult.certificate.id
                    : isVerifying
                      ? "Searching registry"
                      : "No match",
                },
                {
                  num: 4,
                  label: "Merkle Proof",
                  state: isVerifying
                    ? "pending"
                    : t?.merkleChecked === "PASSED"
                      ? "done"
                      : t?.merkleChecked === "FAILED"
                        ? "fail"
                        : "neutral",
                  detail:
                    t?.merkleChecked === "PASSED"
                      ? "Inclusion valid"
                      : t?.merkleChecked === "FAILED"
                        ? "Proof failed"
                        : "Single / not batched",
                },
                {
                  num: 5,
                  label: "Blockchain Check",
                  state: isVerifying
                    ? "pending"
                    : t?.blockchainChecked === "VERIFIED_ONCHAIN"
                      ? "done"
                      : t?.blockchainChecked === "SIMULATED_DEMO"
                        ? "demo"
                        : t?.blockchainChecked === "UNAVAILABLE"
                          ? "warn"
                          : "fail",
                  detail:
                    t?.blockchainChecked === "VERIFIED_ONCHAIN"
                      ? "Arbitrum Sepolia ok"
                      : t?.blockchainChecked === "SIMULATED_DEMO"
                        ? "Simulated (Demo)"
                        : t?.blockchainChecked === "UNAVAILABLE"
                          ? "RPC unavailable"
                          : isVerifying
                            ? "Pending RPC"
                            : "Not anchored",
                },
                {
                  num: 6,
                  label: "Revocation Check",
                  state: isVerifying
                    ? "pending"
                    : t?.revocationChecked === "ACTIVE"
                      ? "done"
                      : t?.revocationChecked === "REVOKED"
                        ? "warn"
                        : "neutral",
                  detail:
                    t?.revocationChecked === "ACTIVE"
                      ? "Active & clear"
                      : t?.revocationChecked === "REVOKED"
                        ? "Revoked by issuer"
                        : "Unchecked",
                },
                {
                  num: 7,
                  label: "Final Result",
                  state: isVerifying
                    ? "pending"
                    : isSuccess
                      ? "done"
                      : status === "REVOKED" || status === "UNABLE_TO_VERIFY"
                        ? "warn"
                        : "fail",
                  detail: verdictLabel,
                },
              ];

              return steps.map((step, idx) => {
                const badgeClass =
                  step.state === "done"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : step.state === "demo"
                      ? "bg-blue-50 border-blue-200 text-blue-800"
                      : step.state === "active"
                        ? "bg-blue-50 border-blue-400 text-blue-900 animate-step-ring"
                        : step.state === "warn"
                          ? "bg-amber-50 border-amber-200 text-amber-900"
                          : step.state === "fail"
                            ? "bg-rose-50 border-rose-200 text-rose-800"
                            : "bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]";
                return (
                  <li
                    key={step.num}
                    style={{ animationDelay: `${idx * 45}ms` }}
                    className={`p-2.5 rounded-xl border transition-all duration-200 animate-stagger-in ${badgeClass}`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono font-bold opacity-80">
                      <span>0{step.num}</span>
                      <span>
                        {step.state === "done"
                          ? "OK"
                          : step.state === "demo"
                            ? "DEMO"
                            : step.state === "active"
                              ? "RUN"
                              : step.state === "warn"
                                ? "WARN"
                                : step.state === "fail"
                                  ? "FAIL"
                                  : "—"}
                      </span>
                    </div>
                    <div className="text-[11px] font-bold mt-1 truncate">
                      {step.label}
                    </div>
                    <div className="text-[10px] opacity-85 truncate mt-0.5">
                      {step.detail}
                    </div>
                  </li>
                );
              });
            })()}
          </ol>
        </div>
      )}

      {/* VERIFICATION RESULT CARD */}
      {verificationResult && !isVerifying && (
        <div className="space-y-4 animate-stagger-in">
          {/* 1. AUTHENTIC / VALID (GREEN - #E6F4EA / #137333) */}
          {(verificationResult.status === "AUTHENTIC" ||
            verificationResult.status === "VALID") &&
            verificationResult.certificate && (
              <div className="rounded-2xl border border-[#CEEAD6] bg-white p-6 sm:p-8 shadow-xs hover:shadow-sm transition-all duration-200 space-y-6 animate-badge-pop">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-[#E5E5E5] gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-[#E6F4EA] flex items-center justify-center text-[#137333] shadow-xs">
                      <CheckCircle className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#E6F4EA] text-[#137333]">
                          Officially Verified
                        </span>
                        <span className="text-xs text-[#606060]">
                          Active & Valid
                        </span>
                      </div>
                      <h2 className="text-xl sm:text-2xl font-bold text-[#0F0F0F] mt-0.5">
                        Authentic Academic Degree
                      </h2>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowHRDrawer(true)}
                      disabled={downloadingHR}
                      className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] rounded-full bg-[#065FD4] hover:bg-[#0553ba] hover:-translate-y-0.5 active:translate-y-0 active:scale-95 text-white text-xs sm:text-sm font-semibold transition-all duration-150 shadow-xs hover:shadow-sm"
                    >
                      <FileCheck2 className="w-4 h-4" />
                      <span>
                        {downloadingHR
                          ? "Generating..."
                          : "HR Clearance Report (PDF)"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadOfficialPDF(
                          verificationResult.certificate!
                        )
                      }
                      disabled={downloadingPdf}
                      className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] rounded-full bg-[#0F0F0F] hover:bg-[#272727] hover:-translate-y-0.5 active:translate-y-0 active:scale-95 text-white text-xs sm:text-sm font-semibold transition-all duration-150 shadow-xs hover:shadow-sm"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {downloadingPdf
                          ? "Generating..."
                          : "Certified Degree PDF"}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Graduate & Degree Information */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 py-2">
                  <div className="p-4 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5] hover:border-[#D0D0D0] hover:shadow-2xs transition-all duration-150">
                    <span className="text-xs text-[#606060] font-medium">
                      Student Full Name
                    </span>
                    <p className="text-lg font-bold text-[#0F0F0F] mt-0.5">
                      {verificationResult.certificate.studentName}
                    </p>
                    <span className="text-xs font-mono font-medium text-[#065FD4]">
                      Roll: {verificationResult.certificate.studentRoll}
                    </span>
                  </div>

                  <div className="p-4 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5] hover:border-[#D0D0D0] hover:shadow-2xs transition-all duration-150">
                    <span className="text-xs text-[#606060] font-medium">
                      Degree / Program
                    </span>
                    <p className="text-sm font-bold text-[#0F0F0F] mt-0.5">
                      {verificationResult.certificate.degree}
                    </p>
                    <span className="text-xs text-[#137333] font-medium">
                      Class of {verificationResult.certificate.graduationYear}
                    </span>
                  </div>

                  <div className="p-4 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5] hover:border-[#D0D0D0] hover:shadow-2xs transition-all duration-150">
                    <span className="text-xs text-[#606060] font-medium">
                      Grade & Standing
                    </span>
                    <p className="text-lg font-bold text-[#0F0F0F] mt-0.5">
                      CGPA:{" "}
                      {verificationResult.isCgpaRedacted
                        ? "Redacted (Privacy Mode)"
                        : `${verificationResult.certificate.cgpa.toFixed(2)} / 10.00`}
                    </p>
                    <span className="text-xs text-[#606060]">
                      {verificationResult.certificate.honors}
                    </span>
                  </div>

                  <div className="sm:col-span-2 p-4 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5] hover:border-[#D0D0D0] hover:shadow-2xs transition-all duration-150">
                    <span className="text-xs text-[#606060] font-medium">
                      Issuing University
                    </span>
                    <p className="text-base font-bold text-[#0F0F0F] mt-0.5">
                      {verificationResult.certificate.universityName}
                    </p>
                    <span className="text-xs text-[#606060]">
                      Registry Code: {verificationResult.certificate.universityCode}
                    </span>
                  </div>

                  <div className="p-4 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5] hover:border-[#D0D0D0] hover:shadow-2xs transition-all duration-150">
                    <span className="text-xs text-[#606060] font-medium">
                      Certificate Identifier
                    </span>
                    <p className="text-sm font-mono font-bold text-[#0F0F0F] mt-0.5">
                      {verificationResult.certificate.id}
                    </p>
                  </div>
                </div>

                {/* Dual-Hashing Verification Engine Breakdown */}
                <div className="p-4 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5] hover:border-[#CEEAD6] transition-colors space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#0F0F0F] flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#137333]" />
                      <span>Dual-Hashing Cryptographic Reconciler</span>
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#E6F4EA] text-[#137333] font-medium">
                      100% Bitwise Match
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-white border border-[#E5E5E5] hover:border-[#CEEAD6] transition-colors space-y-1">
                      <span className="text-[11px] font-semibold text-[#0F0F0F] block">
                        Layer 1: Canonical Data Payload Hash
                      </span>
                      <p className="text-[10px] text-[#606060]">
                        Deterministic SHA-256 over: Name + Roll + Course + CGPA
                        + Year
                      </p>
                      <p className="font-mono text-[#137333] text-[11px] truncate">
                        {verificationResult.certificate.digitalFingerprint}
                      </p>
                    </div>

                    <div className="p-3 rounded-lg bg-white border border-[#E5E5E5] hover:border-blue-200 transition-colors space-y-1">
                      <span className="text-[11px] font-semibold text-[#0F0F0F] block">
                        Layer 2: File Binary Hash (Strict PDF SHA-256)
                      </span>
                      <p className="text-[10px] text-[#606060]">
                        Client-side SubtleCrypto SHA-256 byte digest
                      </p>
                      <p className="font-mono text-[#065FD4] text-[11px] truncate">
                        {lastCalculatedFileHash ||
                          verificationResult.certificate.digitalFingerprint}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Plain-English Recruiter Explanation */}
                <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 leading-relaxed">
                  <strong className="font-bold">What this result means:</strong>{" "}
                  This academic record matches the exact fingerprint signed by{" "}
                  <strong>{verificationResult.certificate.universityName}</strong>
                  , has not been altered since issuance, and is currently active
                  (not revoked).
                  {verificationResult.telemetry?.blockchainChecked ===
                  "SIMULATED_DEMO"
                    ? " Note: Checked inside Isolated Demo Sandbox with synthetic data — switch to Arbitrum Sepolia Testnet + Database for live on-chain confirmation."
                    : ""}
                </div>

                {/* Cryptographic Ledger Record */}
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between text-[#606060] font-medium">
                    <span className="flex items-center gap-1.5">
                      <Hash className="w-3.5 h-3.5" />
                      <span>Ledger Anchoring Record</span>
                    </span>
                    <span className="font-mono">
                      Block #{verificationResult.certificate.blockNumber}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5] space-y-1.5 font-mono text-[11px]">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <span className="text-[#606060]">Digital Fingerprint:</span>
                      <div className="flex items-center gap-1.5 text-[#0F0F0F] break-all">
                        <span>
                          {verificationResult.certificate.digitalFingerprint}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            copyToClipboard(
                              verificationResult.certificate!.digitalFingerprint
                            )
                          }
                          className="text-[#606060] hover:text-[#0F0F0F]"
                          title="Copy"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <span className="text-[#606060]">Institutional Signer:</span>
                      <span className="text-[#0F0F0F] break-all">
                        {verificationResult.certificate.institutionalSigner}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <span className="text-[#606060]">Anchoring Date:</span>
                      <span className="text-[#0F0F0F]">
                        {new Date(
                          verificationResult.certificate.issuanceDate
                        ).toUTCString()}
                      </span>
                    </div>
                  </div>

                  {copied && (
                    <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#0F172A] text-white text-xs font-semibold shadow-lg animate-tab-fade">
                      Copied to clipboard!
                    </div>
                  )}
                </div>
              </div>
            )}

          {/* Recruiter Clearance Report Bottom Sheet Drawer */}
          <BottomSheet
            open={showHRDrawer && Boolean(verificationResult?.certificate)}
            onClose={() => setShowHRDrawer(false)}
            title="Recruiter Clearance Report"
          >
            {verificationResult?.certificate && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                  <div className="text-xs font-bold text-emerald-800 uppercase tracking-wider">
                    Verified Authentic
                  </div>
                  <div className="text-sm font-bold text-[#0F172A]">
                    {verificationResult.certificate.studentName}
                  </div>
                  <div className="text-xs text-[#475569]">
                    {verificationResult.certificate.degree} •{" "}
                    {verificationResult.certificate.universityName}
                  </div>
                </div>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Generates a signed 1-page background-check PDF audit with
                  SHA-256 fingerprint, institutional signer, and QR re-verify link.
                </p>
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      await handleDownloadHRReport(
                        verificationResult.certificate!
                      );
                      setShowHRDrawer(false);
                    }}
                    disabled={downloadingHR}
                    className="flex-1 min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#2563EB] hover:bg-blue-700 active:scale-95 text-white text-sm font-semibold transition-all cursor-pointer"
                  >
                    <FileCheck2 className="w-4 h-4" />
                    <span>
                      {downloadingHR ? "Generating..." : "Download Clearance PDF"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowHRDrawer(false)}
                    className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] active:scale-95 text-[#0F172A] text-sm font-medium transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </BottomSheet>

          {/* 2. TAMPERED / INVALID (RED - #FCE8E6 / #C5221F) */}
          {verificationResult.status === "TAMPERED" && (
            <div className="rounded-2xl border border-[#FAD2CF] bg-white p-6 sm:p-8 shadow-xs space-y-4">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-full bg-[#FCE8E6] flex items-center justify-center text-[#C5221F] shrink-0">
                  <XCircle className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <span className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#FCE8E6] text-[#C5221F]">
                    Verification Failed
                  </span>
                  <h2 className="text-xl sm:text-2xl font-bold text-[#0F0F0F]">
                    Digital Fingerprint Mismatch
                  </h2>
                  <p className="text-sm text-[#606060] leading-relaxed">
                    The cryptographic digital fingerprint of this document does{" "}
                    <strong className="text-[#C5221F]">not match</strong> any
                    official record in the university registry. This indicates
                    the credential has been altered (e.g. CGPA, student name, or
                    graduation year modified) or was issued by an unauthorized
                    source.
                  </p>
                  <p className="text-xs text-rose-900 bg-rose-50 border border-rose-200 rounded-xl p-3 mt-2">
                    <strong>What this means for recruiters:</strong> Do not accept
                    this document as proof of graduation until the candidate
                    provides an unaltered official credential or the issuing
                    registrar confirms the original record ID.
                  </p>
                </div>
              </div>

              {verificationResult.calculatedHash && (
                <div className="p-4 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5] space-y-1">
                  <span className="text-xs font-semibold text-[#C5221F]">
                    Computed Document Fingerprint (Unregistered / Altered):
                  </span>
                  <p className="text-xs font-mono text-[#0F0F0F] break-all">
                    {verificationResult.calculatedHash}
                  </p>
                </div>
              )}

              {onNavigateToTamperLab && (
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={onNavigateToTamperLab}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F2F2F2] hover:bg-[#E5E5E5] text-[#0F0F0F] text-xs sm:text-sm font-semibold transition-colors"
                  >
                    <span>Inspect In Tamper Lab Explainer</span>
                    <ExternalLink className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 3. REVOKED (AMBER - #FEF7E0 / #B06000) */}
          {verificationResult.status === "REVOKED" &&
            verificationResult.certificate && (
              <div className="rounded-2xl border border-[#FEEFC3] bg-white p-6 sm:p-8 shadow-xs space-y-4">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-full bg-[#FEF7E0] flex items-center justify-center text-[#B06000] shrink-0">
                    <AlertTriangle className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <span className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#FEF7E0] text-[#B06000]">
                      Credential Revoked
                    </span>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#0F0F0F]">
                      Official Revocation Notice
                    </h2>
                    <p className="text-sm text-[#606060] leading-relaxed">
                      This academic degree was previously anchored on the
                      registry, but has been{" "}
                      <strong className="text-[#B06000]">
                        officially invalidated
                      </strong>{" "}
                      by the issuing university authorities.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#FEF7E0]/60 border border-[#FEEFC3] space-y-1 text-xs text-[#0F0F0F]">
                  <span className="font-semibold text-[#B06000] block">
                    Official Disciplinary Senate Reason:
                  </span>
                  <p className="font-medium text-sm">
                    &quot;{verificationResult.certificate.revocationReason}&quot;
                  </p>
                  {verificationResult.certificate.revocationDate && (
                    <p className="text-[#606060] pt-1">
                      Revocation Date:{" "}
                      {new Date(
                        verificationResult.certificate.revocationDate
                      ).toLocaleDateString()}
                    </p>
                  )}
                  <p className="text-[11px] text-[#924f00] pt-1.5 border-t border-[#FEEFC3]/80">
                    <strong>What this means:</strong> This degree existed once,
                    but the university later withdrew its validity. Treat this
                    credential as inactive.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#606060]">
                  <div>
                    Student: {verificationResult.certificate.studentName} (Roll:{" "}
                    {verificationResult.certificate.studentRoll})
                  </div>
                  <div>
                    Issuing Authority:{" "}
                    {verificationResult.certificate.universityName}
                  </div>
                </div>
              </div>
            )}

          {/* 4. NOT FOUND */}
          {verificationResult.status === "NOT_FOUND" && (
            <div className="rounded-2xl border border-[#E5E5E5] bg-[#F8F9FA] p-8 text-center space-y-2">
              <FileSearch className="w-8 h-8 text-[#606060] mx-auto" />
              <h3 className="text-base font-bold text-[#0F0F0F]">
                No Record Found
              </h3>
              <p className="text-xs text-[#606060] max-w-sm mx-auto">
                {verificationResult.message}
              </p>
              <p className="text-[11px] text-[#64748B] max-w-md mx-auto">
                Double-check the Certificate ID format or ask the candidate for
                their portable verification link or original PDF.
              </p>
            </div>
          )}

          {/* 5. UNABLE TO VERIFY (RPC / Database Outage — never confused with TAMPERED) */}
          {verificationResult.status === "UNABLE_TO_VERIFY" && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 sm:p-8 text-center space-y-3">
              <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto" />
              <h3 className="text-base font-bold text-amber-950">
                Unable to Verify — Network or Database Unavailable
              </h3>
              <p className="text-xs text-amber-900 max-w-md mx-auto">
                {verificationResult.message}
              </p>
              <button
                type="button"
                onClick={() =>
                  handleExecuteVerification({
                    id: searchQuery || undefined,
                    hash: lastCalculatedFileHash || undefined,
                  })
                }
                className="min-h-[44px] px-5 py-2 rounded-full bg-amber-600 hover:bg-amber-700 active:scale-95 text-white text-xs font-semibold transition-all cursor-pointer"
              >
                Retry Verification
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
