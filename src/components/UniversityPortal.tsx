"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import Papa from "papaparse";
import {
  Building2,
  FileCheck,
  UploadCloud,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  Lock,
  Layers,

  RefreshCw,
  Search,
  Ban,
  ArrowRight,
  ShieldCheck,
  UserCheck,
  Award,
  Clock,
  Send,
  CheckCircle,
} from "lucide-react";
import { Certificate, StaffRole, PendingApproval } from "@/types";
import type { ExecutionMode } from "@/types";
import {
  SUPPORTED_UNIVERSITIES,
  getUniversityByCode,
  getAllCertificates,
  issueCertificateRecord,
  issueBatchCertificates,
  revokeCertificateRecord,
  getPendingApprovals,
  addPendingApproval,
  updatePendingApprovalStatus,
} from "@/lib/registry";
import { generateCertificatePDF } from "@/lib/pdfGenerator";
import { canonicalizeCredential, computeDigitalFingerprint } from "@/lib/crypto";
import { encryptBytesAesGcm } from "@/lib/encryption";
import {
  connectBrowserWallet,
  proposeBatchOnChain,
  approveAndAnchorBatchOnChain,
  batchIdToBytes32,
  getContractAddress,
  getPublicClient,
  revokeCertificateOnChain,
} from "@/lib/web3";
import { CONTRACT_ABI } from "@/lib/registry";
import { BottomSheet } from "./BottomSheet";

interface AuthenticatedStaffSession {
  memberId: string;
  institutionId: string;
  institutionName: string;
  universityCode: number;
  email: string;
  displayName: string;
  role: "CLERK" | "REGISTRAR" | "ADMIN";
}

interface UniversityPortalProps {
  mode?: ExecutionMode;
  walletConnected?: boolean;
  walletAddress?: string;
  authorizedInstitution?: {
    code: number;
    accessCode: string;
    name: string;
    session?: AuthenticatedStaffSession;
  } | null;
}

