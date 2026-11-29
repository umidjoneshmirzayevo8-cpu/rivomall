"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { KeyRound, LogIn, Send } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/store/AuthContext";
import { useToast } from "@/store/ToastContext";
import type { User } from "@/types";

type LoginMode = "login" | "forgot-username" | "forgot-confirm";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");

  const { login, applyAuthSession } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<LoginMode>("login");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const [resetUsername, setResetUsername] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");

  const normalizedResetUsername = resetUsername.trim().replace(/^@+/, "");

  const navigateAfterLogin = (user: User) => {
    if (nextPath) {
      router.push(nextPath);
    } else if (user.role === "ADMIN" || user.role === "SUPERADMIN") {
      router.push("/rivomallmanagementadmin");
    } else if (user.role === "COURIER") {
      router.push("/courier");
    } else {
      router.push("/");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await login({ phone_number: phone, password });
      showToast(`Xush kelibsiz, ${user.full_name}!`, "success");
      navigateAfterLogin(user);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Telefon yoki parol noto‘g‘ri",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  const openForgotPassword = () => {
    const trimmed = phone.trim();
    if (trimmed && !trimmed.startsWith("+") && !/^\d+$/.test(trimmed)) {
      setResetUsername(trimmed);
    }
    setMode("forgot-username");
  };

  const handleSendResetCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!normalizedResetUsername) {
      showToast("Telegram username kiriting", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{
        challenge_id: string;
        telegram_username: string;
        detail: string;
      }>("/auth/password-reset/send-code/", {
        method: "POST",
        auth: false,
        body: { telegram_username: normalizedResetUsername },
      });
      setChallengeId(res.challenge_id);
      setResetUsername(res.telegram_username);
      setMode("forgot-confirm");
      showToast(res.detail, "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Kod yuborishda xatolik yuz berdi",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== newPasswordConfirm) {
      showToast("Parollar bir-biriga mos emas", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{
        access: string;
        refresh: string;
        user: User;
      }>("/auth/password-reset/confirm/", {
        method: "POST",
        auth: false,
        body: {
          challenge_id: challengeId,
          code: resetCode,
          new_password: newPassword,
          new_password_confirm: newPasswordConfirm,
        },
      });
      applyAuthSession(res.access, res.refresh, res.user);
      showToast(`Parol yangilandi! Xush kelibsiz, ${res.user.full_name}!`, "success");
      navigateAfterLogin(res.user);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Parolni tiklashda xatolik",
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
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-orange-600 dark:bg-orange-950/60 dark:text-orange-400">
            {mode === "login" ? (
              <LogIn className="h-6 w-6" />
            ) : mode === "forgot-username" ? (
              <Send className="h-6 w-6" />
            ) : (
              <KeyRound className="h-6 w-6" />
            )}
          </div>
          <h1 className="mt-4 text-2xl font-bold text-zinc-900 dark:text-white">
            {mode === "login" ? "Hisobga kirish" : "Parolni tiklash"}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            {mode === "login" &&
              "Login, telefon raqami yoki Telegram username va parolingizni kiriting"}
            {mode === "forgot-username" &&
              "Telegram username kiriting — 6 xonali tasdiqlash kodi yuboriladi"}
            {mode === "forgot-confirm" &&
              `@${normalizedResetUsername} ga yuborilgan kod va yangi parolni kiriting`}
          </p>
        </div>

        {mode === "login" && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Login, telefon raqami yoki @username
              </label>
              <input
                required
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="kuryer1, +998901234567 yoki @username"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Parol
                </label>
                <button
                  type="button"
                  onClick={openForgotPassword}
                  className="text-xs font-semibold text-orange-600 hover:underline dark:text-orange-400"
                >
                  Parolni unutdim
                </button>
              </div>
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl border border-orange-500/45 bg-orange-500/15 py-3 text-sm font-semibold text-orange-600 shadow-glow backdrop-blur-md transition hover:border-orange-500/75 hover:bg-orange-500/25 disabled:opacity-50 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25"
            >
              {loading ? "Kirilmoqda..." : "Kirish"}
            </button>
          </form>
        )}

        {mode === "forgot-username" && (
          <form onSubmit={handleSendResetCode} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Telegram username *
              </label>
              <input
                required
                type="text"
                value={resetUsername}
                onChange={(e) => setResetUsername(e.target.value)}
                placeholder="@username"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl border border-orange-500/45 bg-orange-500/15 py-3 text-sm font-semibold text-orange-600 shadow-glow backdrop-blur-md transition hover:border-orange-500/75 hover:bg-orange-500/25 disabled:opacity-50 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25"
            >
              {loading ? "Kod yuborilmoqda..." : "6 xonali kod yuborish"}
            </button>

            <button
              type="button"
              onClick={() => setMode("login")}
              className="w-full text-center text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            >
              ← Kirishga qaytish
            </button>
          </form>
        )}

        {mode === "forgot-confirm" && (
          <form onSubmit={handleConfirmReset} className="space-y-4">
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
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-center text-2xl font-bold tracking-[0.5em] outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Yangi parol (kamida 8 belgi) *
              </label>
              <input
                required
                minLength={8}
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Yangi parolni tasdiqlang *
              </label>
              <input
                required
                minLength={8}
                type="password"
                value={newPasswordConfirm}
                onChange={(e) => setNewPasswordConfirm(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            <button
              type="submit"
              disabled={loading || resetCode.length !== 6}
              className="w-full rounded-xl border border-orange-500/45 bg-orange-500/15 py-3 text-sm font-semibold text-orange-600 shadow-glow backdrop-blur-md transition hover:border-orange-500/75 hover:bg-orange-500/25 disabled:opacity-50 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25"
            >
              {loading ? "Saqlanmoqda..." : "Parolni yangilash va kirish"}
            </button>

            <div className="flex items-center justify-between text-xs text-zinc-500">
              <button
                type="button"
                onClick={() => {
                  setResetCode("");
                  setMode("forgot-username");
                }}
                className="hover:text-zinc-900 dark:hover:text-white"
              >
                ← Username o‘zgartirish
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleSendResetCode()}
                className="font-semibold text-orange-500 hover:underline"
              >
                Qayta kod yuborish
              </button>
            </div>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-zinc-500">
          Hisobingiz yo‘qmi?{" "}
          <Link
            href="/register"
            className="font-semibold text-orange-600 hover:underline dark:text-orange-400"
          >
            Ro‘yxatdan o‘tish
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center">Yuklanmoqda...</div>}>
      <LoginForm />
    </Suspense>
  );
}
