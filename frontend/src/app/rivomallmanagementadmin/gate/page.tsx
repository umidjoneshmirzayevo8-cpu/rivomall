"use client";

import React, { Suspense, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, MessageCircle, ShieldCheck } from "lucide-react";
import { apiRequest, setAuthTokens } from "@/lib/api";
import { useAuth } from "@/store/AuthContext";
import { BrandLogo } from "@/components/ui/BrandLogo";
import type { User } from "@/types";

type Step = "otp" | "credentials";

function AdminGateForm() {
  const router = useRouter();
  const { applyAuthSession } = useAuth();

  const [step, setStep] = useState<Step>("otp");
  const [challengeId, setChallengeId] = useState("");
  const [gateToken, setGateToken] = useState("");
  const [code, setCode] = useState("");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [codeSent, setCodeSent] = useState(false);

  const sendCode = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<{ challenge_id: string; detail: string }>(
        "/auth/admin-gate/send-code/",
        { method: "POST", auth: false }
      );
      setChallengeId(res.challenge_id);
      setCodeSent(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Kod yuborib bo'lmadi. Telegram bot sozlamalarini tekshiring."
      );
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<{ gate_token: string; detail: string }>(
        "/auth/admin-gate/verify-code/",
        { method: "POST", auth: false, body: { challenge_id: challengeId, code } }
      );
      setGateToken(res.gate_token);
      setStep("credentials");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Noto'g'ri kod.");
    } finally {
      setLoading(false);
    }
  };

  const submitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<{ access: string; refresh: string; user: User }>(
        "/auth/admin-gate/login/",
        {
          method: "POST",
          auth: false,
          body: { gate_token: gateToken, login: login, password },
        }
      );
      applyAuthSession(res.access, res.refresh, res.user);
      router.push("/rivomallmanagementadmin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login yoki parol noto'g'ri.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 py-12">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="mb-8 flex flex-col items-center gap-3">
          <BrandLogo />
          <span className="text-xs font-semibold uppercase tracking-widest text-zinc-500">
            Boshqaruv paneli
          </span>
        </div>

        <div className="rounded-3xl border border-zinc-800 bg-zinc-900 p-8 shadow-2xl">
          {/* Step indicator */}
          <div className="mb-6 flex items-center gap-3">
            <div
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition ${
                step === "otp"
                  ? "bg-orange-500 text-white"
                  : "bg-zinc-700 text-zinc-400"
              }`}
            >
              {step === "credentials" ? "✓" : "1"}
            </div>
            <div className="h-px flex-1 bg-zinc-700" />
            <div
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition ${
                step === "credentials"
                  ? "bg-orange-500 text-white"
                  : "bg-zinc-700 text-zinc-500"
              }`}
            >
              2
            </div>
          </div>

          {/* OTP Step */}
          {step === "otp" && (
            <>
              <div className="mb-5 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-500/15 text-orange-400">
                  <MessageCircle className="h-6 w-6" />
                </div>
                <h1 className="text-lg font-bold text-white">Telegram tasdiqlash</h1>
                <p className="mt-1 text-sm text-zinc-400">
                  Telegram botga 6 xonali kod yuboriladi
                </p>
              </div>

              {!codeSent ? (
                <button
                  type="button"
                  onClick={sendCode}
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-orange-500/40 bg-orange-500/15 py-3 text-sm font-semibold text-orange-400 backdrop-blur-md transition hover:border-orange-500/70 hover:bg-orange-500/25 disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <MessageCircle className="h-4 w-4" />
                  )}
                  {loading ? "Yuklanmoqda..." : "Telegram botga kod yuborish"}
                </button>
              ) : (
                <form onSubmit={verifyCode} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                      6 xonali tasdiqlash kodi
                    </label>
                    <input
                      required
                      type="text"
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                      placeholder="000000"
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-3 text-center text-2xl font-bold tracking-[0.5em] text-white outline-none focus:border-orange-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading || code.length !== 6}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-orange-500/40 bg-orange-500/15 py-3 text-sm font-semibold text-orange-400 backdrop-blur-md transition hover:border-orange-500/70 hover:bg-orange-500/25 disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                    {loading ? "Tekshirilmoqda..." : "Kodni tasdiqlash"}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setChallengeId(""); setCodeSent(false); setCode(""); setError(""); }}
                    className="w-full text-center text-xs text-zinc-500 hover:text-zinc-300"
                  >
                    Qaytadan kod yuborish
                  </button>
                </form>
              )}
            </>
          )}

          {/* Credentials Step */}
          {step === "credentials" && (
            <>
              <div className="mb-5 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-500/15 text-orange-400">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <h1 className="text-lg font-bold text-white">Admin kirish</h1>
                <p className="mt-1 text-sm text-zinc-400">
                  Login va parolingizni kiriting
                </p>
              </div>

              <form onSubmit={submitLogin} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                    Login
                  </label>
                  <input
                    required
                    type="text"
                    value={login}
                    onChange={(e) => setLogin(e.target.value)}
                    placeholder="RivoMalluz yoki +998xxxxxxxxx"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                    Parol
                  </label>
                  <input
                    required
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-orange-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-orange-500/40 bg-orange-500/15 py-3 text-sm font-semibold text-orange-400 backdrop-blur-md transition hover:border-orange-500/70 hover:bg-orange-500/25 disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  {loading ? "Kirilmoqda..." : "Admin panelga kirish"}
                </button>
              </form>
            </>
          )}

          {/* Error message */}
          {error && (
            <div className="mt-4 rounded-xl border border-rose-800/60 bg-rose-950/40 px-4 py-3 text-sm text-rose-400">
              {error}
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-zinc-600">
          Bu sahifa faqat adminlar uchun
        </p>
      </div>
    </div>
  );
}

export default function AdminGatePage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-zinc-950 text-zinc-500 text-sm">Yuklanmoqda...</div>}>
      <AdminGateForm />
    </Suspense>
  );
}
