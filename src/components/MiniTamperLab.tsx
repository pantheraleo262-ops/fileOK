"use client";

import React, { useState, useEffect, useCallback } from "react";
import { CheckCircle, XCircle, Fingerprint, Pencil } from "lucide-react";

export const MiniTamperLab: React.FC = () => {
  const originalCgpa = "8.85";
  const originalPayload = JSON.stringify({
    name: "Rahul Sharma",
    roll: "2022-CSE-0482",
    cgpa: originalCgpa,
    degree: "B.Tech Computer Science",
  });

  const [cgpaValue, setCgpaValue] = useState(originalCgpa);
  const [originalHash, setOriginalHash] = useState("");
  const [currentHash, setCurrentHash] = useState("");

  const computeHash = useCallback(async (text: string): Promise<string> => {
    if (typeof window === "undefined" || !window.crypto?.subtle) return "0x" + "0".repeat(64);
    const encoder = new TextEncoder();
    const data = encoder.encode(text);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return "0x" + hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }, []);

  useEffect(() => {
    computeHash(originalPayload).then(setOriginalHash);
  }, [computeHash, originalPayload]);

  useEffect(() => {
    const payload = JSON.stringify({
      name: "Rahul Sharma",
      roll: "2022-CSE-0482",
      cgpa: cgpaValue,
      degree: "B.Tech Computer Science",
    });
    computeHash(payload).then(setCurrentHash);
  }, [cgpaValue, computeHash]);

  const isTampered = cgpaValue !== originalCgpa;

  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 hover-lift">
      <div className="flex items-center gap-3 mb-5">
        <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center">
          <Fingerprint className="w-5 h-5 text-amber-600" />
        </div>
        <div>
          <h3 className="font-semibold text-[#0F172A]">Interactive Tamper Lab</h3>
          <p className="text-sm text-[#64748B]">Edit the CGPA and watch the hash break</p>
        </div>
      </div>

      <div className="flex items-center gap-3 mb-4 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
        <span className="text-sm text-[#64748B] font-medium">CGPA:</span>
        <input
          type="text"
          value={cgpaValue}
          onChange={(e) => setCgpaValue(e.target.value)}
          className="w-20 px-2 py-1 text-sm font-mono rounded-lg border border-[#E2E8F0] focus:border-amber-400 focus:ring-2 focus:ring-amber-100 outline-none transition-all bg-white"
        />
        <Pencil className="w-3.5 h-3.5 text-[#94A3B8]" />
        {isTampered && (
          <button onClick={() => setCgpaValue(originalCgpa)} className="text-xs text-emerald-600 hover:text-emerald-700 font-medium ml-auto">
            Reset
          </button>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-2">
          {isTampered ? (
            <XCircle className="w-4 h-4 text-red-500 shrink-0" />
          ) : (
            <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
          )}
          <span className={`text-xs font-semibold ${isTampered ? "text-red-600" : "text-emerald-600"}`}>
            {isTampered ? "HASH MISMATCH — Tampering Detected!" : "Hash Matches — Authentic"}
          </span>
        </div>
        <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-xs break-all leading-relaxed">
          {currentHash && originalHash
            ? currentHash.split("").map((char, i) => (
                <span key={i} className={char !== originalHash[i] ? "text-red-500 font-bold" : "text-emerald-600"}>
                  {char}
                </span>
              ))
            : currentHash}
        </div>
      </div>

      <p className="mt-3 text-xs text-[#94A3B8]">
        Try changing 8.85 → 9.50. Even a tiny edit transforms the entire 256-bit fingerprint.
      </p>
    </div>
  );
};
