"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Headset,
  KeyRound,
  Loader2,
  LogIn,
  MessageCircle,
  Target,
  Truck,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/store/AuthContext";
import { BrandLogo } from "@/components/ui/BrandLogo";
import type { User } from "@/types";

type StaffGateRole = "OPERATOR" | "COURIER" | "TARGETOLOG";
type GateStep = "credentials" | "otp";

interface StaffGateLoginProps {
  role: StaffGateRole;
  badge: string;
  title: string;
  subtitle: string;
  loginPlaceholder: string;
  footerText: string;
  requestCodeEndpoint: string;
  verifyCodeEndpoint: string;
  redirectTo: string;
  accent?: "indigo" | "emerald" | "pink";
}

export function StaffGateLogin({
  role,
  badge,
  title,
  subtitle,
  loginPlaceholder,
  footerText,
  requestCodeEndpoint,
  verifyCodeEndpoint,
  redirectTo,
  accent = "indigo",
}: StaffGateLoginProps) {
  const router = useRouter();
  const { user, applyAuthSession, isAuthenticated, loading: authLoading } = useAuth();

  const [step, setStep] = useState<GateStep>("credentials");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [telegramUsername, setTelegramUsername] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!authLoading && isAuthenticated && user?.role === role) {
      router.replace(redirectTo);
    }
  }, [authLoading, isAuthenticated, user, role, redirectTo, router]);

  const accentStyles = {
    emerald: {
      badge: "text-emerald-400",
      iconBox: "bg-emerald-500/15 text-emerald-400",
      stepActive: "bg-emerald-500 text-white",
      inputFocus: "focus:border-emerald-500",
      submitBtn:
        "border-emerald-500/40 bg-emerald-500/15 text-emerald-400 hover:border-emerald-500/70 hover:bg-emerald-500/25",
    },
    pink: {
      badge: "text-pink-400",
      iconBox: "bg-pink-500/15 text-pink-400",
      stepActive: "bg-pink-500 text-white",
      inputFocus: "focus:border-pink-500",
      submitBtn:
        "border-pink-500/40 bg-pink-500/15 text-pink-300 hover:border-pink-500/70 hover:bg-pink-500/25",
    },
    indigo: {
      badge: "text-indigo-400",
      iconBox: "bg-indigo-500/15 text-indigo-400",
      stepActive: "bg-indigo-500 text-white",
      inputFocus: "focus:border-indigo-500",
      submitBtn:
        "border-indigo-500/40 bg-indigo-500/15 text-indigo-300 hover:border-indigo-500/70 hover:bg-indigo-500/25",
    },
  }[accent];
  const badgeTextCls = accentStyles.badge;
  const iconBoxCls = accentStyles.iconBox;
  const stepActiveCls = accentStyles.stepActive;
  const inputFocusCls = accentStyles.inputFocus;
  const submitBtnCls = accentStyles.submitBtn;

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<{
        challenge_id: string;
        telegram_username?: string;
        detail: string;
      }>(requestCodeEndpoint, {
        method: "POST",
        auth: false,
        body: { login, password },
      });
      setChallengeId(res.challenge_id);
      setTelegramUsername(res.telegram_username || "");
      setCode("");
      setStep("otp");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Login yoki parol noto‘g‘ri."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<{
        access: string;
        refresh: string;
        user: User;
      }>(verifyCodeEndpoint, {
        method: "POST",
        auth: false,
        body: { challenge_id: challengeId, code },
      });
      applyAuthSession(res.access, res.refresh, res.user);
      router.push(redirectTo);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Tasdiqlash kodi noto‘g‘ri."
      );
    } finally {
      setLoading(false);
    }
  };

  const RoleIcon =
    role === "COURIER" ? Truck : role === "TARGETOLOG" ? Target : Headset;

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3">
          <BrandLogo />
          <span className={`text-xs font-semibold uppercase tracking-widest ${badgeTextCls}`}>
            {badge}
          </span>
        </div>

        <div className="rounded-3xl border border-zinc-800 bg-zinc-900 p-7 shadow-2xl sm:p-8">
          {/* 2-Step Indicator */}
          <div className="mb-6 flex items-center gap-3">
            <div
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition ${
                step === "credentials"
                  ? stepActiveCls
                  : "bg-zinc-700 text-zinc-300"
              }`}
            >
              {step === "otp" ? "✓" : "1"}
            </div>
            <div className="h-px flex-1 bg-zinc-700" />
            <div
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition ${
                step === "otp" ? stepActiveCls : "bg-zinc-800 text-zinc-500"
              }`}
            >
              2
            </div>
          </div>

          {step === "credentials" ? (
            <>
              <div className="mb-6 text-center">
                <div className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl ${iconBoxCls}`}>
                  <RoleIcon className="h-6 w-6" />
                </div>
                <h1 className="text-lg font-bold text-white">{title}</h1>
                <p className="mt-1 text-sm text-zinc-400">{subtitle}</p>
              </div>

              <form onSubmit={handleRequestCode} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                    Login
                  </label>
                  <input
                    required
                    type="text"
                    value={login}
                    onChange={(e) => setLogin(e.target.value)}
                    placeholder={loginPlaceholder}
                    className={`w-full rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2.5 text-sm text-white outline-none ${inputFocusCls}`}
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
                    className={`w-full rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2.5 text-sm text-white outline-none ${inputFocusCls}`}
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className={`flex w-full items-center justify-center gap-2 rounded-xl border py-3 text-sm font-semibold backdrop-blur-md transition disabled:opacity-50 ${submitBtnCls}`}
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LogIn className="h-4 w-4" />
                  )}
                  {loading ? "Tekshirilmoqda..." : "Telegramga kod olish"}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="mb-6 text-center">
                <div className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl ${iconBoxCls}`}>
                  <MessageCircle className="h-6 w-6" />
                </div>
                <h1 className="text-lg font-bold text-white">
                  Telegram tasdiqlash
                </h1>
                <p className="mt-1 text-sm text-zinc-400">
                  {telegramUsername
                    ? `@${telegramUsername} Telegram hisobingizga 6 xonali kod yuborildi`
                    : "Telegram hisobingizga 6 xonali tasdiqlash kodi yuborildi"}
                </p>
              </div>

              <form onSubmit={handleVerifyCode} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                    6 xonali tasdiqlash kodi
                  </label>
                  <input
                    required
                    autoFocus
                    type="text"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="000000"
                    className={`w-full rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-3 text-center text-2xl font-bold tracking-[0.5em] text-white outline-none ${inputFocusCls}`}
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || code.length !== 6}
                  className={`flex w-full items-center justify-center gap-2 rounded-xl border py-3 text-sm font-semibold backdrop-blur-md transition disabled:opacity-50 ${submitBtnCls}`}
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <KeyRound className="h-4 w-4" />
                  )}
                  {loading ? "Tekshirilmoqda..." : "Kodni tasdiqlab kirish"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStep("credentials");
                    setChallengeId("");
                    setCode("");
                    setError("");
                  }}
                  className="flex w-full items-center justify-center gap-1.5 pt-1 text-xs text-zinc-400 hover:text-zinc-200"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Orqaga (qaytadan kod so‘rash)
                </button>
              </form>
            </>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-rose-800/60 bg-rose-950/40 px-4 py-3 text-sm text-rose-400">
              {error}
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-zinc-600">{footerText}</p>
      </div>
    </div>
  );
}
