"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Phone, Search, Truck } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { VEHICLE_TYPE_LABEL } from "@/lib/format";
import type { PaginatedResponse, User } from "@/types";

export default function OperatorCouriersPage() {
  const [couriers, setCouriers] = useState<User[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const loadCouriers = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page_size: "100" });
    if (search.trim()) params.set("search", search.trim());
    try {
      const res = await apiRequest<PaginatedResponse<User>>(
        `/auth/admin/couriers/?${params.toString()}`
      );
      setCouriers(res.results);
    } catch {
      setCouriers([]);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadCouriers();
  }, [loadCouriers]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
            Kuryerlar ro‘yxati
          </h1>
          <p className="text-sm text-zinc-500">
            Faol kuryerlar, transport turi va aloqa ma’lumotlari
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ism, telefon, raqam..."
            className="w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-sm dark:border-zinc-800 dark:bg-zinc-900"
          />
        </div>
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-zinc-500">Yuklanmoqda...</p>
      ) : couriers.length === 0 ? (
        <p className="py-10 text-center text-sm text-zinc-500">
          Kuryerlar topilmadi.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {couriers.map((c) => (
            <div
              key={c.id}
              className="rounded-3xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/30">
                    <Truck className="h-5 w-5 text-emerald-600" />
                  </div>
                  <div>
                    <p className="font-semibold text-zinc-900 dark:text-white">
                      {c.full_name}
                    </p>
                    {c.phone_number && (
                      <a
                        href={`tel:${c.phone_number}`}
                        className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        <Phone className="h-3 w-3" />
                        {c.phone_number}
                      </a>
                    )}
                  </div>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    c.is_active
                      ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40"
                      : "bg-rose-50 text-rose-500 dark:bg-rose-950/40"
                  }`}
                >
                  {c.is_active ? "Faol" : "Noaktiv"}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                {c.assigned_region && (
                  <span className="rounded-lg bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                    📍 {c.assigned_region}
                  </span>
                )}
                <span className="rounded-lg bg-zinc-100 px-2 py-0.5 dark:bg-zinc-800">
                  {VEHICLE_TYPE_LABEL[c.courier_profile?.vehicle_type || "CAR"]}
                </span>
                {c.courier_profile?.vehicle_number && (
                  <span className="rounded-lg bg-zinc-100 px-2 py-0.5 font-mono dark:bg-zinc-800">
                    {c.courier_profile.vehicle_number}
                  </span>
                )}
                {c.telegram_username && (
                  <span className="rounded-lg bg-blue-50 px-2 py-0.5 text-blue-600 dark:bg-blue-950/40">
                    @{c.telegram_username}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
