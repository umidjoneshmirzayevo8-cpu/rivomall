"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Moon, ShieldAlert, Store, Sun, Target } from "lucide-react";
import { useAuth } from "@/store/AuthContext";
import { useTheme } from "@/store/ThemeContext";

export default function TargetLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { user, isAuthenticated, isTargetolog, loading, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      router.replace("/targetmanagement");
    }
  }, [loading, isAuthenticated, router]);

  if (loading || !isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-zinc-950">
        <p className="text-sm text-zinc-500">Yuklanmoqda...</p>
      </div>
    );
  }

  if (!isTargetolog) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 dark:bg-zinc-950">
        <div className="max-w-md rounded-3xl border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <ShieldAlert className="mx-auto h-12 w-12 text-rose-500" />
          <h1 className="mt-4 text-xl font-bold">Kirish taqiqlangan</h1>
          <p className="mt-2 text-sm text-zinc-500">
            Ushbu bo‘lim faqat ro‘yxatdan o‘tgan targetologlar uchun mo‘ljallangan.
          </p>
          <Link
            href="/"
            className="mt-6 inline-block rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Do‘konga qaytish
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/90 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-orange-500 text-white">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <span className="text-sm font-bold text-zinc-900 dark:text-white">
                {user?.full_name}
              </span>
              <span className="block text-[11px] font-medium text-pink-600 dark:text-pink-400">
                Targetolog • Komissiya: {user?.commission_percent || "0"}%
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <Link
              href="/"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800"
              title="Saytga o‘tish"
            >
              <Store className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logout();
                router.push("/targetmanagement");
              }}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400"
              title="Chiqish"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
