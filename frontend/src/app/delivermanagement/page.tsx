"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogIn, Truck } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/store/AuthContext";
import { BrandLogo } from "@/components/ui/BrandLogo";
import type { User } from "@/types";

export default function DeliverManagementLoginPage() {
  const router = useRouter();
  const { applyAuthSession, isAuthenticated, isCourier, loading: authLoading } = useAuth();

  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!authLoading && isAuthenticated && isCourier) {
      router.replace("/courier");
    }
  }, [authLoading, isAuthenticated, isCourier, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<{ access: string; refresh: string; user: User }>(
        "/auth/courier-login/",
        {
          method: "POST",
          auth: false,
          body: { login, password },
        }
      );
      applyAuthSession(res.access, res.refresh, res.user);
      router.push("/courier");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Login yoki parol noto‘g‘ri."
      );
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
          <span className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            Kuryer boshqaruv paneli
          </span>
        </div>

        <div className="rounded-3xl border border-zinc-800 bg-zinc-900 p-8 shadow-2xl">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
              <Truck className="h-6 w-6" />
            </div>
            <h1 className="text-lg font-bold text-white">Kuryer kirishi</h1>
            <p className="mt-1 text-sm text-zinc-400">
              Kuryer login va parolingizni kiriting
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                Login
              </label>
              <input
                required
                type="text"
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                placeholder="kuryer_login yoki +998xxxxxxxxx"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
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
                className="w-full rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 py-3 text-sm font-semibold text-emerald-400 backdrop-blur-md transition hover:border-emerald-500/70 hover:bg-emerald-500/25 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              {loading ? "Kirilmoqda..." : "Kuryer paneliga kirish"}
            </button>
          </form>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-800/60 bg-rose-950/40 px-4 py-3 text-sm text-rose-400">
              {error}
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-zinc-600">
          Faqat ro‘yxatdan o‘tgan kuryerlar uchun
        </p>
      </div>
    </div>
  );
}
