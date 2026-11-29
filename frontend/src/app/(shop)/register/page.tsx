"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Send,
  UserPlus,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/store/AuthContext";
import { useToast } from "@/store/ToastContext";
import type { User } from "@/types";

type RegisterStep = "username" | "code" | "details";

export default function RegisterPage() {
  const router = useRouter();
  const { applyAuthSession } = useAuth();
  const { showToast } = useToast();

  const [step, setStep] = useState<RegisterStep>("username");
  const [telegramUsername, setTelegramUsername] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [verificationToken, setVerificationToken] = useState("");
  const [code, setCode] = useState("");
  const [botHintUrl, setBotHintUrl] = useState("https://t.me/rivomal_bot");

  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  const normalizedUsername = telegramUsername.trim().replace(/^@+/, "");

  const handleSendCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!normalizedUsername) {
      showToast("Telegram username kiriting", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{
        challenge_id: string;
        telegram_username: string;
        detail: string;
      }>("/auth/register/send-code/", {
        method: "POST",
        auth: false,
        body: { telegram_username: normalizedUsername },
      });
      setChallengeId(res.challenge_id);
      setTelegramUsername(res.telegram_username);
      setStep("code");
      showToast(res.detail, "success");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Kod yuborishda xatolik yuz berdi";
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiRequest<{
        verification_token: string;
        telegram_username: string;
        detail: string;
      }>("/auth/register/verify-code/", {
        method: "POST",
        auth: false,
        body: { challenge_id: challengeId, code },
      });
      setVerificationToken(res.verification_token);
      setTelegramUsername(res.telegram_username);
      setStep("details");
      showToast(res.detail, "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Tasdiqlash kodi noto‘g‘ri",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiRequest<{
        access: string;
        refresh: string;
        user: User;
      }>("/auth/register/complete/", {
        method: "POST",
        auth: false,
        body: {
          verification_token: verificationToken,
          full_name: fullName,
          password,
          password_confirm: passwordConfirm,
        },
      });
      applyAuthSession(res.access, res.refresh, res.user);
      showToast(`Ro‘yxatdan o‘tdingiz, ${res.user.full_name}!`, "success");
      router.push("/");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Ro‘yxatdan o‘tishda xatolik",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md items-center px-4 py-12">
      <div className="w-full rounded-3xl border border-zinc-200/80 bg-white p-8 shadow-soft dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-500/15 text-orange-500 dark:text-orange-400">
            {step === "username" ? (
              <Send className="h-6 w-6" />
            ) : step === "code" ? (
              <KeyRound className="h-6 w-6" />
            ) : (
              <UserPlus className="h-6 w-6" />
            )}
          </div>
          <h1 className="mt-4 text-2xl font-bold text-zinc-900 dark:text-white">
            Ro‘yxatdan o‘tish
          </h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            {step === "username" &&
              "Telegram username kiriting — 6 xonali tasdiqlash kodi yuboriladi"}
            {step === "code" &&
              `@${normalizedUsername} ga yuborilgan 6 xonali kodni kiriting`}
            {step === "details" &&
              "Telegram ulandi! Endi ism-familiya va hisob ma’lumotlarini kiriting"}
          </p>
        </div>

        {/* Step Indicator */}
        <div className="mb-6 flex items-center gap-2">
          {(["username", "code", "details"] as RegisterStep[]).map((s, idx) => {
            const currentIdx = ["username", "code", "details"].indexOf(step);
            const active = idx === currentIdx;
            const done = idx < currentIdx;
            return (
              <React.Fragment key={s}>
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${
                    active
                      ? "bg-orange-500 text-white"
                      : done
                        ? "bg-emerald-500/20 text-emerald-500"
                        : "bg-zinc-200 text-zinc-500 dark:bg-zinc-800"
                  }`}
                >
                  {done ? "✓" : idx + 1}
                </div>
                {idx < 2 && (
                  <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {step === "username" && (
          <form onSubmit={handleSendCode} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Telegram username *
              </label>
              <input
                required
                value={telegramUsername}
                onChange={(e) => setTelegramUsername(e.target.value)}
                placeholder="@username"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-3 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
              Kod kelishi uchun avval Telegram botimizga{" "}
              <a
                href={botHintUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setBotHintUrl("https://t.me/rivomal_bot")}
                className="inline-flex items-center gap-1 font-semibold text-orange-500 hover:underline"
              >
                @rivomal_bot <ExternalLink className="h-3 w-3" />
              </a>{" "}
              kirib <b>/start</b> tugmasini bosing.
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl border border-orange-500/45 bg-orange-500/15 py-3 text-sm font-semibold text-orange-600 backdrop-blur-md transition hover:border-orange-500/75 hover:bg-orange-500/25 disabled:opacity-50 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25"
            >
              {loading ? "Kod yuborilmoqda..." : "6 xonali kod yuborish"}
            </button>
          </form>
        )}

        {step === "code" && (
          <form onSubmit={handleVerifyCode} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Telegramdan kelgan 6 xonali kod *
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
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-center text-2xl font-bold tracking-[0.5em] outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            <button
              type="submit"
              disabled={loading || code.length !== 6}
              className="w-full rounded-xl border border-orange-500/45 bg-orange-500/15 py-3 text-sm font-semibold text-orange-600 backdrop-blur-md transition hover:border-orange-500/75 hover:bg-orange-500/25 disabled:opacity-50 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25"
            >
              {loading ? "Tekshirilmoqda..." : "Kodni tasdiqlash"}
            </button>

            <div className="flex items-center justify-between text-xs text-zinc-500">
              <button
                type="button"
                onClick={() => {
                  setCode("");
                  setStep("username");
                }}
                className="hover:text-zinc-900 dark:hover:text-white"
              >
                ← Username o‘zgartirish
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleSendCode()}
                className="font-semibold text-orange-500 hover:underline"
              >
                Qayta kod yuborish
              </button>
            </div>
          </form>
        )}

        {step === "details" && (
          <form onSubmit={handleComplete} className="space-y-4">
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>@{normalizedUsername} Telegram hisobingiz ulandi</span>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Ism-familiya *
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Azizbek Karimov"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Parol (kamida 8 belgi) *
              </label>
              <input
                required
                minLength={8}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Parolni tasdiqlang *
              </label>
              <input
                required
                minLength={8}
                type="password"
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl border border-orange-500/45 bg-orange-500/15 py-3 text-sm font-semibold text-orange-600 backdrop-blur-md transition hover:border-orange-500/75 hover:bg-orange-500/25 disabled:opacity-50 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25"
            >
              {loading ? "Yaratilmoqda..." : "Ro‘yxatdan o‘tish"}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-zinc-500">
          Allaqachon ro‘yxatdan o‘tganmisiz?{" "}
          <Link
            href="/login"
            className="font-semibold text-orange-600 hover:underline dark:text-orange-400"
          >
            Kirish
          </Link>
        </p>
      </div>
    </div>
  );
}
