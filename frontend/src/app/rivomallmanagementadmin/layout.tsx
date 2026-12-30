"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Headset,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Settings,
  ShieldAlert,
  ShoppingCart,
  Store,
  Sun,
  Target,
  Truck,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { useAuth } from "@/store/AuthContext";
import { useTheme } from "@/store/ThemeContext";

const ADMIN_NAV = [
  { href: "/rivomallmanagementadmin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/rivomallmanagementadmin/statistics", label: "Statistika", icon: BarChart3 },
  { href: "/rivomallmanagementadmin/target-analytics", label: "Target Analitika", icon: Target },
  { href: "/rivomallmanagementadmin/targetologs", label: "Targetologlar", icon: Users },
  { href: "/rivomallmanagementadmin/products", label: "Mahsulotlar", icon: Package },
  { href: "/rivomallmanagementadmin/orders", label: "Buyurtmalar", icon: ShoppingCart },
  { href: "/rivomallmanagementadmin/customers", label: "Mijozlar", icon: Users },
  { href: "/rivomallmanagementadmin/couriers", label: "Kuryerlar", icon: Truck },
  { href: "/rivomallmanagementadmin/operators", label: "Operatorlar", icon: Headset },
  { href: "/rivomallmanagementadmin/settings", label: "Sozlamalar", icon: Settings },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const normalizedPathname =
    pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
  const isGateRoute = normalizedPathname === "/rivomallmanagementadmin/gate";
  const router = useRouter();
  const { user, isAuthenticated, isAdmin, loading, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!isGateRoute && !loading && !isAuthenticated) {
      router.replace(`/rivomallmanagementadmin/gate`);
    }
  }, [isGateRoute, loading, isAuthenticated, router]);

  // Allow the admin login gate page to render without an existing admin session
  if (isGateRoute) {
    return <>{children}</>;
  }

  if (loading || !isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-zinc-950">
        <p className="text-sm text-zinc-500">Yuklanmoqda...</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 dark:bg-zinc-950">
        <div className="max-w-md rounded-3xl border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <ShieldAlert className="mx-auto h-12 w-12 text-rose-500" />
          <h1 className="mt-4 text-xl font-bold">Kirish taqiqlangan</h1>
          <p className="mt-2 text-sm text-zinc-500">
            Ushbu bo‘lim faqat do‘kon administratorlari uchun ochiq.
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
    <div className="flex min-h-screen bg-zinc-50 dark:bg-zinc-950">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-zinc-200/80 bg-white p-4 lg:flex dark:border-zinc-800 dark:bg-zinc-900">
        <Link href="/rivomallmanagementadmin" className="mb-6 flex items-center px-2">
          <BrandLogo subtitle="Admin Panel" />
        </Link>

        <nav className="flex-1 space-y-1">
          {ADMIN_NAV.map((item) => {
            const active =
              item.href === "/rivomallmanagementadmin"
                ? normalizedPathname === "/rivomallmanagementadmin"
                : normalizedPathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25  shadow-sm"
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
              router.push("/rivomallmanagementadmin/gate");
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
              <span className="font-bold">RivoMall Admin</span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="rounded-lg p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1">
              {ADMIN_NAV.map((item) => {
                const active =
                  item.href === "/rivomallmanagementadmin"
                    ? normalizedPathname === "/rivomallmanagementadmin"
                    : normalizedPathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
                      active
                        ? "border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 "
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
                  router.push("/rivomallmanagementadmin/gate");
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
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-zinc-200/80 bg-white/85 px-4 backdrop-blur-md sm:px-6 dark:border-zinc-800 dark:bg-zinc-950/85">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-zinc-200 p-2 lg:hidden dark:border-zinc-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
              Salom, {user?.full_name}
            </span>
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
              className="rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold lg:hidden dark:border-zinc-800"
            >
              Do‘kon
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
