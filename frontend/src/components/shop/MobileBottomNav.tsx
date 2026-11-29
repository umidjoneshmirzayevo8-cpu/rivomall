"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, Package, ShoppingCart, User } from "lucide-react";
import { useAuth } from "@/store/AuthContext";
import { useCart } from "@/store/CartContext";

export function MobileBottomNav() {
  const pathname = usePathname();
  const normalized = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
  const { isAuthenticated } = useAuth();
  const { totalItems } = useCart();

  const items = [
    {
      href: "/",
      label: "Asosiy",
      icon: Home,
      active: normalized === "/",
    },
    {
      href: "/products",
      label: "Katalog",
      icon: LayoutGrid,
      active:
        normalized.startsWith("/products") ||
        normalized.startsWith("/categories"),
    },
    {
      href: "/cart",
      label: "Savat",
      icon: ShoppingCart,
      active: normalized === "/cart" || normalized === "/checkout",
      badge: totalItems,
    },
    {
      href: "/orders",
      label: "Buyurtma",
      icon: Package,
      active: normalized.startsWith("/orders"),
    },
    {
      href: isAuthenticated ? "/profile" : "/login",
      label: isAuthenticated ? "Profil" : "Kirish",
      icon: User,
      active:
        normalized.startsWith("/profile") ||
        normalized.startsWith("/login") ||
        normalized.startsWith("/register"),
    },
  ];

  return (
    <nav
      aria-label="Mobil navigatsiya"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200/80 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden dark:border-zinc-800/80 dark:bg-zinc-950/90"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center px-1">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium transition active:scale-95 ${
              item.active
                ? "text-orange-600 dark:text-orange-400"
                : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <span
              className={`relative flex h-7 w-11 items-center justify-center rounded-full transition ${
                item.active ? "bg-orange-500/15" : ""
              }`}
            >
              <item.icon className="h-[19px] w-[19px]" />
              {typeof item.badge === "number" && item.badge > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-orange-600 px-1 text-[10px] font-bold leading-none text-white shadow-sm">
                  {item.badge > 99 ? "99+" : item.badge}
                </span>
              )}
            </span>
            <span className={item.active ? "font-semibold" : ""}>
              {item.label}
            </span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
