"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Headset,
  LogOut,
  Menu,
  Moon,
  Package,
  ShoppingCart,
  ShieldAlert,
  Store,
  Sun,
  Truck,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { useAuth } from "@/store/AuthContext";
import { useTheme } from "@/store/ThemeContext";

const OPERATOR_NAV = [
  { href: "/operator", label: "Buyurtmalar", icon: ShoppingCart },
  { href: "/operator/couriers", label: "Kuryerlar", icon: Truck },
  { href: "/operator/customers", label: "Mijozlar", icon: Users },
  { href: "/operator/products", label: "Mahsulotlar", icon: Package },
];

export default function OperatorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const normalizedPathname =
    pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
  const router = useRouter();
  const { user, isAuthenticated, isOperator, loading, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      router.replace("/operatormanagement");
    }
  }, [loading, isAuthenticated, router]);

  if (loading || !isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-zinc-950">
        <p className="text-sm text-zinc-500">Yuklanmoqda...</p>
      </div>
    );
  }

  if (!isOperator) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 dark:bg-zinc-950">
        <div className="max-w-md rounded-3xl border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <ShieldAlert className="mx-auto h-12 w-12 text-rose-500" />
          <h1 className="mt-4 text-xl font-bold">Kirish taqiqlangan</h1>
          <p className="mt-2 text-sm text-zinc-500">
            Ushbu bo‘lim faqat ro‘yxatdan o‘tgan operatorlar uchun mo‘ljallangan.
          </p>
          <Link
            href="/"
            className="mt-6 inline-block rounded-xl border border-indigo-500/45 bg-indigo-500/15 px-5 py-2.5 text-sm font-semibold text-indigo-600 backdrop-blur-md hover:border-indigo-500/75 hover:bg-indigo-500/25 dark:border-indigo-400/40 dark:text-indigo-300"
          >
            Do‘konga qaytish
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-zinc-50 dark:bg-zinc-950">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-zinc-200/80 bg-white p-4 lg:flex dark:border-zinc-800 dark:bg-zinc-900">
        <Link href="/operator" className="mb-6 flex items-center px-2">
          <BrandLogo subtitle="Operator Panel" />
        </Link>

        <nav className="flex-1 space-y-1">
          {OPERATOR_NAV.map((item) => {
            const active =
              item.href === "/operator"
                ? normalizedPathname === "/operator"
                : normalizedPathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "border border-indigo-500/45 bg-indigo-500/15 text-indigo-600 shadow-sm dark:border-indigo-400/40 dark:text-indigo-300"
                    : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                }`}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <Link
            href="/"
            className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <Store className="h-4 w-4" />
            Saytni ko‘rish
          </Link>
          <button
            type="button"
            onClick={async () => {
              await logout();
              router.push("/operatormanagement");
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
          >
            <LogOut className="h-4 w-4" />
            Chiqish
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-zinc-950/50 backdrop-blur-sm"
          />
          <aside className="relative z-10 flex w-64 flex-col bg-white p-4 dark:bg-zinc-900">
            <div className="mb-6 flex items-center justify-between">
              <span className="flex items-center gap-2 font-bold">
                <Headset className="h-4 w-4 text-indigo-500" />
                RivoMall Operator
              </span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="rounded-lg p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1">
              {OPERATOR_NAV.map((item) => {
                const active =
                  item.href === "/operator"
                    ? normalizedPathname === "/operator"
                    : normalizedPathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
                      active
                        ? "border border-indigo-500/45 bg-indigo-500/15 text-indigo-600 dark:border-indigo-400/40 dark:text-indigo-300"
                        : "text-zinc-600 dark:text-zinc-300"
                    }`}
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="space-y-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
              <Link
                href="/"
                onClick={() => setSidebarOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <Store className="h-4 w-4" />
                Saytni ko‘rish
              </Link>
              <button
                type="button"
                onClick={async () => {
                  setSidebarOpen(false);
                  await logout();
                  router.push("/operatormanagement");
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
              >
                <LogOut className="h-4 w-4" />
                Chiqish
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-zinc-200/80 bg-white/85 px-4 backdrop-blur-md sm:px-6 dark:border-zinc-800 dark:bg-zinc-950/85">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-zinc-200 p-2 lg:hidden dark:border-zinc-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <div className="hidden h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white sm:flex lg:hidden">
                <Headset className="h-4 w-4" />
              </div>
              <div>
                <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                  {user?.full_name}
                </span>
                <span className="block text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                  {user?.assigned_region
                    ? `Operator • ${user.assigned_region}`
                    : "Operator Paneli"}
                </span>
              </div>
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
            <button
              type="button"
              onClick={async () => {
                await logout();
                router.push("/operatormanagement");
              }}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 lg:hidden dark:border-rose-900/50 dark:text-rose-400"
              title="Chiqish"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 pb-24 sm:p-6 lg:p-8 lg:pb-8">{children}</main>
      </div>

      {/* Mobile Operator Bottom Tab Bar */}
      <nav
        aria-label="Operator navigatsiyasi"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200/80 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden dark:border-zinc-800/80 dark:bg-zinc-950/95"
      >
        <div className="mx-auto grid h-16 max-w-md grid-cols-4 items-center px-1">
          {OPERATOR_NAV.map((item) => {
            const active =
              item.href === "/operator"
                ? normalizedPathname === "/operator"
                : normalizedPathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-semibold transition ${
                  active
                    ? "text-indigo-600 dark:text-indigo-400"
                    : "text-zinc-500 dark:text-zinc-400"
                }`}
              >
                <item.icon className="h-5 w-5" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
