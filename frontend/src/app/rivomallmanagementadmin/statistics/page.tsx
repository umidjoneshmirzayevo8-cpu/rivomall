"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  Package,
  RotateCcw,
  TrendingUp,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { StatCardSkeleton } from "@/components/ui/Skeleton";
import type { AdminStatisticsResponse, MonthlyStat } from "@/types";

const UZ_MONTHS = [
  "Yanvar",
  "Fevral",
  "Mart",
  "Aprel",
  "May",
  "Iyun",
  "Iyul",
  "Avgust",
  "Sentyabr",
  "Oktyabr",
  "Noyabr",
  "Dekabr",
];

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-");
  const idx = Number(m) - 1;
  const name = UZ_MONTHS[idx] || monthKey;
  return `${name} ${y}`;
}

export default function AdminStatisticsPage() {
  const [data, setData] = useState<AdminStatisticsResponse | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const [loading, setLoading] = useState(true);

  const loadStats = useCallback(async () => {
    setLoading(true);
    try {
      const url = selectedMonth
        ? `/orders/admin/statistics/?month=${encodeURIComponent(selectedMonth)}`
        : "/orders/admin/statistics/";
      const res = await apiRequest<AdminStatisticsResponse>(url);
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [selectedMonth]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const months: MonthlyStat[] = data?.months || [];
  const totalDeliveredQty = months.reduce(
    (sum, m) => sum + m.delivered_quantity,
    0
  );
  const totalDispatchedQty = months.reduce(
    (sum, m) => sum + m.dispatched_quantity,
    0
  );
  const totalReturnedOrders = months.reduce(
    (sum, m) => sum + m.returned_orders_count,
    0
  );
  const totalReturnedQty = months.reduce(
    (sum, m) => sum + m.returned_quantity,
    0
  );
  const returnRate =
    totalDispatchedQty > 0
      ? ((totalReturnedQty / totalDispatchedQty) * 100).toFixed(1)
      : "0.0";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Oylik statistika
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Har oyda mahsulotlar nechta ketgani va necha marotaba qaytarilgani
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-zinc-400" />
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium dark:border-zinc-800 dark:bg-zinc-900"
          >
            <option value="">Barcha oylar</option>
            {(data?.available_months || []).map((m) => (
              <option key={m} value={m}>
                {formatMonthLabel(m)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-500">
                  Jami ketgan mahsulotlar
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-950/60">
                  <Package className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-extrabold text-zinc-900 dark:text-white">
                {totalDispatchedQty} dona
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                Yetkazilgan: {totalDeliveredQty} dona
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-500">
                  Muvaffaqiyatli yetkazilgan
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-extrabold text-zinc-900 dark:text-white">
                {totalDeliveredQty} dona
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                Topshirilgan mahsulotlar soni
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-500">
                  Necha marta qaytarilgan
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60">
                  <RotateCcw className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-extrabold text-zinc-900 dark:text-white">
                {totalReturnedOrders} marta
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                Jami {totalReturnedQty} dona qaytarilgan
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-500">
                  Qaytarilish foizi
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-extrabold text-zinc-900 dark:text-white">
                {returnRate}%
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                Ketgan mahsulotlarga nisbatan
              </p>
            </div>
          </div>

          {months.length === 0 ? (
            <div className="rounded-3xl border border-zinc-200/80 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
              <BarChart3 className="mx-auto h-10 w-10 text-zinc-300" />
              <p className="mt-3 text-sm text-zinc-500">
                Tanlangan davr uchun statistika ma&lsquo;lumotlari topilmadi.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {months.map((m) => (
                <div
                  key={m.month}
                  className="rounded-3xl border border-zinc-200/80 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-4 dark:border-zinc-800">
                    <div>
                      <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
                        {formatMonthLabel(m.month)}
                      </h2>
                      <p className="text-xs text-zinc-500">
                        Jami buyurtmalar: {m.total_orders} • Yetkazilgan:{" "}
                        {m.delivered_orders_count} • Qaytarilgan:{" "}
                        {m.returned_orders_count} marta
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <span className="rounded-xl bg-orange-50 px-3 py-1.5 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300">
                        Ketgan: {m.dispatched_quantity} dona
                      </span>
                      <span className="rounded-xl bg-emerald-50 px-3 py-1.5 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                        Yetkazilgan: {m.delivered_quantity} dona
                      </span>
                      <span className="rounded-xl bg-rose-50 px-3 py-1.5 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                        Qaytarilgan: {m.returned_orders_count} marta ({m.returned_quantity} dona)
                      </span>
                      <span className="rounded-xl bg-zinc-100 px-3 py-1.5 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                        Tushum: {formatPrice(m.revenue)}
                      </span>
                    </div>
                  </div>

                  {m.products.length === 0 ? (
                    <p className="py-4 text-center text-sm text-zinc-500">
                      Ushbu oyda mahsulotlar mavjud emas.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-zinc-100 text-xs uppercase text-zinc-400 dark:border-zinc-800">
                          <tr>
                            <th className="py-2.5 pr-4">Mahsulot</th>
                            <th className="py-2.5 pr-4">SKU</th>
                            <th className="py-2.5 pr-4">Ketgan (dona)</th>
                            <th className="py-2.5 pr-4">Yetkazilgan</th>
                            <th className="py-2.5 pr-4">Qaytarilgan (marta)</th>
                            <th className="py-2.5 pr-4">Qaytarilgan (dona)</th>
                            <th className="py-2.5 text-right">Tushum</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                          {m.products.map((p) => (
                            <tr key={`${m.month}-${p.product_sku}-${p.product_name}`}>
                              <td className="py-3 pr-4 font-semibold text-zinc-900 dark:text-white">
                                {p.product_name}
                              </td>
                              <td className="py-3 pr-4 font-mono text-xs text-zinc-500">
                                {p.product_sku}
                              </td>
                              <td className="py-3 pr-4 font-bold text-orange-600 dark:text-orange-400">
                                {p.dispatched_quantity} dona
                              </td>
                              <td className="py-3 pr-4 text-emerald-600 dark:text-emerald-400">
                                {p.delivered_quantity} dona ({p.delivered_count} buyurtma)
                              </td>
                              <td className="py-3 pr-4 font-bold text-rose-600 dark:text-rose-400">
                                {p.returned_count} marta
                              </td>
                              <td className="py-3 pr-4 text-zinc-600 dark:text-zinc-300">
                                {p.returned_quantity} dona
                              </td>
                              <td className="py-3 text-right font-semibold">
                                {formatPrice(p.revenue)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
