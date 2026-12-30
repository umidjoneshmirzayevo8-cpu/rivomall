"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Phone, Search } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { PaginatedResponse, User } from "@/types";

export default function OperatorCustomersPage() {
  const [customers, setCustomers] = useState<User[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page_size: "100" });
    if (search.trim()) params.set("search", search.trim());
    try {
      const res = await apiRequest<PaginatedResponse<User>>(
        `/auth/admin/customers/?${params.toString()}`
      );
      setCustomers(res.results);
    } catch {
      setCustomers([]);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
            Mijozlar bazasi
          </h1>
          <p className="text-sm text-zinc-500">
            Buyurtma bergan va botdan ro‘yxatdan o‘tgan mijozlar
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ism, telefon, @username..."
            className="w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-sm dark:border-zinc-800 dark:bg-zinc-900"
          />
        </div>
      </div>

      <div className="rounded-3xl border border-zinc-200/80 bg-white p-3 sm:p-4 dark:border-zinc-800 dark:bg-zinc-900">
        {loading ? (
          <p className="py-10 text-center text-sm text-zinc-500">Yuklanmoqda...</p>
        ) : customers.length === 0 ? (
          <p className="py-10 text-center text-sm text-zinc-500">
            Mijozlar topilmadi.
          </p>
        ) : (
          <>
            <div className="space-y-3 md:hidden">
              {customers.map((c) => (
                <div
                  key={c.id}
                  className="rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-zinc-900 dark:text-white">
                        {c.full_name}
                      </p>
                      {c.phone_number && (
                        <a
                          href={`tel:${c.phone_number}`}
                          className="inline-flex items-center gap-1 text-xs text-indigo-600 dark:text-indigo-400"
                        >
                          <Phone className="h-3 w-3" />
                          {c.phone_number}
                        </a>
                      )}
                    </div>
                    {c.telegram_username && (
                      <span className="rounded-lg bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-600 dark:bg-blue-950/40">
                        @{c.telegram_username}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-xs text-zinc-500">
                    {c.customer_profile?.default_address || "Manzil kiritilmagan"}
                  </p>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-100 text-xs uppercase text-zinc-400 dark:border-zinc-800">
                  <tr>
                    <th className="py-3 pr-4">Mijoz</th>
                    <th className="py-3 pr-4">Telefon</th>
                    <th className="py-3 pr-4">Telegram</th>
                    <th className="py-3 pr-4">Manzil</th>
                    <th className="py-3">Ro‘yxatdan o‘tgan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 pr-4 font-semibold">{c.full_name}</td>
                      <td className="py-3 pr-4">{c.phone_number || "—"}</td>
                      <td className="py-3 pr-4 text-xs text-blue-600 dark:text-blue-400">
                        {c.telegram_username ? `@${c.telegram_username}` : "—"}
                      </td>
                      <td className="max-w-xs truncate py-3 pr-4 text-xs text-zinc-500">
                        {c.customer_profile?.default_address || "—"}
                      </td>
                      <td className="py-3 text-xs text-zinc-400">
                        {formatDateTime(c.date_joined)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
