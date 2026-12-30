"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Target, User } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/store/AuthContext";
import { useToast } from "@/store/ToastContext";
import type { User as UserType } from "@/types";

export default function TargetologLoginPage() {
  const router = useRouter();
  const { isAuthenticated, isTargetolog, loading, applyAuthSession } = useAuth();
  const { showToast } = useToast();

  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && isAuthenticated && isTargetolog) {
      router.replace("/target");
    }
  }, [loading, isAuthenticated, isTargetolog, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        access: string;
        refresh: string;
        user: UserType;
      }>("/auth/target-gate/login/", {
        method: "POST",
        auth: false,
        body: { phone_number: login.trim(), password },
      });
      applyAuthSession(res.access, res.refresh, res.user);
      showToast("Targetolog paneliga xush kelibsiz!", "success");
      router.replace("/target");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Login yoki parol noto‘g‘ri",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 dark:bg-zinc-950">
      <div className="w-full max-w-md rounded-3xl border border-zinc-200/80 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-500 to-orange-500 text-white shadow-sm">
            <Target className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-zinc-900 dark:text-white">
            Targetolog Paneli
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Admin bergan login va parol bilan kiring
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-500">
              Login yoki telefon raqam
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                required
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                placeholder="target1 yoki +998..."
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-pink-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-500">
              Parol
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-pink-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-pink-600 to-orange-500 py-3 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Kirish
          </button>
        </form>
      </div>
    </div>
  );
}