export const UniversityPortal: React.FC<UniversityPortalProps> = ({
  mode = "DEMO",
  authorizedInstitution,
}) => {
  const [authSession, setAuthSession] =
    useState<AuthenticatedStaffSession | null>(
      authorizedInstitution?.session || null
    );
  const [selectedUniCode, setSelectedUniCode] = useState<number>(
    authorizedInstitution?.session?.universityCode ||
      authorizedInstitution?.code ||
      1042
  );
  const [staffEmail, setStaffEmail] = useState(
    authorizedInstitution?.session?.email || ""
  );
  const [staffPassword, setStaffPassword] = useState(
    authorizedInstitution?.accessCode || ""
  );
  const [isLoggedIn, setIsLoggedIn] = useState(
    Boolean(authorizedInstitution)
  );
  const [portalNotice, setPortalNotice] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isUploadingIpfs, setIsUploadingIpfs] = useState(false);
  const [localAesKeyNotice, setLocalAesKeyNotice] = useState<string | null>(
    null
  );
  const [showAccessCodeDrawer, setShowAccessCodeDrawer] = useState(false);
  const [accessCodeInput, setAccessCodeInput] = useState("");
  const [accessCodeError, setAccessCodeError] = useState("");
  const [isCheckingCode, setIsCheckingCode] = useState(false);
  const [activeTab, setActiveTab] = useState<
    "single" | "bulk" | "queue" | "manage"
  >("single");

  // Two-Person Governance Role (Locked to server role when authenticated)
  const [staffRole, setStaffRole] = useState<StaffRole>(
    authorizedInstitution?.session?.role === "CLERK" ? "CLERK" : "REGISTRAR"
  );
  const [pendingQueue, setPendingQueue] = useState<PendingApproval[]>(() => typeof window !== "undefined" ? getPendingApprovals() : []);
  const [clerkNotice, setClerkNotice] = useState<string | null>(null);
  const [registrarNotice, setRegistrarNotice] = useState<string | null>(null);
  const [isProcessingApproval, setIsProcessingApproval] = useState<string | null>(null);

  // Single Form State
  const [studentName, setStudentName] = useState("");
  const [studentRoll, setStudentRoll] = useState("");
  const [degree, setDegree] = useState(
    "Bachelor of Technology in Computer Science & Engineering"
  );
  const [graduationYear, setGraduationYear] = useState(2026);
  const [cgpa, setCgpa] = useState("8.75");
  const [honors, setHonors] = useState("First Class with Distinction");
  const [ipfsCid, setIpfsCid] = useState("");
  const [isIssuingSingle, setIsIssuingSingle] = useState(false);
  const [singleSuccessCert, setSingleSuccessCert] =
    useState<Certificate | null>(null);

  // Bulk CSV State
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<
    Array<{
      studentName: string;
      studentRoll: string;
      degree: string;
      graduationYear: number;
      cgpa: number;
      honors: string;
      fingerprint?: string;
      ipfsCid?: string;
    }>
  >([]);
  const [isAnchoringBatch, setIsAnchoringBatch] = useState(false);
  const [batchSuccessCerts, setBatchSuccessCerts] = useState<Certificate[]>([]);
  const [batchDownloadProgress, setBatchDownloadProgress] = useState<
    string | null
  >(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  // Manage / Revocation State
  const [searchManage, setSearchManage] = useState("");
  const [managePage, setManagePage] = useState(0);
  const [revokingCertId, setRevokingCertId] = useState<string | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const [isRevoking, setIsRevoking] = useState(false);
  const [rejectingItem, setRejectingItem] = useState<PendingApproval | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState(
    "Returned for revision: Discrepancy in course credits or graduation list."
  );
  const [serverBatches, setServerBatches] = useState<
    Array<{
      id: string;
      status: string;
      certificate_count: number;
      proposer_email: string;
      merkle_root: string;
      tx_hash: string | null;
      created_at: string;
    }>
  >([]);
  const [auditLogs, setAuditLogs] = useState<
    Array<{
      id: string;
      action: string;
      actor_email: string;
      record_ref: string;
      created_at: string;
    }>
  >([]);
  const [serverCerts, setServerCerts] = useState<Certificate[]>([]);
  const [isReconcilingBatch, setIsReconcilingBatch] = useState<string | null>(null);

  const activeUniversity =
    getUniversityByCode(selectedUniCode) || SUPPORTED_UNIVERSITIES[0];

  const refreshQueue = () => {
    setPendingQueue(getPendingApprovals());
  };

  const syncServerDashboard = useCallback(async () => {
    if (!authSession) return;
    try {
      const [batchRes, certRes] = await Promise.all([
        fetch("/api/batches?include=audit"),
        fetch("/api/certificates?scope=institution&limit=100&offset=0"),
      ]);
      if (batchRes.ok) {
        const bData = await batchRes.json();
        if (Array.isArray(bData.batches)) setServerBatches(bData.batches);
        if (Array.isArray(bData.auditLogs)) setAuditLogs(bData.auditLogs);
      }
      if (certRes.ok) {
        const cData = await certRes.json();
        if (Array.isArray(cData.certificates)) {
          setServerCerts(
            cData.certificates.map((c: Record<string, unknown>) => ({
              id: String(c.id),
              digitalFingerprint: String(c.document_sha256),
              studentName: String(c.student_name),
              studentRoll: String(c.student_roll),
              degree: String(c.degree),
              graduationYear: Number(c.graduation_year),
              cgpa: Number(c.cgpa),
              honors: String(c.honors),
              universityCode: Number(c.university_code),
              universityName: String(c.university_name),
              issuanceDate: String(c.created_at),
              blockTimestamp: Math.floor(
                new Date(String(c.created_at)).getTime() / 1000
              ),
              blockNumber: Number(c.block_number || 0),
              institutionalSigner: String(c.institutional_signer) as `0x${string}`,
              transactionId: String(c.tx_hash) as `0x${string}`,
              isValid: c.issuance_status !== "REVOKED",
              ipfsCid: c.ipfs_cid ? String(c.ipfs_cid) : undefined,
              preparedBy: c.prepared_by ? String(c.prepared_by) : undefined,
              approvedBy: c.approved_by ? String(c.approved_by) : undefined,
            }))
          );
        }
      }
    } catch {
      // Ignore transient dashboard sync failure
    }
  }, [authSession]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (active) {
        void syncServerDashboard();
      }
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [syncServerDashboard]);

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!staffEmail.trim() || !staffPassword.trim()) {
      setAuthError(
        "Enter your institution access code or passcode and staff email."
      );
      return;
    }

    setIsAuthenticating(true);
    try {
      const res = await fetch("/api/institution/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: String(selectedUniCode),
          email: staffEmail.trim(),
          password: staffPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.authorized) {
        setAuthError(
          data.message ||
            "That code doesn't match any institution — double-check with your admin"
        );
        return;
      }
      setAuthSession(data.session);
      setStaffRole(data.session.role === "CLERK" ? "CLERK" : "REGISTRAR");
      setIsLoggedIn(true);
    } catch {
      setAuthError("Authentication service unavailable. Check connectivity.");
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await fetch("/api/institution/auth", { method: "DELETE" });
    } catch {
      // Ignore network failures on logout
    }
    setAuthSession(null);
    setIsLoggedIn(false);
    setStaffPassword("");
  };

  const handleDemoBypass = (uniCode: number) => {
    if (mode !== "DEMO") {
      setAuthError(
        "Demo bypass is disabled in Testnet/Production mode. Authenticate with your server-issued staff account."
      );
      return;
    }
    setSelectedUniCode(uniCode);
    setStaffPassword("isolated-demo-mode");
    setAuthSession(null);
    setIsLoggedIn(true);
  };

  const handleEncryptedIpfsUpload = async (file: File) => {
    setIsUploadingIpfs(true);
    setPortalNotice(null);
    setLocalAesKeyNotice(null);
    try {
      const rawBytes = await file.arrayBuffer();
      const { ciphertextWithIv, exportableKeyBase64Url } =
        await encryptBytesAesGcm(rawBytes);

      const encryptedBlob = new Blob([new Uint8Array(ciphertextWithIv)], {
        type: "application/octet-stream",
      });
      const form = new FormData();
      form.append("file", encryptedBlob, `${file.name}.enc`);
      form.append("isEncrypted", "true");

      const res = await fetch("/api/ipfs/upload", {
        method: "POST",
        headers: {
          "x-idempotency-key": `${file.name}:${file.size}:${Date.now()}`,
        },
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setPortalNotice(data.error || "Pinata IPFS upload failed.");
        return;
      }
      setIpfsCid(data.cid);
      setLocalAesKeyNotice(
        `Encrypted & pinned to IPFS (CID: ${data.cid}). Save your local AES-GCM key separately (never stored on-chain): ${exportableKeyBase64Url}`
      );
    } catch (err) {
      setPortalNotice(
        err instanceof Error ? err.message : "Failed to encrypt and upload file."
      );
    } finally {
      setIsUploadingIpfs(false);
    }
  };

  const handleAccessCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessCodeInput.trim()) return;
    setIsCheckingCode(true);
    setAccessCodeError("");
    try {
      const res = await fetch("/api/institution/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: accessCodeInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.authorized) {
        setAccessCodeError(
          data.message ||
            "That code doesn't match any institution — double-check with your admin"
        );
        return;
      }
      if (data.institution?.universityCode) {
        const matched = getUniversityByCode(data.institution.universityCode);
        setSelectedUniCode(matched ? matched.code : 1042);
      }
      setStaffPassword(accessCodeInput.trim());
      setIsLoggedIn(true);
      setShowAccessCodeDrawer(false);
      setAccessCodeInput("");
    } catch {
      setAccessCodeError("Could not validate access code. Please try again.");
    } finally {
      setIsCheckingCode(false);
    }
  };

  // Exam Clerk submit single
  const handleClerkSubmitSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim() || !studentRoll.trim()) {
      setPortalNotice("Please provide student full name and roll number.");
      return;
    }
    setPortalNotice(null);

    const newReqId = `REQ-${activeUniversity.shortName}-${Date.now().toString().slice(-6)}`;
    const recordPayload = {
      studentName: studentName.trim(),
      studentRoll: studentRoll.trim().toUpperCase(),
      degree: degree.trim(),
      graduationYear: Number(graduationYear),
      cgpa: parseFloat(cgpa) || 8.0,
      honors: honors.trim() || "Pass Division",
      ipfsCid: ipfsCid.trim() || undefined,
      isEncrypted: Boolean(localAesKeyNotice),
    };

    let resolvedId = newReqId;
    if (authSession) {
      try {
        const res = await fetch("/api/batches", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-idempotency-key": newReqId,
          },
          body: JSON.stringify({
            idempotencyKey: newReqId,
            records: [recordPayload],
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setPortalNotice(data.error || "Failed to persist pending batch.");
          return;
        }
        if (data.batch?.id) {
          resolvedId = data.batch.id;
        }
      } catch {
        setPortalNotice("Network error saving pending batch.");
        return;
      }
    } else if (mode === "TESTNET") {
      setPortalNotice(
        "Sign in with a real Exam Clerk staff session before proposing credentials in Testnet mode."
      );
      return;
    }

    const newPending: PendingApproval = {
      id: resolvedId,
      type: "SINGLE",
      preparedBy: authSession?.email || "Exam Clerk (Academic Section)",
      submittedAt: new Date().toISOString(),
      universityCode: activeUniversity.code,
      universityName: activeUniversity.name,
      status: "PENDING",
      singleRecord: recordPayload,
    };

    addPendingApproval(newPending);
    refreshQueue();
    setClerkNotice(
      `Degree record for ${studentName.trim()} submitted to the Registrar Approval Queue (ID: ${resolvedId}). A separate Registrar account must sign off before issuance.`
    );
    setStudentName("");
    setStudentRoll("");
    setIpfsCid("");
    setLocalAesKeyNotice(null);
  };

  // Registrar direct issue (Demo mode only; Testnet enforces two-person queue approval)
  const handleSingleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "TESTNET") {
      setPortalNotice(
        "Testnet mode enforces Two-Person Approval: submit via an Exam Clerk account and approve as a distinct Registrar in the Pending Approval Queue."
      );
      return;
    }
    if (!studentName.trim() || !studentRoll.trim()) {
      setPortalNotice("Please provide student full name and roll number.");
      return;
    }
    setPortalNotice(null);

    setIsIssuingSingle(true);
    setSingleSuccessCert(null);

    try {
      const newCert = await issueCertificateRecord({
        studentName,
        studentRoll,
        degree,
        graduationYear: Number(graduationYear),
        cgpa: parseFloat(cgpa) || 8.0,
        honors,
        universityCode: activeUniversity.code,
        ipfsCid: ipfsCid.trim() || undefined,
        preparedBy: "Exam Clerk (Academic Section)",
        approvedBy: "Prof. S. K. Bansal (Registrar)",
      });

      setSingleSuccessCert(newCert);
      setStudentName("");
      setStudentRoll("");
      setIpfsCid("");
    } catch (err) {
      console.error(err);
      setPortalNotice("Failed to anchor certificate to registry ledger.");
    } finally {
      setIsIssuingSingle(false);
    }
  };

  // Exam Clerk submit batch
  const handleClerkSubmitBatch = async () => {
    if (parsedRows.length === 0) return;

    const newReqId = `REQ-${activeUniversity.shortName}-BATCH-${Date.now().toString().slice(-5)}`;
    const batchRecords = parsedRows.map((r) => ({
      studentName: r.studentName,
      studentRoll: r.studentRoll,
      degree: r.degree,
      graduationYear: r.graduationYear,
      cgpa: r.cgpa,
      honors: r.honors,
      ipfsCid: r.ipfsCid,
    }));

    let resolvedId = newReqId;
    if (authSession) {
      try {
        const res = await fetch("/api/batches", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-idempotency-key": newReqId,
          },
          body: JSON.stringify({
            idempotencyKey: newReqId,
            records: batchRecords,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setPortalNotice(data.error || "Failed to persist batch proposal.");
          return;
        }
        if (data.batch?.id) {
          resolvedId = data.batch.id;
        }
      } catch {
        setPortalNotice("Network error saving batch proposal.");
        return;
      }
    } else if (mode === "TESTNET") {
      setPortalNotice(
        "Sign in with a real Exam Clerk staff session before proposing batches in Testnet mode."
      );
      return;
    }

    const newPending: PendingApproval = {
      id: resolvedId,
      type: "BATCH",
      preparedBy: authSession?.email || "Exam Clerk (Academic Section)",
      submittedAt: new Date().toISOString(),
      universityCode: activeUniversity.code,
      universityName: activeUniversity.name,
      status: "PENDING",
      batchRecords,
    };

    addPendingApproval(newPending);
    refreshQueue();
    setClerkNotice(
      `Batch of ${parsedRows.length} graduate records submitted to Registrar Approval Queue (ID: ${resolvedId}). A separate Registrar identity must approve.`
    );
    setParsedRows([]);
    setCsvFile(null);
  };

  // Registrar approve pending request from queue
  const handleApproveQueueItem = async (item: PendingApproval) => {
    setIsProcessingApproval(item.id);
    setPortalNotice(null);
    try {
      if (authSession) {
        const approveRes = await fetch("/api/batches", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ batchId: item.id, action: "approve" }),
        });
        const approveData = await approveRes.json();
        if (!approveRes.ok) {
          setPortalNotice(
            approveData.error ||
              "Second-person approval rejected by server authorization."
          );
          return;
        }

        if (mode === "TESTNET") {
          const { walletClient, address } = await connectBrowserWallet();
          await fetch("/api/batches", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ batchId: item.id, action: "submitting" }),
          });
          const batchSize = BigInt(approveData.batch.certificate_count || 1);
          const merkleRoot = approveData.batch.merkle_root as `0x${string}`;
          const publicClient = getPublicClient();
          const proposalOnChain = await publicClient.readContract({
            address: getContractAddress(),
            abi: CONTRACT_ABI,
            functionName: "batchProposals",
            args: [batchIdToBytes32(item.id)],
          });
          const isPendingOnChain = Number(proposalOnChain[6]) === 1;
          const { txHash } = isPendingOnChain
            ? await approveAndAnchorBatchOnChain(
                walletClient,
                address,
                item.id,
                true
              )
            : await proposeBatchOnChain(
                walletClient,
                address,
                item.id,
                BigInt(authSession.universityCode),
                merkleRoot,
                batchSize
              );
          // Immediately persist submitted txHash before confirming receipt so transient outages remain recoverable
          await fetch("/api/batches", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              batchId: item.id,
              action: "submitting",
              txHash,
            }),
          });
          const confirmRes = await fetch("/api/batches", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              batchId: item.id,
              action: "confirm",
              txHash,
            }),
          });
          const confirmData = await confirmRes.json();
          if (!confirmRes.ok) {
            setPortalNotice(
              confirmData.error || "On-chain receipt confirmation failed."
            );
            void syncServerDashboard();
            return;
          }
          setRegistrarNotice(
            `Approved & confirmed on-chain (${txHash.slice(0, 14)}...)`
          );
          void syncServerDashboard();
          return;
        }
      }

      if (mode === "TESTNET" && !authSession) {
        setPortalNotice(
          "Sign in with a real Registrar session before broadcasting Testnet approvals."
        );
        return;
      }

      if (item.type === "SINGLE" && item.singleRecord) {
        const cert = await issueCertificateRecord({
          ...item.singleRecord,
          universityCode: item.universityCode,
          preparedBy: item.preparedBy,
          approvedBy: authSession?.email || "Demo Registrar (Local Mode)",
        });
        updatePendingApprovalStatus(item.id, "APPROVED", {
          approvedBy: authSession?.email || "Demo Registrar (Local Mode)",
        });
        refreshQueue();
        setRegistrarNotice(
          `[Demo Mode] Approved & saved Certificate ${cert.id} locally (switch to Testnet + DB for on-chain persistence).`
        );
      } else if (item.type === "BATCH" && item.batchRecords) {
        const results = await issueBatchCertificates(
          item.batchRecords.map((r) => ({
            ...r,
            universityCode: item.universityCode,
          })),
          {
            preparedBy: item.preparedBy,
            approvedBy: authSession?.email || "Demo Registrar (Local Mode)",
          }
        );
        updatePendingApprovalStatus(item.id, "APPROVED", {
          approvedBy: authSession?.email || "Demo Registrar (Local Mode)",
        });
        refreshQueue();
        setRegistrarNotice(
          `[Demo Mode] Approved & saved Batch of ${results.length} degrees locally.`
        );
      }
    } catch (e) {
      console.error(e);
      setPortalNotice(
        e instanceof Error
          ? e.message
          : "Failed to approve and anchor pending request."
      );
    } finally {
      setIsProcessingApproval(null);
    }
  };

  // Registrar reject pending request (opens accessible sheet)
  const handleRejectQueueItem = (item: PendingApproval) => {
    setRejectingItem(item);
    setRejectReasonInput(
      "Returned for revision: Discrepancy in course credits or graduation list."
    );
  };

  const handleConfirmReject = async () => {
    if (!rejectingItem) return;
    const reason =
      rejectReasonInput.trim() || "Discrepancy in candidate records";
    if (authSession) {
      try {
        const res = await fetch("/api/batches", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            batchId: rejectingItem.id,
            action: "reject",
            reason,
          }),
        });
        if (!res.ok) {
          const data = await res.json();
          setPortalNotice(data.error || "Failed to persist batch rejection.");
          return;
        }
        void syncServerDashboard();
      } catch {
        setPortalNotice("Network error persisting batch rejection.");
        return;
      }
    }
    updatePendingApprovalStatus(rejectingItem.id, "REJECTED", { reason });
    refreshQueue();
    setRegistrarNotice(
      `Request ${rejectingItem.id} rejected and returned to Exam Clerk.`
    );
    setRejectingItem(null);
  };

  const handleReconcileBatch = async (batchId: string, txHash?: string | null) => {
    setIsReconcilingBatch(batchId);
    setPortalNotice(null);
    try {
      const res = await fetch("/api/batches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchId,
          action: "reconcile",
          ...(txHash ? { txHash } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPortalNotice(data.error || "Batch reconciliation pending RPC.");
        return;
      }
      setRegistrarNotice(`Reconciled batch ${batchId} with on-chain receipt.`);
      void syncServerDashboard();
    } catch {
      setPortalNotice("Network error during batch reconciliation.");
    } finally {
      setIsReconcilingBatch(null);
    }
  };

  const handleDownloadSampleCSV = () => {
    const csvContent =
      "StudentName,RollNumber,Degree,GraduationYear,CGPA,Honors,IPFS_CID\n" +
      "Kavita Mehta,2022-CSE-1102,Bachelor of Technology in Computer Science,2026,9.15,First Class with Distinction,QmXoypizjW3WknFiJnKLwHCnL72vedxjQkDDP1mXWo6uco\n" +
      "Vikramaditya Roy,2022-ECE-0419,Bachelor of Technology in Electronics,2026,8.40,First Class,QmZ4tDuvesekSs4qM5ZBKpXiZGun7S2CYtEZRB3DYXkjGx\n" +
      "Simran Kaur,2022-MECH-0921,Bachelor of Technology in Mechanical Engineering,2026,8.90,First Class with Distinction,QmRazDog1ndsp965eD5S6g8fePjR7aLgQe9XjX5k285hT2\n" +
      "Aarav Deshmukh,2022-IT-0155,Bachelor of Technology in Information Technology,2026,7.85,Second Class,\n" +
      "Meera Nambiar,2022-AI-0732,Bachelor of Technology in Artificial Intelligence,2026,9.50,Chancellor's Gold Medalist,QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG";

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute(
      "download",
      `FileOk_Graduate_Template_${activeUniversity.shortName}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCSVUpload = (file: File) => {
    setCsvFile(file);
    setBatchSuccessCerts([]);
    setClerkNotice(null);

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          const rows = results.data as Array<Record<string, string>>;
          const parsed = await Promise.all(
            rows.map(async (row) => {
              const name =
                row.StudentName || row.studentName || row.Name || "Candidate";
              const roll =
                row.RollNumber || row.rollNumber || row.Roll || "2022-GEN-0000";
              const deg =
                row.Degree ||
                row.degree ||
                "Bachelor of Technology in Engineering";
              const year = parseInt(row.GraduationYear || row.year || "2026", 10);
              const gpa = parseFloat(row.CGPA || row.cgpa || "8.5");
              const hnr = row.Honors || row.honors || "First Class";
              const cid = row.IPFS_CID || row.ipfs_cid || row.ipfsCid || undefined;

              const payload = canonicalizeCredential({
                studentName: name,
                studentRoll: roll,
                degree: deg,
                graduationYear: year,
                cgpa: gpa,
                honors: hnr,
                universityCode: activeUniversity.code,
              });

              const fp = await computeDigitalFingerprint(payload);

              return {
                studentName: name,
                studentRoll: roll,
                degree: deg,
                graduationYear: year,
                cgpa: gpa,
                honors: hnr,
                fingerprint: fp,
                ipfsCid: cid,
              };
            })
          );

          setParsedRows(parsed);
        } catch (e) {
          console.error("Error processing CSV data:", e);
          setPortalNotice(
            "Error parsing CSV rows. Please ensure valid template headers."
          );
        }
      },
      error: (err) => {
        console.error(err);
        setPortalNotice("Failed to parse CSV file.");
      },
    });
  };

  const handleAnchorBatch = async () => {
    if (mode === "TESTNET") {
      setPortalNotice(
        "Testnet mode enforces Two-Person Approval: submit the CSV batch as Exam Clerk and approve as a distinct Registrar in the Pending Approval Queue."
      );
      return;
    }
    if (parsedRows.length === 0) return;
    setIsAnchoringBatch(true);

    try {
      const records = parsedRows.map((r) => ({
        ...r,
        universityCode: activeUniversity.code,
      }));

      const results = await issueBatchCertificates(records, {
        preparedBy: "Exam Clerk (Academic Section)",
        approvedBy: "Prof. S. K. Bansal (Registrar)",
      });
      setBatchSuccessCerts(results);
    } catch (e) {
      console.error(e);
      setPortalNotice("Failed to anchor batch certificates.");
    } finally {
      setIsAnchoringBatch(false);
    }
  };

  const handleBatchDownloadAllPDFs = async () => {
    if (batchSuccessCerts.length === 0) return;
    for (let i = 0; i < batchSuccessCerts.length; i++) {
      const cert = batchSuccessCerts[i];
      setBatchDownloadProgress(
        `Generating ${i + 1} of ${batchSuccessCerts.length}: ${cert.studentName}...`
      );
      await generateCertificatePDF(cert, { download: true });
      await new Promise((r) => setTimeout(r, 400));
    }
    setBatchDownloadProgress(null);
  };

  const handleExecuteRevoke = async () => {
    if (!revokingCertId || !revokeReason.trim()) {
      setPortalNotice("Please specify the official revocation reason.");
      return;
    }

    setIsRevoking(true);
    setPortalNotice(null);
    try {
      if (mode === "TESTNET") {
        const target = allCerts.find(
          (c) => c.id.toLowerCase() === revokingCertId.trim().toLowerCase()
        );
        if (!target) {
          setPortalNotice("Certificate fingerprint not found for revocation.");
          return;
        }
        const { walletClient, address } = await connectBrowserWallet();
        const { txHash } = await revokeCertificateOnChain(
          walletClient,
          address,
          target.digitalFingerprint as `0x${string}`,
          revokeReason.trim()
        );
        if (authSession) {
          const revRes = await fetch("/api/certificates", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "revoke",
              certificateId: target.id,
              reason: revokeReason.trim(),
              txHash,
            }),
          });
          const revData = await revRes.json();
          if (!revRes.ok) {
            setPortalNotice(revData.error || "Database revocation sync failed.");
            return;
          }
        }
      }

      await revokeCertificateRecord(revokingCertId, revokeReason.trim());
      setRevokingCertId(null);
      setRevokeReason("");
    } catch (e) {
      console.error(e);
      setPortalNotice(
        e instanceof Error ? e.message : "Failed to revoke certificate."
      );
    } finally {
      setIsRevoking(false);
    }
  };

  const allCerts = authSession && serverCerts.length > 0 ? serverCerts : getAllCertificates();
  const universityCerts = allCerts.filter(
    (c) => c.universityCode === activeUniversity.code
  );
  const activeCount = universityCerts.filter((c) => c.isValid).length;
  const revokedCount = universityCerts.filter((c) => !c.isValid).length;

  const pendingItemsForUni = pendingQueue.filter(
    (q) => q.status === "PENDING" && q.universityCode === activeUniversity.code
  );
  const pendingCount = authSession
    ? serverBatches.filter((b) => b.status === "PENDING_APPROVAL").length
    : pendingItemsForUni.length;

  const filteredCerts = universityCerts.filter((c) => {
    const q = searchManage.toLowerCase();
    return (
      c.studentName.toLowerCase().includes(q) ||
      c.studentRoll.toLowerCase().includes(q) ||
      c.id.toLowerCase().includes(q)
    );
  });
  const MANAGE_PAGE_SIZE = 10;
  const totalManagePages = Math.max(
    1,
    Math.ceil(filteredCerts.length / MANAGE_PAGE_SIZE)
  );
  const safeManagePage = Math.min(managePage, totalManagePages - 1);
  const paginatedCerts = filteredCerts.slice(
    safeManagePage * MANAGE_PAGE_SIZE,
    (safeManagePage + 1) * MANAGE_PAGE_SIZE
  );

  return (
    <div className="max-w-6xl mx-auto py-6 space-y-6">
      {/* Header */}
      <div className="text-center space-y-2">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F0F0F] tracking-tight">
          University Admin Portal
        </h1>
        <p className="text-sm text-[#606060] max-w-xl mx-auto">
          Authorized university registrars and exam controllers can issue and
          govern immutable, tamper-proof student degrees on-chain.
        </p>
      </div>

      {!isLoggedIn ? (
        /* Access Gate */
        <div className="max-w-md mx-auto p-6 sm:p-8 rounded-2xl bg-white border border-[#E5E5E5] shadow-xs space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-[#E5E5E5]">
            <div className="w-10 h-10 rounded-full bg-[#F2F2F2] flex items-center justify-center text-[#0F0F0F]">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0F0F0F]">
                University Staff Gate
              </h2>
              <p className="text-xs text-[#606060]">
                Institutional Signer & AISHE Authentication
              </p>
            </div>
          </div>

          <form onSubmit={handleStaffLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F0F0F] mb-1">
                Select Your Institution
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
                Staff Email (Clerk or Registrar Identity)
              </label>
              <input
                type="email"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="e.g. clerk@institution.edu"
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#F8F9FA] border border-[#CCCCCC] focus:border-[#065FD4] focus:bg-white text-[#0F0F0F] text-base md:text-sm outline-none transition-all placeholder:text-[#909090]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F0F0F] mb-1">
                Staff Password
              </label>
              <input
                type="password"
                value={staffPassword}
                onChange={(e) => setStaffPassword(e.target.value)}
                placeholder="Enter staff password"
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#F8F9FA] border border-[#CCCCCC] focus:border-[#065FD4] focus:bg-white text-[#0F0F0F] text-base md:text-sm outline-none transition-all placeholder:text-[#909090]"
              />
            </div>

            {authError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={isAuthenticating}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-full bg-[#0F0F0F] hover:bg-[#272727] active:scale-95 text-white text-sm font-semibold transition-all shadow-xs disabled:opacity-50"
            >
              <span>{isAuthenticating ? "Authenticating..." : "Sign In to Institution"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowAccessCodeDrawer(true)}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-full bg-indigo-50 hover:bg-indigo-100 active:scale-95 text-indigo-700 border border-indigo-200 text-sm font-semibold transition-all cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>Enter Institution Access Code</span>
            </button>
          </form>

          <BottomSheet
            open={showAccessCodeDrawer}
            onClose={() => setShowAccessCodeDrawer(false)}
            title="Institution Access Code"
          >
            <form onSubmit={handleAccessCodeSubmit} className="space-y-4">
              <p className="text-xs text-[#64748B]">
                Enter your institution code (e.g.{" "}
                <span className="font-mono font-semibold text-[#0F172A]">UIET-KUK-2026</span>,{" "}
                <span className="font-mono font-semibold text-[#0F172A]">ACME-HR-8841</span>, or{" "}
                <span className="font-mono font-semibold text-[#0F172A]">GDGC-DEMO-01</span>).
              </p>
              <input
                type="text"
                value={accessCodeInput}
                onChange={(e) => setAccessCodeInput(e.target.value)}
                placeholder="e.g. UIET-KUK-2026"
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] focus:border-indigo-500 focus:bg-white text-[#0F172A] text-base md:text-sm font-mono outline-none"
              />
              {accessCodeError && (
                <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl p-2.5">
                  {accessCodeError}
                </p>
              )}
              <div className="flex flex-wrap gap-1.5">
                {["UIET-KUK-2026", "ACME-HR-8841", "GDGC-DEMO-01"].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setAccessCodeInput(sample)}
                    className="min-h-[36px] px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-mono font-medium hover:bg-indigo-100 active:scale-95 transition-all"
                  >
                    {sample}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                disabled={isCheckingCode || !accessCodeInput.trim()}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-sm font-semibold transition-all disabled:opacity-50"
              >
                {isCheckingCode ? "Verifying Code..." : "Unlock Portal"}
              </button>
            </form>
          </BottomSheet>

          {/* Quick Demo Selector */}
          <div className="pt-4 border-t border-[#E5E5E5] space-y-2">
            <span className="text-[11px] font-semibold text-[#606060] uppercase tracking-wider block">
              1-Click Demo University Logins:
            </span>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => handleDemoBypass(1042)}
                className="flex items-center justify-between p-3 rounded-xl bg-[#F8F9FA] hover:bg-[#F2F2F2] border border-[#E5E5E5] text-left transition-colors"
              >
                <div>
                  <span className="text-sm font-semibold text-[#0F0F0F]">
                    1042 — Haryana State Tech Univ
                  </span>
                  <p className="text-xs text-[#606060]">
                    AISHE C-1042 • Signer: 0x8920...765A
                  </p>
                </div>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#E6F4EA] text-[#137333] font-medium">
                  Select
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleDemoBypass(2091)}
                className="flex items-center justify-between p-3 rounded-xl bg-[#F8F9FA] hover:bg-[#F2F2F2] border border-[#E5E5E5] text-left transition-colors"
              >
                <div>
                  <span className="text-sm font-semibold text-[#0F0F0F]">
                    2091 — Delhi Tech University
                  </span>
                  <p className="text-xs text-[#606060]">
                    AISHE U-0097 • Signer: 0x4B08...D2dB
                  </p>
                </div>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#E6F4EA] text-[#137333] font-medium">
                  Select
                </span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Authenticated Portal Dashboard */
        <div className="space-y-6">
          {portalNotice && (
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900">
              <span>{portalNotice}</span>
              <button
                type="button"
                onClick={() => setPortalNotice(null)}
                className="text-xs font-semibold underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}
          {/* Institutional Stats Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-white border border-[#E5E5E5] hover:border-[#D0D0D0] hover:shadow-xs hover:-translate-y-0.5 transition-all duration-200">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#606060] font-medium">
                  Active University
                </span>
                <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Building2 className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-base font-bold text-[#0F0F0F] mt-1 truncate">
                {activeUniversity.name}
              </p>
              <span className="text-xs text-[#065FD4] font-medium">
                {activeUniversity.aisheCode}
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-[#E5E5E5] hover:border-[#CEEAD6] hover:shadow-xs hover:-translate-y-0.5 transition-all duration-200">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#606060] font-medium">
                  Total Anchored
                </span>
                <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <FileCheck className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-2xl font-bold text-[#0F0F0F] mt-1">
                {universityCerts.length}
              </p>
              <span className="text-xs text-[#137333] font-medium">
                {activeCount} Active • {revokedCount} Revoked
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-[#E5E5E5] hover:border-[#FEF7E0] hover:shadow-xs hover:-translate-y-0.5 transition-all duration-200">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#606060] font-medium">
                  Pending Registrar Approval
                </span>
                <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Clock className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-2xl font-bold text-[#0F0F0F] mt-1">
                {pendingCount}
              </p>
              <span className="text-xs text-[#B06000] font-medium">
                {pendingCount > 0 ? "Awaiting Sign-Off" : "Queue Empty"}
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-[#E5E5E5] hover:border-indigo-200 hover:shadow-xs hover:-translate-y-0.5 transition-all duration-200">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#606060] font-medium">
                  Institutional Signer
                </span>
                <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-xs font-mono text-[#0F0F0F] mt-1.5 break-all">
                {activeUniversity.authorizedSigner}
              </p>
              <span className="text-[11px] text-[#137333] font-medium">
                Authorized Ledger Signer
              </span>
            </div>
          </div>

          {/* TWO-PERSON GOVERNANCE ROLE SWITCHER BANNER */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 sm:p-5 rounded-2xl bg-white border border-[#E5E5E5] shadow-xs gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5] flex items-center justify-center text-[#0F0F0F] shrink-0">
                <ShieldCheck className="w-5 h-5 text-[#065FD4]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#0F0F0F]">
                    Two-Person Approval & Insider Fraud Prevention
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-50 text-[#065FD4] font-semibold border border-blue-200">
                    Dual Governance Active
                  </span>
                </div>
                <p className="text-xs text-[#606060] mt-0.5">
                  {staffRole === "CLERK" ? (
                    <span>
                      <strong className="text-[#0F0F0F]">Exam Clerk Mode:</strong> Records are staged to the Registrar Approval Queue to prevent single-person tampering.
                    </span>
                  ) : (
                    <span>
                      <strong className="text-[#065FD4]">Registrar / Dean Mode:</strong> Review, reject, or officially sign off and anchor pending student degrees onto the blockchain.
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* Server-Locked Session Role vs Isolated Demo Role Switcher */}
            {authSession ? (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="px-3 py-1.5 rounded-full bg-indigo-50 border border-indigo-200 text-xs text-indigo-800 font-semibold">
                  {authSession.email} • {authSession.role} (Server-Verified)
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] text-xs font-semibold text-[#0F172A] cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="inline-flex items-center p-1 rounded-full bg-[#F2F2F2] border border-[#E5E5E5] text-xs shrink-0 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => {
                    setStaffRole("CLERK");
                    setClerkNotice(null);
                    setRegistrarNotice(null);
                  }}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-semibold transition-all duration-150 active:scale-95 ${
                    staffRole === "CLERK"
                      ? "bg-[#0F0F0F] text-white shadow-xs"
                      : "text-[#606060] hover:text-[#0F0F0F] hover:bg-[#E5E5E5]"
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5 text-amber-400" />
                  <span>Exam Clerk (Demo)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStaffRole("REGISTRAR");
                    setClerkNotice(null);
                    setRegistrarNotice(null);
                  }}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-semibold transition-all duration-150 active:scale-95 ${
                    staffRole === "REGISTRAR"
                      ? "bg-[#065FD4] text-white shadow-xs"
                      : "text-[#606060] hover:text-[#0F0F0F] hover:bg-[#E5E5E5]"
                  }`}
                >
                  <Award className="w-3.5 h-3.5 text-white" />
                  <span>Registrar (Demo)</span>
                </button>
              </div>
            )}
          </div>

          {/* Feedback Banners */}
          {clerkNotice && (
            <div className="flex items-center justify-between p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-[#B06000] shadow-xs">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 shrink-0" />
                <span>{clerkNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStaffRole("REGISTRAR");
                  setActiveTab("queue");
                }}
                className="underline font-bold hover:text-[#0F0F0F] ml-3 shrink-0"
              >
                Switch to Registrar & View Queue →
              </button>
            </div>
          )}

          {registrarNotice && (
            <div className="flex items-center justify-between p-4 rounded-xl bg-[#E6F4EA] border border-[#CEEAD6] text-xs text-[#137333] shadow-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{registrarNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setRegistrarNotice(null)}
                className="underline font-semibold ml-3 shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Sub Navigation (YouTube Category Pills) */}
          <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E5E5] pb-3">
            <button
              type="button"
              onClick={() => setActiveTab("single")}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all duration-150 active:scale-95 ${
                activeTab === "single"
                  ? "bg-[#0F0F0F] text-white shadow-xs"
                  : "bg-[#F2F2F2] text-[#0F0F0F] hover:bg-[#E5E5E5]"
              }`}
            >
              <FileCheck className="w-4 h-4 text-emerald-500" />
              <span>Single Degree Issuance</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("bulk")}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all duration-150 active:scale-95 ${
                activeTab === "bulk"
                  ? "bg-[#0F0F0F] text-white shadow-xs"
                  : "bg-[#F2F2F2] text-[#0F0F0F] hover:bg-[#E5E5E5]"
              }`}
            >
              <FileSpreadsheet className="w-4 h-4 text-amber-500" />
              <span>Bulk Batch Issuance (CSV)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("queue")}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all duration-150 active:scale-95 ${
                activeTab === "queue"
                  ? "bg-[#0F0F0F] text-white shadow-xs"
                  : "bg-[#F2F2F2] text-[#0F0F0F] hover:bg-[#E5E5E5]"
              }`}
            >
              <Clock className="w-4 h-4 text-indigo-500" />
              <span>Pending Approval Queue</span>
              {pendingCount > 0 && (
                <span className="ml-1 px-2 py-0.5 rounded-full bg-[#B06000] text-white text-[10px] font-bold">
                  {pendingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("manage")}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all duration-150 active:scale-95 ${
                activeTab === "manage"
                  ? "bg-[#0F0F0F] text-white shadow-xs"
                  : "bg-[#F2F2F2] text-[#0F0F0F] hover:bg-[#E5E5E5]"
              }`}
            >
              <Layers className="w-4 h-4 text-blue-500" />
              <span>Registry Records & Revocation</span>
            </button>
          </div>

          {/* TAB 1: SINGLE DEGREE ISSUANCE */}
          {activeTab === "single" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 p-6 sm:p-8 rounded-2xl bg-white border border-[#E5E5E5] shadow-xs space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E5]">
                  <div>
                    <h3 className="text-base font-bold text-[#0F0F0F]">
                      {staffRole === "CLERK"
                        ? "Prepare & Stage Individual Degree (Exam Clerk)"
                        : "Issue & Anchor Individual Degree (Registrar / Dean)"}
                    </h3>
                    <p className="text-xs text-[#606060]">
                      {staffRole === "CLERK"
                        ? "Staged to the Registrar sign-off queue for anti-fraud validation."
                        : "Authorized institutional signature anchors directly to the public ledger."}
                    </p>
                  </div>
                  <span className="text-xs text-[#065FD4] font-medium font-mono">
                    {activeUniversity.aisheCode}
                  </span>
                </div>

                <form
                  onSubmit={
                    staffRole === "CLERK"
                      ? handleClerkSubmitSingle
                      : handleSingleIssue
                  }
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F0F0F] mb-1">
                        Student Full Name *
                      </label>
                      <input
                        type="text"
                        value={studentName}
                        onChange={(e) => setStudentName(e.target.value)}
                        placeholder="e.g. Siddharth Verma"
                        required
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#CCCCCC] text-[#0F0F0F] text-xs sm:text-sm focus:border-[#065FD4] focus:bg-white outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0F0F0F] mb-1">
                        Roll / Reg Number *
                      </label>
                      <input
                        type="text"
                        value={studentRoll}
                        onChange={(e) => setStudentRoll(e.target.value)}
                        placeholder="e.g. 2022-CSE-0914"
                        required
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#CCCCCC] text-[#0F0F0F] text-xs sm:text-sm focus:border-[#065FD4] focus:bg-white outline-none font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0F0F0F] mb-1">
                      Degree / Academic Program *
                    </label>
                    <input
                      type="text"
                      value={degree}
                      onChange={(e) => setDegree(e.target.value)}
                      placeholder="e.g. Bachelor of Technology in Computer Science & Engineering"
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#CCCCCC] text-[#0F0F0F] text-xs sm:text-sm focus:border-[#065FD4] focus:bg-white outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F0F0F] mb-1">
                        Graduation Year
                      </label>
                      <input
                        type="number"
                        value={graduationYear}
                        onChange={(e) =>
                          setGraduationYear(parseInt(e.target.value, 10))
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#CCCCCC] text-[#0F0F0F] text-xs sm:text-sm focus:border-[#065FD4] focus:bg-white outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0F0F0F] mb-1">
                        CGPA (Scale 10.00)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={cgpa}
                        onChange={(e) => setCgpa(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#CCCCCC] text-[#0F0F0F] text-xs sm:text-sm focus:border-[#065FD4] focus:bg-white outline-none font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0F0F0F] mb-1">
                        Honors / Division
                      </label>
                      <input
                        type="text"
                        value={honors}
                        onChange={(e) => setHonors(e.target.value)}
                        placeholder="e.g. First Class with Distinction"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#CCCCCC] text-[#0F0F0F] text-xs sm:text-sm focus:border-[#065FD4] focus:bg-white outline-none"
                      />
                    </div>
                  </div>

                  {/* Optional Encrypted IPFS CID Field */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label className="text-xs font-semibold text-[#0F0F0F] flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Encrypted IPFS Document CID (Optional)</span>
                      </label>
                      <label className="text-[11px] text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2.5 py-1 rounded-full font-semibold cursor-pointer">
                        {isUploadingIpfs
                          ? "Encrypting & Pinning..."
                          : "Encrypt & Pin PDF (AES-GCM)"}
                        <input
                          type="file"
                          accept=".pdf,image/png,image/jpeg"
                          className="hidden"
                          disabled={isUploadingIpfs}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) void handleEncryptedIpfsUpload(file);
                          }}
                        />
                      </label>
                    </div>
                    <input
                      type="text"
                      value={ipfsCid}
                      onChange={(e) => setIpfsCid(e.target.value)}
                      placeholder="Pinned IPFS CID (e.g. bafy...)"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#CCCCCC] text-[#0F0F0F] text-base md:text-xs font-mono focus:border-[#065FD4] focus:bg-white outline-none"
                    />
                    {localAesKeyNotice && (
                      <p className="text-[11px] font-mono text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 break-all">
                        {localAesKeyNotice}
                      </p>
                    )}
                  </div>

                  {staffRole === "CLERK" ? (
                    <button
                      type="submit"
                      className="w-full flex items-center justify-center gap-2 py-3 rounded-full bg-[#0F0F0F] hover:bg-[#272727] text-white text-sm font-semibold transition-all shadow-xs active:scale-95"
                    >
                      <Send className="w-4 h-4 text-amber-400" />
                      <span>Submit for Registrar Approval</span>
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={isIssuingSingle}
                      className="w-full flex items-center justify-center gap-2 py-3 rounded-full bg-[#0F0F0F] hover:bg-[#272727] text-white text-sm font-semibold transition-all shadow-xs disabled:opacity-50 active:scale-95"
                    >
                      {isIssuingSingle ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Anchoring to University Registry Ledger...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-4 h-4" />
                          <span>Anchor Degree to Official Registry</span>
                        </>
                      )}
                    </button>
                  )}
                </form>
              </div>

              {/* Right Side: Preview & Success Card */}
              <div className="lg:col-span-5 space-y-4">
                {singleSuccessCert ? (
                  <div className="p-6 rounded-2xl border border-[#CEEAD6] bg-[#E6F4EA]/40 space-y-4 shadow-xs">
                    <div className="flex items-center gap-2 text-[#137333] font-bold text-sm">
                      <CheckCircle2 className="w-5 h-5" />
                      <span>Degree Successfully Anchored!</span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-white border border-[#CEEAD6] space-y-1.5 text-xs font-mono">
                      <div>
                        <span className="text-[#606060]">Certificate ID:</span>{" "}
                        <span className="text-[#0F0F0F] font-bold">
                          {singleSuccessCert.id}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#606060]">Student:</span>{" "}
                        <span className="text-[#0F0F0F]">
                          {singleSuccessCert.studentName} (
                          {singleSuccessCert.studentRoll})
                        </span>
                      </div>
                      <div>
                        <span className="text-[#606060]">Fingerprint:</span>{" "}
                        <span className="text-[#137333] break-all text-[11px]">
                          {singleSuccessCert.digitalFingerprint}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#606060]">Signer:</span>{" "}
                        <span className="text-[#0F0F0F] break-all text-[11px]">
                          {singleSuccessCert.institutionalSigner}
                        </span>
                      </div>
                      {singleSuccessCert.ipfsCid && (
                        <div>
                          <span className="text-[#606060]">IPFS CID:</span>{" "}
                          <span className="text-[#065FD4] break-all text-[11px]">
                            {singleSuccessCert.ipfsCid}
                          </span>
                        </div>
                      )}
                      <div>
                        <span className="text-[#606060]">Block Anchored:</span>{" "}
                        <span className="text-[#0F0F0F]">
                          #{singleSuccessCert.blockNumber}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          generateCertificatePDF(singleSuccessCert, {
                            download: true,
                          })
                        }
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-full bg-[#137333] hover:bg-[#0e5c28] text-white text-xs font-semibold transition-colors shadow-xs"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Certified PDF</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-6 rounded-2xl bg-[#F8F9FA] border border-[#E5E5E5] space-y-3">
                    <span className="text-xs font-bold text-[#0F0F0F] uppercase tracking-wider block">
                      Live Ledger Preview
                    </span>
                    <p className="text-xs text-[#606060] leading-relaxed">
                      As credentials are created, client-side SubtleCrypto
                      computes the deterministic SHA-256 digital fingerprint
                      over the student payload before ledger transmission.
                    </p>
                    <div className="p-3 rounded-xl bg-white border border-[#E5E5E5] text-xs font-mono text-[#606060] space-y-1">
                      <div>Signer: {activeUniversity.authorizedSigner}</div>
                      <div>Accreditation: {activeUniversity.accreditation}</div>
                      <div>Format: CANONICAL-FILEOK-SHA256</div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: BULK BATCH ISSUANCE (CSV) */}
          {activeTab === "bulk" && (
            <div className="p-6 sm:p-8 rounded-2xl bg-white border border-[#E5E5E5] shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#E5E5E5] gap-4">
                <div>
                  <h3 className="text-base font-bold text-[#0F0F0F]">
                    {staffRole === "CLERK"
                      ? "Bulk Graduate Staging (Exam Clerk)"
                      : "Bulk Graduate Batch Anchoring (Registrar / Dean)"}
                  </h3>
                  <p className="text-xs text-[#606060]">
                    Upload a class CSV of graduates to compute individual digital
                    fingerprints and stage or anchor them in a single operation.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadSampleCSV}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F2F2F2] hover:bg-[#E5E5E5] text-[#0F0F0F] text-xs font-semibold transition-colors shrink-0 shadow-2xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Sample CSV Template</span>
                </button>
              </div>

              {/* Upload Drop Area */}
              <div
                onClick={() => csvInputRef.current?.click()}
                className="cursor-pointer border-2 border-dashed border-[#CCCCCC] hover:border-[#0F0F0F] rounded-2xl p-8 sm:p-10 text-center bg-[#F8F9FA] hover:bg-[#F2F2F2] transition-colors space-y-3"
              >
                <input
                  ref={csvInputRef}
                  type="file"
                  accept=".csv"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      handleCSVUpload(e.target.files[0]);
                    }
                  }}
                />

                <div className="w-12 h-12 rounded-full bg-white border border-[#E5E5E5] flex items-center justify-center text-[#0F0F0F] mx-auto shadow-xs">
                  <UploadCloud className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#0F0F0F]">
                    Drop Graduate CSV File Here or Click to Browse
                  </p>
                  <p className="text-xs text-[#606060] mt-1">
                    Accepts comma-separated format: StudentName, RollNumber,
                    Degree, GraduationYear, CGPA, Honors, IPFS_CID
                  </p>
                </div>

                {csvFile && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white text-[#0F0F0F] border border-[#E5E5E5] text-xs font-medium shadow-xs">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#065FD4]" />
                    <span>{csvFile.name}</span>
                  </span>
                )}
              </div>

              {/* Table Preview */}
              {parsedRows.length > 0 && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <span className="text-xs font-bold text-[#0F0F0F]">
                      Parsed Graduates ({parsedRows.length} Candidates)
                    </span>
                    {staffRole === "CLERK" ? (
                      <button
                        type="button"
                        onClick={handleClerkSubmitBatch}
                        className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0F0F0F] hover:bg-[#272727] text-white text-xs font-semibold transition-colors shadow-xs active:scale-95"
                      >
                        <Send className="w-4 h-4 text-amber-400" />
                        <span>Submit Batch for Registrar Approval ({parsedRows.length})</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleAnchorBatch}
                        disabled={isAnchoringBatch || batchSuccessCerts.length > 0}
                        className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0F0F0F] hover:bg-[#272727] disabled:opacity-50 text-white text-xs font-semibold transition-colors shadow-xs active:scale-95"
                      >
                        {isAnchoringBatch ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            <span>Anchoring Batch to Ledger...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Anchor Entire Batch ({parsedRows.length})</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  <div className="overflow-x-auto rounded-2xl border border-[#E5E5E5] bg-white shadow-xs">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F8F9FA] text-[#606060] font-semibold border-b border-[#E5E5E5]">
                        <tr>
                          <th className="py-3 px-4">#</th>
                          <th className="py-3 px-4">Student Name</th>
                          <th className="py-3 px-4">Roll Number</th>
                          <th className="py-3 px-4">Degree</th>
                          <th className="py-3 px-4">CGPA</th>
                          <th className="py-3 px-4">Computed Fingerprint</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E5E5] text-[#0F0F0F]">
                        {parsedRows.map((row, idx) => (
                          <tr key={idx} className="hover:bg-[#F8F9FA]">
                            <td className="py-2.5 px-4 text-[#606060]">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-4 font-semibold">
                              {row.studentName}
                            </td>
                            <td className="py-2.5 px-4 font-mono text-[#065FD4]">
                              {row.studentRoll}
                            </td>
                            <td className="py-2.5 px-4 text-[#606060]">
                              {row.degree}
                            </td>
                            <td className="py-2.5 px-4 font-bold text-[#0F0F0F]">
                              {row.cgpa.toFixed(2)}
                            </td>
                            <td className="py-2.5 px-4 font-mono text-[11px] text-[#137333]">
                              {row.fingerprint
                                ? `${row.fingerprint.slice(0, 14)}...`
                                : "Computing..."}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Batch Success Action Banner */}
              {batchSuccessCerts.length > 0 && (
                <div className="p-6 rounded-2xl border border-[#CEEAD6] bg-[#E6F4EA]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-[#137333] font-bold text-sm">
                      <CheckCircle2 className="w-5 h-5" />
                      <span>
                        Successfully Anchored {batchSuccessCerts.length} Degrees!
                      </span>
                    </div>
                    <p className="text-xs text-[#606060]">
                      All candidate digital fingerprints have been registered to{" "}
                      {activeUniversity.name}.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleBatchDownloadAllPDFs}
                    disabled={!!batchDownloadProgress}
                    className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#137333] hover:bg-[#0e5c28] text-white text-xs font-semibold transition-colors shadow-xs"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {batchDownloadProgress ||
                        `Download All (${batchSuccessCerts.length}) Stamped PDFs`}
                    </span>
                  </button>
                </div>
              )}

              {/* Server Batch Lifecycle & Audit History */}
              {authSession && (
                <div className="pt-6 border-t border-[#E5E5E5] grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <h4 className="text-sm font-bold text-[#0F0F0F]">
                      Batch Transaction Lifecycle ({serverBatches.length})
                    </h4>
                    {serverBatches.length === 0 ? (
                      <p className="text-xs text-[#606060] p-4 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5]">
                        No persisted issuance batches yet for this institution.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {serverBatches.map((b) => (
                          <div
                            key={b.id}
                            className="p-3 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5] flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-mono font-bold text-[#0F0F0F] truncate">
                                {b.id}
                              </div>
                              <div className="text-[11px] text-[#606060]">
                                {b.certificate_count} records • {b.proposer_email}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="px-2 py-0.5 rounded-full bg-white border border-[#E2E8F0] font-mono text-[10px] font-bold">
                                {b.status}
                              </span>
                              {(b.status === "SUBMITTING" || b.status === "FAILED") &&
                                b.tx_hash && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleReconcileBatch(b.id, b.tx_hash)
                                    }
                                    disabled={isReconcilingBatch === b.id}
                                    className="px-2.5 py-1 rounded-full bg-[#065FD4] text-white text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    {isReconcilingBatch === b.id
                                      ? "Checking..."
                                      : "Reconcile"}
                                  </button>
                                )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <h4 className="text-sm font-bold text-[#0F0F0F]">
                      Recent Institutional Audit Log ({auditLogs.length})
                    </h4>
                    {auditLogs.length === 0 ? (
                      <p className="text-xs text-[#606060] p-4 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5]">
                        No server audit entries recorded yet.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {auditLogs.map((log) => (
                          <div
                            key={log.id}
                            className="p-3 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5] text-xs flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-mono font-bold text-[#065FD4] text-[11px]">
                                {log.action}
                              </div>
                              <div className="text-[11px] text-[#606060] truncate">
                                {log.actor_email} • {log.record_ref}
                              </div>
                            </div>
                            <span className="text-[10px] text-[#64748B] shrink-0">
                              {new Date(log.created_at).toLocaleTimeString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <BottomSheet
                open={Boolean(rejectingItem)}
                onClose={() => setRejectingItem(null)}
                title="Reject Batch Submission"
              >
                {rejectingItem && (
                  <div className="space-y-4">
                    <p className="text-xs text-[#606060]">
                      Enter the official reason for rejecting request{" "}
                      <span className="font-mono font-bold text-[#0F0F0F]">
                        {rejectingItem.id}
                      </span>
                      .
                    </p>
                    <textarea
                      rows={3}
                      value={rejectReasonInput}
                      onChange={(e) => setRejectReasonInput(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#CCCCCC] text-[#0F0F0F] text-sm outline-none focus:border-[#065FD4]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setRejectingItem(null)}
                        className="min-h-[44px] px-4 py-2 rounded-full bg-[#F2F2F2] text-xs font-semibold text-[#0F0F0F]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleConfirmReject()}
                        className="min-h-[44px] px-4 py-2 rounded-full bg-[#C5221F] text-white text-xs font-semibold"
                      >
                        Confirm Rejection
                      </button>
                    </div>
                  </div>
                )}
              </BottomSheet>
            </div>
          )}

          {/* TAB 3: TWO-PERSON APPROVAL QUEUE */}
          {activeTab === "queue" && (
            <div className="p-6 sm:p-8 rounded-2xl bg-white border border-[#E5E5E5] shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#E5E5E5] gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#0F0F0F] flex items-center gap-2">
                    <Clock className="w-5 h-5 text-indigo-600" />
                    <span>Pending Registrar Sign-Off Queue</span>
                  </h3>
                  <p className="text-xs text-[#606060] mt-0.5">
                    Two-step anti-fraud validation. Exam Clerk prepares and stages
                    candidates; only authorized Registrar / Dean credentials can
                    anchor them on-chain.
                  </p>
                </div>
                <span className="text-xs px-3 py-1 rounded-full bg-[#F2F2F2] text-[#0F0F0F] font-semibold font-mono">
                  {pendingItemsForUni.length} Pending for {activeUniversity.shortName}
                </span>
              </div>

              {pendingQueue.length === 0 ? (
                <div className="text-center py-12 text-[#606060] space-y-2">
                  <CheckCircle className="w-10 h-10 text-[#137333] mx-auto opacity-70" />
                  <p className="text-sm font-semibold text-[#0F0F0F]">
                    Approval Queue is Completely Clear!
                  </p>
                  <p className="text-xs">
                    No pending degree submissions are awaiting registrar approval.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {pendingQueue.map((item) => (
                    <div
                      key={item.id}
                      className={`p-5 rounded-2xl border transition-all duration-150 space-y-3 ${
                        item.status === "PENDING"
                          ? "bg-white border-[#E5E5E5] hover:border-[#CCCCCC] shadow-xs"
                          : item.status === "APPROVED"
                          ? "bg-[#E6F4EA]/30 border-[#CEEAD6]"
                          : "bg-[#FCE8E6]/30 border-[#FAD2CF]"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#E5E5E5]/60">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-xs font-bold text-[#0F0F0F]">
                            {item.id}
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#F2F2F2] text-[#0F0F0F] font-semibold">
                            {item.type === "SINGLE"
                              ? "Single Degree"
                              : `Batch (${item.batchRecords?.length || 0} Candidates)`}
                          </span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                              item.status === "PENDING"
                                ? "bg-[#FEF7E0] text-[#B06000]"
                                : item.status === "APPROVED"
                                ? "bg-[#E6F4EA] text-[#137333]"
                                : "bg-[#FCE8E6] text-[#C5221F]"
                            }`}
                          >
                            {item.status === "PENDING"
                              ? "Pending Registrar Approval"
                              : item.status === "APPROVED"
                              ? "Approved & Anchored"
                              : "Rejected"}
                          </span>
                        </div>

                        <span className="text-[11px] text-[#606060]">
                          Submitted: {new Date(item.submittedAt).toLocaleString()}
                        </span>
                      </div>

                      {/* Details Area */}
                      <div className="text-xs text-[#0F0F0F] space-y-1.5">
                        <div className="flex items-center gap-2 text-[#606060]">
                          <span>Prepared By:</span>
                          <span className="font-semibold text-[#0F0F0F]">
                            {item.preparedBy}
                          </span>
                          <span>•</span>
                          <span>University:</span>
                          <span className="font-semibold text-[#0F0F0F]">
                            {item.universityName}
                          </span>
                        </div>

                        {item.type === "SINGLE" && item.singleRecord && (
                          <div className="p-3 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5] grid grid-cols-1 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                            <div>
                              <span className="text-[#606060] block font-sans text-[10px]">
                                Candidate:
                              </span>
                              <strong className="text-[#0F0F0F]">
                                {item.singleRecord.studentName}
                              </strong>
                            </div>
                            <div>
                              <span className="text-[#606060] block font-sans text-[10px]">
                                Roll Number:
                              </span>
                              <span className="text-[#065FD4]">
                                {item.singleRecord.studentRoll}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#606060] block font-sans text-[10px]">
                                Program & CGPA:
                              </span>
                              <span>
                                {item.singleRecord.degree} (CGPA:{" "}
                                {item.singleRecord.cgpa.toFixed(2)})
                              </span>
                            </div>
                            <div>
                              <span className="text-[#606060] block font-sans text-[10px]">
                                IPFS CID:
                              </span>
                              <span className="truncate block text-[#606060]">
                                {item.singleRecord.ipfsCid || "Auto-assigned"}
                              </span>
                            </div>
                          </div>
                        )}

                        {item.type === "BATCH" && item.batchRecords && (
                          <div className="p-3 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5] space-y-1">
                            <span className="text-[11px] font-semibold text-[#0F0F0F] block">
                              Batch Candidates ({item.batchRecords.length} Students):
                            </span>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {item.batchRecords.map((cand, idx) => (
                                <span
                                  key={idx}
                                  className="px-2 py-0.5 rounded-md bg-white border border-[#E5E5E5] text-[10px] text-[#0F0F0F]"
                                >
                                  {cand.studentName} ({cand.studentRoll})
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {item.rejectionReason && (
                          <p className="text-xs text-[#C5221F] bg-[#FCE8E6] p-2 rounded-lg">
                            Rejection Note: {item.rejectionReason}
                          </p>
                        )}
                      </div>

                      {/* Actions */}
                      {item.status === "PENDING" && (
                        <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E5E5]/60">
                          {staffRole === "REGISTRAR" ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleApproveQueueItem(item)}
                                disabled={isProcessingApproval === item.id}
                                className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#137333] hover:bg-[#0e5c28] disabled:opacity-50 text-white text-xs font-semibold transition-all shadow-xs active:scale-95"
                              >
                                {isProcessingApproval === item.id ? (
                                  <>
                                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                    <span>Signing & Anchoring...</span>
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Approve & Anchor to Registry</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleRejectQueueItem(item)}
                                disabled={isProcessingApproval === item.id}
                                className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-[#FCE8E6] text-[#C5221F] border border-[#FAD2CF] text-xs font-semibold transition-all active:scale-95"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between w-full">
                              <span className="text-[11px] text-[#B06000] italic">
                                Exam Clerk View: Awaiting Registrar / Dean Sign-Off
                              </span>
                              <button
                                type="button"
                                onClick={() => setStaffRole("REGISTRAR")}
                                className="text-xs font-bold text-[#065FD4] hover:underline"
                              >
                                Switch to Registrar Mode to Sign Off →
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Server Batch Lifecycle & Audit History */}
              {authSession && (
                <div className="pt-6 border-t border-[#E5E5E5] grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <h4 className="text-sm font-bold text-[#0F0F0F]">
                      Batch Transaction Lifecycle ({serverBatches.length})
                    </h4>
                    {serverBatches.length === 0 ? (
                      <p className="text-xs text-[#606060] p-4 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5]">
                        No persisted issuance batches yet for this institution.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {serverBatches.map((b) => (
                          <div
                            key={b.id}
                            className="p-3 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5] flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-mono font-bold text-[#0F0F0F] truncate">
                                {b.id}
                              </div>
                              <div className="text-[11px] text-[#606060]">
                                {b.certificate_count} records • {b.proposer_email}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="px-2 py-0.5 rounded-full bg-white border border-[#E2E8F0] font-mono text-[10px] font-bold">
                                {b.status}
                              </span>
                              {(b.status === "SUBMITTING" || b.status === "FAILED") &&
                                b.tx_hash && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleReconcileBatch(b.id, b.tx_hash)
                                    }
                                    disabled={isReconcilingBatch === b.id}
                                    className="px-2.5 py-1 rounded-full bg-[#065FD4] text-white text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    {isReconcilingBatch === b.id
                                      ? "Checking..."
                                      : "Reconcile"}
                                  </button>
                                )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <h4 className="text-sm font-bold text-[#0F0F0F]">
                      Recent Institutional Audit Log ({auditLogs.length})
                    </h4>
                    {auditLogs.length === 0 ? (
                      <p className="text-xs text-[#606060] p-4 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5]">
                        No server audit entries recorded yet.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {auditLogs.map((log) => (
                          <div
                            key={log.id}
                            className="p-3 rounded-xl bg-[#F8F9FA] border border-[#E5E5E5] text-xs flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-mono font-bold text-[#065FD4] text-[11px]">
                                {log.action}
                              </div>
                              <div className="text-[11px] text-[#606060] truncate">
                                {log.actor_email} • {log.record_ref}
                              </div>
                            </div>
                            <span className="text-[10px] text-[#64748B] shrink-0">
                              {new Date(log.created_at).toLocaleTimeString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <BottomSheet
                open={Boolean(rejectingItem)}
                onClose={() => setRejectingItem(null)}
                title="Reject Batch Submission"
              >
                {rejectingItem && (
                  <div className="space-y-4">
                    <p className="text-xs text-[#606060]">
                      Enter the official reason for rejecting request{" "}
                      <span className="font-mono font-bold text-[#0F0F0F]">
                        {rejectingItem.id}
                      </span>
                      .
                    </p>
                    <textarea
                      rows={3}
                      value={rejectReasonInput}
                      onChange={(e) => setRejectReasonInput(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#CCCCCC] text-[#0F0F0F] text-sm outline-none focus:border-[#065FD4]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setRejectingItem(null)}
                        className="min-h-[44px] px-4 py-2 rounded-full bg-[#F2F2F2] text-xs font-semibold text-[#0F0F0F]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleConfirmReject()}
                        className="min-h-[44px] px-4 py-2 rounded-full bg-[#C5221F] text-white text-xs font-semibold"
                      >
                        Confirm Rejection
                      </button>
                    </div>
                  </div>
                )}
              </BottomSheet>
            </div>
          )}

          {/* TAB 4: REGISTRY RECORDS & REVOCATION */}
          {activeTab === "manage" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3.5 top-3 w-4 h-4 text-[#606060]" />
                  <input
                    type="text"
                    value={searchManage}
                    onChange={(e) => setSearchManage(e.target.value)}
                    placeholder="Search by student name, roll number, or ID..."
                    className="w-full pl-10 pr-4 py-2 min-h-[44px] rounded-full bg-[#F8F9FA] border border-[#CCCCCC] text-base md:text-sm text-[#0F0F0F] focus:border-[#065FD4] focus:bg-white outline-none"
                  />
                </div>

                <span className="text-xs text-[#606060]">
                  Showing {filteredCerts.length} of {universityCerts.length}{" "}
                  credentials
                </span>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E5E5E5] bg-white shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8F9FA] text-[#606060] font-semibold border-b border-[#E5E5E5]">
                    <tr>
                      <th className="py-3 px-2.5">Certificate ID</th>
                      <th className="py-3 px-2.5">Student</th>
                      <th className="py-3 px-2.5 hidden xl:table-cell">Degree</th>
                      <th className="py-3 px-2.5">CGPA</th>
                      <th className="py-3 px-2.5">Status</th>
                      <th className="py-3 px-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E5E5] text-[#0F0F0F]">
                    {paginatedCerts.map((cert) => (
                      <tr key={cert.id} className="hover:bg-[#F8F9FA]">
                        <td className="py-3 px-2.5 font-mono font-bold text-[#065FD4] whitespace-nowrap">
                          {cert.id}
                        </td>
                        <td className="py-3 px-2.5">
                          <div className="font-semibold text-[#0F0F0F]">{cert.studentName}</div>
                          <div className="font-mono text-[11px] text-[#606060]">{cert.studentRoll}</div>
                        </td>
                        <td className="py-3 px-2.5 text-[#606060] truncate max-w-[160px] hidden xl:table-cell">
                          {cert.degree}
                        </td>
                        <td className="py-3 px-2.5 font-bold text-[#0F0F0F] whitespace-nowrap">
                          {cert.cgpa.toFixed(2)}
                        </td>
                        <td className="py-3 px-2.5 whitespace-nowrap">
                          {cert.isValid ? (
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#E6F4EA] text-[#137333] font-semibold text-[11px]">
                              Valid
                            </span>
                          ) : (
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FEF7E0] text-[#B06000] font-semibold text-[11px]">
                              Revoked
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-2.5 text-right whitespace-nowrap">
                          {cert.isValid ? (
                            <button
                              type="button"
                              onClick={() => {
                                setRevokingCertId(cert.id);
                                setRevokeReason(
                                  `Senate Order #SO-${new Date().getFullYear()}/89 — Disciplinary action for academic integrity violation confirmed by Executive Council.`
                                );
                              }}
                              className="px-3 py-1.5 min-h-[36px] rounded-full bg-white hover:bg-[#FEF7E0] active:scale-95 text-[#B06000] border border-[#FEEFC3] font-semibold text-xs transition-all cursor-pointer"
                            >
                              Revoke
                            </button>
                          ) : (
                            <span className="text-[#606060] italic text-[11px]">
                              Revoked {new Date(cert.revocationDate || "").toLocaleDateString()}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filteredCerts.length > MANAGE_PAGE_SIZE && (
                <div className="flex items-center justify-between text-xs text-[#606060] pt-1">
                  <span>
                    Page {safeManagePage + 1} of {totalManagePages}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setManagePage(Math.max(0, safeManagePage - 1))}
                      disabled={safeManagePage === 0}
                      className="min-h-[36px] px-3 py-1 rounded-full border border-[#E5E5E5] bg-white hover:bg-[#F8F9FA] disabled:opacity-40 font-semibold"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setManagePage(
                          Math.min(totalManagePages - 1, safeManagePage + 1)
                        )
                      }
                      disabled={safeManagePage >= totalManagePages - 1}
                      className="min-h-[36px] px-3 py-1 rounded-full border border-[#E5E5E5] bg-white hover:bg-[#F8F9FA] disabled:opacity-40 font-semibold"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}

              {/* Revocation Bottom Sheet Drawer */}
              <BottomSheet
                open={Boolean(revokingCertId)}
                onClose={() => {
                  setRevokingCertId(null);
                  setRevokeReason("");
                }}
                title="Revoke Credential"
              >
                <div className="space-y-4">
                  <div className="flex items-center gap-3 pb-3 border-b border-[#E5E5E5]">
                    <div className="w-10 h-10 rounded-full bg-[#FEF7E0] flex items-center justify-center text-[#B06000]">
                      <Ban className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-base font-bold text-[#0F0F0F]">
                        Revoke Credential
                      </h4>
                      <p className="text-xs font-mono text-[#606060]">
                        {revokingCertId}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-[#606060] leading-relaxed">
                    Revocation permanently invalidates this academic degree on
                    the public ledger. Employers and verification portals will
                    immediately be warned of its revoked status.
                  </p>

                  <div>
                    <label className="block text-xs font-semibold text-[#0F0F0F] mb-1">
                      Official Senate Reference &amp; Disciplinary Reason *
                    </label>
                    <textarea
                      rows={3}
                      value={revokeReason}
                      onChange={(e) => setRevokeReason(e.target.value)}
                      placeholder="e.g. Senate Order #SO-2026/89 — Plagiarism in final year thesis"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#CCCCCC] text-[#0F0F0F] text-base md:text-xs focus:border-[#065FD4] focus:bg-white outline-none"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRevokingCertId(null);
                        setRevokeReason("");
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-full bg-[#F2F2F2] hover:bg-[#E5E5E5] active:scale-95 text-[#0F0F0F] text-xs font-semibold transition-all"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleExecuteRevoke}
                      disabled={isRevoking}
                      className="min-h-[44px] flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#B06000] hover:bg-[#924f00] active:scale-95 text-white text-xs font-semibold transition-all shadow-xs disabled:opacity-50"
                    >
                      {isRevoking ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Broadcasting Revocation...</span>
                        </>
                      ) : (
                        <>
                          <Ban className="w-3.5 h-3.5" />
                          <span>Confirm Official Revocation</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </BottomSheet>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
