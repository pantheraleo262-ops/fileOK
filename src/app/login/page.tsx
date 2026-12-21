"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Lock,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  LogOut,
  FileSearch,
  Sparkles,
  UserCheck,
  Building2,
} from "lucide-react";

interface StaffSession {
  memberId: string;
  institutionId: string;
  institutionName: string;
  universityCode: number;
  email: string;
  displayName: string;
  role: "CLERK" | "REGISTRAR" | "ADMIN";
}

export default function StaffLoginPage() {
  const [institutionCode, setInstitutionCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoadingSession, setIsLoadingSession] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dbUnconfigured, setDbUnconfigured] = useState(false);
  const [session, setSession] = useState<StaffSession | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/institution/auth", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = await res.json();
        return data?.authenticated ? (data.session as StaffSession) : null;
      })
      .then((found) => {
        if (active && found) setSession(found);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoadingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setDbUnconfigured(false);

    if (!institutionCode.trim() || !email.trim() || !password) {
      setErrorMsg(
        "Institution code, staff email, and staff password are all required."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/institution/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: institutionCode.trim(),
          email: email.trim(),
          password,
        }),
      });
      const data = await res.json();
      if (res.status === 503 && data?.code === "DB_UNCONFIGURED") {
        setDbUnconfigured(true);
        setErrorMsg(
          data.message ||
            "Institutional authentication requires configured server PostgreSQL credentials."
        );
        return;
      }
      if (!res.ok || !data?.authorized) {
        setErrorMsg(
          data?.message ||
            "Invalid institution code or staff credentials. Check with your registrar administrator."
        );
        return;
      }
      setSession(data.session as StaffSession);
      setPassword("");
    } catch {
      setErrorMsg(
        "Unable to reach the authentication endpoint. Please retry shortly."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/institution/auth", { method: "DELETE" });
    } catch {
      // Ignore network failures on sign-out
    }
    setSession(null);
  };

  return (
    <div className="min-h-[100dvh] bg-[#F8FAFC] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
            </div>
            <span className="text-xl font-bold tracking-tight text-[#0F172A]">
              FileOk
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              href="/solutions"
              className="hidden sm:inline-flex px-3.5 py-1.5 rounded-full text-sm font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors"
            >
              Enterprise Solutions
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Public Verifier</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Zero-Trust Security Architecture Summary */}
        <section className="lg:col-span-5 space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-700">
            <Lock className="w-3.5 h-3.5" />
            <span>Authenticated Institution Access</span>
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-[#0F172A] leading-tight">
            Institutional Staff Sign-In
          </h1>

          <p className="text-sm text-[#475569] leading-relaxed">
            Credential issuance, Merkle batch proposals, Two-Person Registrar
            approvals, and revocations are strictly isolated behind server-signed
            sessions. Public visitors and external evaluators cannot modify or
            issue records.
          </p>

          <div className="space-y-3 pt-1">
            <div className="p-4 rounded-2xl bg-white border border-[#E2E8F0] flex items-start gap-3">
              <UserCheck className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-xs font-bold text-[#0F172A]">
                  Separate Clerk &amp; Registrar Identities
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Staff roles (`CLERK`, `REGISTRAR`, `ADMIN`) are verified on
                  the server via scrypt-hashed credentials and HMAC-SHA256
                  HttpOnly cookies.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-[#E2E8F0] flex items-start gap-3">
              <Building2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-xs font-bold text-[#0F172A]">
                  Evaluating FileOk as a Recruiter or Partner?
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Zero admin login needed. Use our public read-only evaluation
                  tools instead:
                </p>
                <div className="flex flex-wrap gap-2 mt-2.5">
                  <Link
                    href="/?action=verify"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200 hover:bg-emerald-100"
                  >
                    <FileSearch className="w-3 h-3" />
                    <span>Public Verifier</span>
                  </Link>
                  <Link
                    href="/?action=tamper"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 text-xs font-semibold border border-amber-200 hover:bg-amber-100"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Tamper Lab</span>
                  </Link>
                  <Link
                    href="/solutions"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-200 hover:bg-slate-200"
                  >
                    <span>Book Enterprise Pilot</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Login Card or Active Session */}
        <section className="lg:col-span-7">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-6 sm:p-8">
            {isLoadingSession ? (
              <div className="py-12 flex flex-col items-center justify-center gap-3 text-sm text-[#64748B]">
                <RefreshCw className="w-5 h-5 animate-spin text-indigo-600" />
                <span>Checking active institutional session...</span>
              </div>
            ) : session ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-[#0F172A]">
                        Authenticated Staff Session
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        Verified HttpOnly HMAC session active
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-700">
                    {session.role}
                  </span>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <dt className="text-[#64748B]">Institution</dt>
                    <dd className="font-semibold text-[#0F172A] mt-0.5">
                      {session.institutionName} (#{session.universityCode})
                    </dd>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <dt className="text-[#64748B]">Staff Identity</dt>
                    <dd className="font-semibold text-[#0F172A] mt-0.5">
                      {session.displayName} ({session.email})
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <Link
                    href="/?action=institution"
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors"
                  >
                    <span>Open Institution Portal</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-sm font-semibold text-[#0F172A] cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="pb-4 border-b border-[#E2E8F0]">
                  <h2 className="text-lg font-bold text-[#0F172A]">
                    Sign In with Staff Credentials
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Protected by database-backed rate limiting and role-scoped
                    permissions.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="login-inst-code"
                    className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                  >
                    Institution Access Code or Identifier
                  </label>
                  <input
                    id="login-inst-code"
                    type="text"
                    autoComplete="organization"
                    value={institutionCode}
                    onChange={(e) => setInstitutionCode(e.target.value)}
                    placeholder="Issued by your institutional administrator"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:border-indigo-500 focus:bg-white text-sm font-mono text-[#0F172A] outline-none transition-all"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-staff-email"
                    className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                  >
                    Authorized Staff Email
                  </label>
                  <input
                    id="login-staff-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff@institution.edu"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:border-indigo-500 focus:bg-white text-sm text-[#0F172A] outline-none transition-all"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-staff-password"
                    className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                  >
                    Staff Password
                  </label>
                  <input
                    id="login-staff-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter staff password"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:border-indigo-500 focus:bg-white text-sm text-[#0F172A] outline-none transition-all"
                  />
                </div>

                {errorMsg && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 space-y-1.5">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                    {dbUnconfigured && (
                      <p className="text-[11px] text-red-600 pl-6">
                        Server admin action required: configure{" "}
                        <code>SUPABASE_URL</code>,{" "}
                        <code>SUPABASE_SERVICE_ROLE_KEY</code>, and{" "}
                        <code>AUTH_SESSION_SECRET</code>. Administrative access
                        never falls back to unauthenticated browser sessions.
                      </p>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white text-sm font-semibold transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Verifying Credentials...</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>Authenticate &amp; Sign In</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
