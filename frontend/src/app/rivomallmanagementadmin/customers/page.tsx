"use client";

import React, { useEffect, useState } from "react";
import { History, Search, Users } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { formatDateTime, formatPrice } from "@/lib/format";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { Order, PaginatedResponse, User } from "@/types";

export default function AdminCustomersPage() {
  const [customers, setCustomers] = useState<User[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedCustomer, setSelectedCustomer] = useState<User | null>(null);
  const [customerOrders, setCustomerOrders] = useState<Order[]>([]);

  useEffect(() => {
    setLoading(true);
    const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
    apiRequest<PaginatedResponse<User>>(`/auth/admin/customers/${q}`)
      .then((res) => setCustomers(res.results))
      .catch(() => setCustomers([]))
      .finally(() => setLoading(false));
  }, [search]);

  const openHistory = async (customer: User) => {
    setSelectedCustomer(customer);
    try {
      const res = await apiRequest<PaginatedResponse<Order>>(
        `/orders/admin/orders/?customer_id=${customer.id}`
      );
      setCustomerOrders(res.results);
    } catch {
      setCustomerOrders([]);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
            Mijozlar bazasi
          </h1>
          <p className="text-sm text-zinc-500">
            Veb-sayt va Telegram bot orqali ro‘yxatdan o‘tgan mijozlar
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ism, telefon, Telegram..."
            className="w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-sm dark:border-zinc-800 dark:bg-zinc-900"
          />
        </div>
      </div>

      <div className="rounded-3xl border border-zinc-200/80 bg-white p-3 sm:p-4 dark:border-zinc-800 dark:bg-zinc-900">
        {loading ? (
          <p className="py-10 text-center text-sm text-zinc-500">Yuklanmoqda...</p>
        ) : customers.length === 0 ? (
          <div className="py-10 text-center text-sm text-zinc-500">
            <Users className="mx-auto mb-2 h-8 w-8 text-zinc-300" />
            Mijozlar topilmadi
          </div>
        ) : (
          <>
            {/* Mobile Customer Cards */}
            <div className="space-y-3 md:hidden">
              {customers.map((c) => (
                <div
                  key={c.id}
                  className="rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-zinc-900 dark:text-white">
                        {c.full_name}
                      </p>
                      <p className="text-xs text-zinc-500">{c.phone_number}</p>
                    </div>
                    <span className="shrink-0 text-xs text-zinc-400">
                      {c.telegram_username
                        ? `@${c.telegram_username}`
                        : c.telegram_id || "—"}
                    </span>
                  </div>
                  {c.customer_profile?.default_address && (
                    <p className="mt-2 truncate text-xs text-zinc-500">
                      📍 {c.customer_profile.default_address}
                    </p>
                  )}
                  <div className="mt-3 flex items-center justify-between border-t border-zinc-200/70 pt-2.5 text-xs dark:border-zinc-800">
                    <span className="text-zinc-400">{formatDateTime(c.date_joined)}</span>
                    <button
                      type="button"
                      onClick={() => openHistory(c)}
                      className="inline-flex items-center gap-1 rounded-xl border border-orange-500/45 bg-orange-500/15 px-3 py-1.5 text-xs font-semibold text-orange-600 transition hover:bg-orange-500/25 dark:border-orange-400/40 dark:text-orange-300"
                    >
                      <History className="h-3.5 w-3.5" />
                      Buyurtmalar
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-100 text-xs uppercase text-zinc-400 dark:border-zinc-800">
                  <tr>
                    <th className="py-3 pr-4">Mijoz</th>
                    <th className="py-3 pr-4">Telefon</th>
                    <th className="py-3 pr-4">Telegram</th>
                    <th className="py-3 pr-4">Manzil</th>
                    <th className="py-3 pr-4">Qo‘shilgan sana</th>
                    <th className="py-3 text-right">Tarix</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 pr-4 font-semibold">{c.full_name}</td>
                      <td className="py-3 pr-4">{c.phone_number}</td>
                      <td className="py-3 pr-4 text-xs text-zinc-500">
                        {c.telegram_username
                          ? `@${c.telegram_username}`
                          : c.telegram_id || "—"}
                      </td>
                      <td className="py-3 pr-4 text-xs text-zinc-500 max-w-xs truncate">
                        {c.customer_profile?.default_address || "—"}
                      </td>
                      <td className="py-3 pr-4 text-xs text-zinc-500">
                        {formatDateTime(c.date_joined)}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openHistory(c)}
                          className="inline-flex items-center gap-1 rounded-xl border border-orange-500/45 bg-orange-500/15 px-3 py-1.5 text-xs font-semibold text-orange-600 backdrop-blur-md transition hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25"
                        >
                          <History className="h-3.5 w-3.5" />
                          Buyurtmalar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <Modal
        open={Boolean(selectedCustomer)}
        onClose={() => setSelectedCustomer(null)}
        title={
          selectedCustomer
            ? `${selectedCustomer.full_name} — Buyurtmalar tarixi`
            : ""
        }
        maxWidth="max-w-2xl"
      >
        {customerOrders.length === 0 ? (
          <p className="py-6 text-center text-sm text-zinc-500">
            Ushbu mijozda buyurtmalar mavjud emas.
          </p>
        ) : (
          <div className="space-y-3">
            {customerOrders.map((ord) => (
              <div
                key={ord.id}
                className="flex items-center justify-between rounded-2xl border border-zinc-200 p-3.5 text-sm dark:border-zinc-800"
              >
                <div>
                  <p className="font-bold">#{ord.order_number}</p>
                  <p className="text-xs text-zinc-500">
                    {formatDateTime(ord.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={ord.status} />
                  <span className="font-bold">{formatPrice(ord.final_amount)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
