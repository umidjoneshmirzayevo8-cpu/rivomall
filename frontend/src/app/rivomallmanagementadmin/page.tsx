"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  DollarSign,
  Package,
  ShoppingCart,
  Truck,
  Users,
  XCircle,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { formatDateTime, formatPrice, PAYMENT_METHOD_LABEL } from "@/lib/format";
import { StatCardSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { AdminStats } from "@/types";

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<AdminStats>("/orders/admin/stats/")
      .then(setStats)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Boshqaruv paneli statistikasi
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Savdo, buyurtmalar, mijozlar va ombor holatining umumiy ko‘rinishi
          </p>
        </div>
        <Link
          href="/rivomallmanagementadmin/orders"
          className="rounded-xl border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 px-4 py-2.5 text-sm font-semibold "
        >
          Buyurtmalarni boshqarish
        </Link>
      </div>

      {loading || !stats ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: "Umumiy tushum",
                value: formatPrice(stats.total_revenue),
                sub: `Naqd: ${formatPrice(stats.cash_revenue)} | Karta: ${formatPrice(stats.card_revenue)}`,
                icon: DollarSign,
                accent: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60",
              },
              {
                label: "Jami buyurtmalar",
                value: stats.total_orders,
                sub: "Barcha yaratilgan buyurtmalar",
                icon: ShoppingCart,
                accent: "text-orange-600 bg-orange-50 dark:bg-orange-950/60",
              },
              {
                label: "Kutilayotgan buyurtmalar",
                value: stats.pending_orders,
                sub: "Jarayondagi va yo‘ldagi",
                icon: Clock,
                accent: "text-amber-600 bg-amber-50 dark:bg-amber-950/60",
              },
              {
                label: "Yetkazilgan buyurtmalar",
                value: stats.completed_orders,
                sub: "Muvaffaqiyatli yakunlangan",
                icon: CheckCircle2,
                accent: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60",
              },
              {
                label: "Bekor / Qaytarilgan",
                value: `${stats.cancelled_orders} / ${stats.returned_orders ?? 0}`,
                sub: "Bekor qilingan / Qaytarilgan",
                icon: XCircle,
                accent: "text-rose-600 bg-rose-50 dark:bg-rose-950/60",
              },
              {
                label: "Jami mijozlar",
                value: stats.total_customers,
                sub: "Web va Telegram Bot mijozlari",
                icon: Users,
                accent: "text-sky-600 bg-sky-50 dark:bg-sky-950/60",
              },
              {
                label: "Jami mahsulotlar",
                value: stats.total_products,
                sub: `${stats.low_stock_products} ta kam qoldiq (≤5)`,
                icon: Package,
                accent: "text-amber-600 bg-amber-50 dark:bg-amber-950/60",
              },
              {
                label: "Faol kuryerlar",
                value: stats.active_couriers,
                sub: "Yetkazishga tayyor",
                icon: Truck,
                accent: "text-teal-600 bg-teal-50 dark:bg-teal-950/60",
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-2xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-500">
                    {card.label}
                  </span>
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.accent}`}
                  >
                    <card.icon className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-extrabold text-zinc-900 dark:text-white">
                  {card.value}
                </p>
                <p className="mt-1 truncate text-xs text-zinc-400">{card.sub}</p>
              </div>
            ))}
          </div>

          {stats.low_stock_products > 0 && (
            <div className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
                <span>
                  Omborda <strong>{stats.low_stock_products}</strong> ta mahsulot
                  qoldig‘i 5 donadan kam.
                </span>
              </div>
              <Link
                href="/rivomallmanagementadmin/products"
                className="font-semibold underline hover:no-underline"
              >
                Ko‘rish
              </Link>
            </div>
          )}

          {/* Recent Orders */}
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">So‘nggi buyurtmalar</h2>
              <Link
                href="/rivomallmanagementadmin/orders"
                className="text-xs font-semibold text-orange-600 hover:underline"
              >
                Barchasi →
              </Link>
            </div>

            {stats.recent_orders.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-500">
                Hali buyurtmalar mavjud emas.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-100 text-xs uppercase text-zinc-400 dark:border-zinc-800">
                    <tr>
                      <th className="py-3 pr-4">Raqam</th>
                      <th className="py-3 pr-4">Mijoz</th>
                      <th className="py-3 pr-4">Holat</th>
                      <th className="py-3 pr-4">To‘lov</th>
                      <th className="py-3 pr-4">Summa</th>
                      <th className="py-3">Sana</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {stats.recent_orders.map((ord) => (
                      <tr key={ord.id}>
                        <td className="py-3 pr-4 font-semibold">
                          #{ord.order_number}
                        </td>
                        <td className="py-3 pr-4">
                          <p className="font-medium">{ord.customer_name}</p>
                          <p className="text-xs text-zinc-400">
                            {ord.customer_phone}
                          </p>
                        </td>
                        <td className="py-3 pr-4">
                          <StatusBadge status={ord.status} />
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          {PAYMENT_METHOD_LABEL[ord.payment_method]}
                        </td>
                        <td className="py-3 pr-4 font-bold">
                          {formatPrice(ord.final_amount)}
                        </td>
                        <td className="py-3 text-xs text-zinc-500">
                          {formatDateTime(ord.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
