"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LogOut,
  Moon,
  Package,
  QrCode,
  ShieldAlert,
  Store,
  Sun,
  Truck,
} from "lucide-react";
import { useAuth } from "@/store/AuthContext";
import { useTheme } from "@/store/ThemeContext";

export default function CourierLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const normalizedPathname =
    pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
  const router = useRouter();
  const { user, isAuthenticated, isCourier, loading, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      router.replace("/kuryermanagement");
    }
  }, [loading, isAuthenticated, router]);

  if (loading || !isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-zinc-950">
        <p className="text-sm text-zinc-500">Yuklanmoqda...</p>
      </div>
    );
  }

  if (!isCourier) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 dark:bg-zinc-950">
        <div className="max-w-md rounded-3xl border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <ShieldAlert className="mx-auto h-12 w-12 text-rose-500" />
          <h1 className="mt-4 text-xl font-bold">Kirish taqiqlangan</h1>
          <p className="mt-2 text-sm text-zinc-500">
            Ushbu bo‘lim faqat ro‘yxatdan o‘tgan kuryerlar uchun mo‘ljallangan.
          </p>
          <Link
            href="/"
            className="mt-6 inline-block rounded-xl border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 px-5 py-2.5 text-sm font-semibold "
          >
            Do‘konga qaytish
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 pb-20 dark:bg-zinc-950">
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/90 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/courier" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <span className="text-sm font-bold text-zinc-900 dark:text-white">
                {user?.full_name}
              </span>
              <span className="block text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                {user?.assigned_region
                  ? `Kuryer • ${user.assigned_region}`
                  : "Kuryer Kabineti"}
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/courier"
              className={`hidden items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold sm:inline-flex ${
                normalizedPathname === "/courier"
                  ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              Buyurtmalar
            </Link>
            <Link
              href="/courier/scan"
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                normalizedPathname === "/courier/scan"
                  ? "bg-emerald-600 text-white"
                  : "border border-zinc-200 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-200"
              }`}
            >
              <QrCode className="h-3.5 w-3.5" />
              QR Tekshirish
            </Link>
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
                router.push("/kuryermanagement");
              }}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400"
              title="Chiqish"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-3 py-5 pb-24 sm:px-6 sm:py-6 sm:pb-10">
        {children}
      </main>

      {/* Mobile Courier Bottom Tab Bar */}
      <nav
        aria-label="Kuryer navigatsiyasi"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200/80 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl sm:hidden dark:border-zinc-800/80 dark:bg-zinc-950/95"
      >
        <div className="mx-auto grid h-16 max-w-md grid-cols-2 items-center px-2">
          <Link
            href="/courier"
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-xs font-semibold transition ${
              normalizedPathname === "/courier"
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-zinc-500 dark:text-zinc-400"
            }`}
          >
            <Package className="h-5 w-5" />
            Buyurtmalar
          </Link>
          <Link
            href="/courier/scan"
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-xs font-semibold transition ${
              normalizedPathname === "/courier/scan"
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-zinc-500 dark:text-zinc-400"
            }`}
          >
            <QrCode className="h-5 w-5" />
            QR / ID Tekshirish
          </Link>
        </div>
      </nav>
    </div>
  );
}
