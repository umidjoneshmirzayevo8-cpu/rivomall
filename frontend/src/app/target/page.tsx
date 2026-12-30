"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  ShoppingBag,
  Trash2,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { formatDateTime, formatPrice } from "@/lib/format";
import { useToast } from "@/store/ToastContext";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { OrderStatus } from "@/types";

interface TargetologDashboardData {
  targetolog: {
    id: string;
    full_name: string;
    username: string;
    assigned_campaigns: string[];
    commission_percent: string;
  };
  summary: {
    total_visits: number;
    unique_visitors: number;
    total_orders: number;
    sold_orders: number;
    delivered_orders: number;
    in_progress_orders: number;
    cancelled_orders: number;
    sold_items: number;
    sold_revenue: string;
    delivered_revenue: string;
    ad_spend: string;
    commission_earned: string;
    delivered_commission: string;
  };
  products: Array<{
    product_name: string;
    product_sku: string;
    quantity: number;
    orders_count: number;
    revenue: string;
  }>;
  daily: Array<{
    date: string;
    orders_count: number;
    sold_orders: number;
    delivered_orders: number;
    cancelled_orders: number;
    items_count: number;
    revenue: string;
    ad_spend: string;
    commission: string;
  }>;
  monthly: Array<{
    month: string;
    orders_count: number;
    sold_orders: number;
    delivered_orders: number;
    cancelled_orders: number;
    items_count: number;
    revenue: string;
    ad_spend: string;
    commission: string;
  }>;
  customers: Array<{
    customer_name: string;
    customer_phone: string;
    delivery_region: string;
    utm_campaign: string;
    orders_count: number;
    cancelled_count: number;
    total_spent: string;
    ad_first_visit_at: string | null;
    last_order_at: string;
  }>;
  orders: Array<{
    id: string;
    order_number: string;
    status: OrderStatus;
    customer_name: string;
    customer_phone: string;
    delivery_region: string;
    utm_campaign: string;
    items_count: number;
    items_summary: string;
    final_amount: string;
    commission_amount: string;
    ad_first_visit_at: string | null;
    created_at: string;
  }>;
}

interface AdSpendItem {
  id: string;
  utm_campaign: string;
  spend_date: string;
  amount: string;
  note: string;
  created_at: string;
}

type ActiveTab = "orders" | "products" | "customers" | "daily" | "monthly" | "spends";

const DATE_PRESETS = [
  { id: "today", label: "Bugun" },
  { id: "yesterday", label: "Kecha" },
  { id: "7d", label: "7 kun" },
  { id: "30d", label: "30 kun" },
  { id: "this_month", label: "Joriy oy" },
  { id: "all", label: "Barchasi" },
];

export default function TargetologDashboardPage() {
  const { showToast } = useToast();

  const [preset, setPreset] = useState("30d");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("");
  const [activeTab, setActiveTab] = useState<ActiveTab>("orders");

  const [data, setData] = useState<TargetologDashboardData | null>(null);
  const [spends, setSpends] = useState<AdSpendItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Spend form state
  const [spendCampaign, setSpendCampaign] = useState("");
  const [spendDate, setSpendDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [spendAmount, setSpendAmount] = useState("");
  const [spendNote, setSpendNote] = useState("");
  const [spendBusy, setSpendBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (dateFrom || dateTo) {
      if (dateFrom) params.set("date_from", dateFrom);
      if (dateTo) params.set("date_to", dateTo);
    } else {
      params.set("preset", preset);
    }
    if (orderStatusFilter) params.set("status", orderStatusFilter);

    try {
      const [dash, sp] = await Promise.all([
        apiRequest<TargetologDashboardData>(
          `/orders/targetolog/dashboard/?${params.toString()}`
        ),
        apiRequest<AdSpendItem[]>("/orders/targetolog/spends/"),
      ]);
      setData(dash);
      setSpends(sp);
      if (!spendCampaign && dash.targetolog.assigned_campaigns.length > 0) {
        setSpendCampaign(dash.targetolog.assigned_campaigns[0]);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Ma’lumotlar yuklanmadi",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [preset, dateFrom, dateTo, orderStatusFilter, showToast, spendCampaign]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAddSpend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSpendBusy(true);
    try {
      await apiRequest("/orders/targetolog/spends/", {
        method: "POST",
        body: {
          utm_campaign: spendCampaign,
          spend_date: spendDate,
          amount: spendAmount,
          note: spendNote,
        },
      });
      showToast("Reklama xarajati qo‘shildi", "success");
      setSpendAmount("");
      setSpendNote("");
      loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Xarajat qo‘shishda xatolik",
        "error"
      );
    } finally {
      setSpendBusy(false);
    }
  };

  const handleDeleteSpend = async (id: string) => {
    try {
      await apiRequest(`/orders/targetolog/spends/${id}/`, { method: "DELETE" });
      showToast("Xarajat o‘chirildi", "info");
      loadAll();
    } catch {
      showToast("O‘chirishda xatolik", "error");
    }
  };

  const s = data?.summary;

  return (
    <div className="space-y-6">
      {/* Campaigns header + Date filters */}
      <div className="flex flex-col gap-3 rounded-3xl border border-zinc-200/80 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-zinc-500">Kampaniyalar:</span>
            {data && data.targetolog.assigned_campaigns.length > 0 ? (
              data.targetolog.assigned_campaigns.map((c) => (
                <span
                  key={c}
                  className="rounded-lg bg-pink-50 px-2.5 py-1 font-bold text-pink-600 dark:bg-pink-950/40 dark:text-pink-300"
                >
                  {c}
                </span>
              ))
            ) : (
              <span className="rounded-lg bg-zinc-100 px-2.5 py-1 font-medium text-zinc-500 dark:bg-zinc-800">
                Barcha kampaniyalar
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-50 dark:border-zinc-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Yangilash
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {DATE_PRESETS.map((btn) => {
            const active = !dateFrom && !dateTo && preset === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => {
                  setDateFrom("");
                  setDateTo("");
                  setPreset(btn.id);
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-pink-600 text-white"
                    : "border border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300"
                }`}
              >
                {btn.label}
              </button>
            );
          })}
          <div className="ml-auto flex flex-wrap items-center gap-1.5 text-xs">
            <Calendar className="h-3.5 w-3.5 text-zinc-400" />
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1 dark:border-zinc-800 dark:bg-zinc-950"
            />
            <span className="text-zinc-400">—</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1 dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      {s && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            {
              label: "Sotilgan buyurtmalar",
              value: `${s.sold_orders} ta`,
              sub: `${s.sold_items} dona • ${formatPrice(s.sold_revenue)}`,
              icon: ShoppingBag,
              tone: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40",
            },
            {
              label: "Yetkazilgan",
              value: `${s.delivered_orders} ta`,
              sub: formatPrice(s.delivered_revenue),
              icon: CheckCircle2,
              tone: "text-sky-600 bg-sky-50 dark:bg-sky-950/40",
            },
            {
              label: "Jarayonda / Bekor qilingan",
              value: `${s.in_progress_orders} / ${s.cancelled_orders}`,
              sub: `Jami buyurtma: ${s.total_orders} ta`,
              icon: Clock,
              tone: "text-rose-600 bg-rose-50 dark:bg-rose-950/40",
            },
            {
              label: "Kirganlar / Noyob",
              value: `${s.total_visits} / ${s.unique_visitors}`,
              sub: "Reklama havolasi orqali",
              icon: Users,
              tone: "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40",
            },
            {
              label: "Reklama xarajati",
              value: formatPrice(s.ad_spend),
              sub: "Kiritilgan xarajatlar jami",
              icon: DollarSign,
              tone: "text-amber-600 bg-amber-50 dark:bg-amber-950/40",
            },
            {
              label: `Komissiya (${data?.targetolog.commission_percent}%)`,
              value: formatPrice(s.commission_earned),
              sub: `Yetkazilgan: ${formatPrice(s.delivered_commission)}`,
              icon: Wallet,
              tone: "text-pink-600 bg-pink-50 dark:bg-pink-950/40",
            },
          ].map((card) => (
            <div
              key={card.label}
              className="rounded-2xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-500">
                  {card.label}
                </span>
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${card.tone}`}
                >
                  <card.icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 text-lg font-extrabold text-zinc-900 dark:text-white">
                {card.value}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-400">{card.sub}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {(
          [
            ["orders", "Buyurtmalar"],
            ["products", "Mahsulotlar"],
            ["customers", "Mijozlar"],
            ["daily", "Kunlik statistika"],
            ["monthly", "Oylik statistika"],
            ["spends", "Reklama xarajatlari"],
          ] as Array<[ActiveTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`shrink-0 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === id
                ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="rounded-3xl border border-zinc-200/80 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
        {loading ? (
          <p className="py-10 text-center text-sm text-zinc-500">Yuklanmoqda...</p>
        ) : activeTab === "orders" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {[
                ["", "Barchasi"],
                ["SOLD", "Sotilgan"],
                ["DELIVERED", "Yetkazilgan"],
                ["IN_PROGRESS", "Jarayonda"],
                ["CANCELLED", "Bekor qilingan"],
              ].map(([val, lbl]) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setOrderStatusFilter(val)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    orderStatusFilter === val
                      ? "bg-pink-600 text-white"
                      : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            {!data?.orders.length ? (
              <p className="py-8 text-center text-sm text-zinc-500">Buyurtmalar topilmadi.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-100 text-zinc-400 dark:border-zinc-800">
                    <tr>
                      <th className="py-2.5 pr-3">Buyurtma</th>
                      <th className="py-2.5 pr-3">Mijoz</th>
                      <th className="py-2.5 pr-3">Mahsulot</th>
                      <th className="py-2.5 pr-3">Holat</th>
                      <th className="py-2.5 pr-3 text-right">Summa</th>
                      <th className="py-2.5 text-right">Komissiya</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {data.orders.map((o) => (
                      <tr key={o.id}>
                        <td className="py-2.5 pr-3">
                          <p className="font-bold">#{o.order_number}</p>
                          <p className="text-[11px] text-zinc-400">{formatDateTime(o.created_at)}</p>
                        </td>
                        <td className="py-2.5 pr-3">
                          <p className="font-semibold">{o.customer_name}</p>
                          <p className="text-[11px] text-zinc-400">{o.customer_phone} • {o.delivery_region}</p>
                        </td>
                        <td className="py-2.5 pr-3 max-w-xs truncate">{o.items_summary}</td>
                        <td className="py-2.5 pr-3"><StatusBadge status={o.status} /></td>
                        <td className="py-2.5 pr-3 text-right font-semibold">{formatPrice(o.final_amount)}</td>
                        <td className="py-2.5 text-right font-bold text-pink-600 dark:text-pink-400">
                          {formatPrice(o.commission_amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : activeTab === "products" ? (
          !data?.products.length ? (
            <p className="py-8 text-center text-sm text-zinc-500">Sotilgan mahsulotlar yo‘q.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-100 text-xs uppercase text-zinc-400 dark:border-zinc-800">
                  <tr>
                    <th className="py-2.5 pr-4">Mahsulot</th>
                    <th className="py-2.5 pr-4 text-right">Buyurtmalar</th>
                    <th className="py-2.5 pr-4 text-right">Sotilgan soni</th>
                    <th className="py-2.5 text-right">Summa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {data.products.map((p) => (
                    <tr key={p.product_sku}>
                      <td className="py-3 pr-4">
                        <p className="font-semibold flex items-center gap-1.5">
                          <Package className="h-4 w-4 text-orange-500" />
                          {p.product_name}
                        </p>
                        <p className="text-xs text-zinc-400">{p.product_sku}</p>
                      </td>
                      <td className="py-3 pr-4 text-right">{p.orders_count}</td>
                      <td className="py-3 pr-4 text-right font-bold">{p.quantity} dona</td>
                      <td className="py-3 text-right font-bold">{formatPrice(p.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === "customers" ? (
          !data?.customers.length ? (
            <p className="py-8 text-center text-sm text-zinc-500">Mijozlar topilmadi.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-100 text-zinc-400 dark:border-zinc-800">
                  <tr>
                    <th className="py-2.5 pr-3">Mijoz</th>
                    <th className="py-2.5 pr-3">Hudud</th>
                    <th className="py-2.5 pr-3">Kampaniya</th>
                    <th className="py-2.5 pr-3 text-right">Buyurtmalar</th>
                    <th className="py-2.5 pr-3 text-right">Bekor qilingan</th>
                    <th className="py-2.5 text-right">Xarid summasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {data.customers.map((c) => (
                    <tr key={c.customer_phone}>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold">{c.customer_name}</p>
                        <p className="text-[11px] text-zinc-400">{c.customer_phone}</p>
                      </td>
                      <td className="py-2.5 pr-3">{c.delivery_region || "—"}</td>
                      <td className="py-2.5 pr-3">{c.utm_campaign}</td>
                      <td className="py-2.5 pr-3 text-right font-semibold">{c.orders_count}</td>
                      <td className="py-2.5 pr-3 text-right text-rose-500">{c.cancelled_count}</td>
                      <td className="py-2.5 text-right font-bold">{formatPrice(c.total_spent)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === "daily" ? (
          !data?.daily.length ? (
            <p className="py-8 text-center text-sm text-zinc-500">Kunlik statistika yo‘q.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-100 text-zinc-400 dark:border-zinc-800">
                  <tr>
                    <th className="py-2.5 pr-3">Sana</th>
                    <th className="py-2.5 pr-3 text-right">Sotilgan</th>
                    <th className="py-2.5 pr-3 text-right">Yetkazilgan</th>
                    <th className="py-2.5 pr-3 text-right">Bekor</th>
                    <th className="py-2.5 pr-3 text-right">Summa</th>
                    <th className="py-2.5 pr-3 text-right">Xarajat</th>
                    <th className="py-2.5 text-right">Komissiya</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {data.daily.map((d) => (
                    <tr key={d.date}>
                      <td className="py-2.5 pr-3 font-semibold">{d.date}</td>
                      <td className="py-2.5 pr-3 text-right text-emerald-600 font-bold">{d.sold_orders}</td>
                      <td className="py-2.5 pr-3 text-right text-sky-600">{d.delivered_orders}</td>
                      <td className="py-2.5 pr-3 text-right text-rose-500">{d.cancelled_orders}</td>
                      <td className="py-2.5 pr-3 text-right font-semibold">{formatPrice(d.revenue)}</td>
                      <td className="py-2.5 pr-3 text-right text-amber-600">{formatPrice(d.ad_spend)}</td>
                      <td className="py-2.5 text-right font-bold text-pink-600">{formatPrice(d.commission)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === "monthly" ? (
          !data?.monthly.length ? (
            <p className="py-8 text-center text-sm text-zinc-500">Oylik statistika yo‘q.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-100 text-zinc-400 dark:border-zinc-800">
                  <tr>
                    <th className="py-2.5 pr-3">Oy</th>
                    <th className="py-2.5 pr-3 text-right">Sotilgan</th>
                    <th className="py-2.5 pr-3 text-right">Yetkazilgan</th>
                    <th className="py-2.5 pr-3 text-right">Bekor</th>
                    <th className="py-2.5 pr-3 text-right">Summa</th>
                    <th className="py-2.5 pr-3 text-right">Xarajat</th>
                    <th className="py-2.5 text-right">Komissiya</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {data.monthly.map((m) => (
                    <tr key={m.month}>
                      <td className="py-2.5 pr-3 font-semibold">{m.month}</td>
                      <td className="py-2.5 pr-3 text-right text-emerald-600 font-bold">{m.sold_orders}</td>
                      <td className="py-2.5 pr-3 text-right text-sky-600">{m.delivered_orders}</td>
                      <td className="py-2.5 pr-3 text-right text-rose-500">{m.cancelled_orders}</td>
                      <td className="py-2.5 pr-3 text-right font-semibold">{formatPrice(m.revenue)}</td>
                      <td className="py-2.5 pr-3 text-right text-amber-600">{formatPrice(m.ad_spend)}</td>
                      <td className="py-2.5 text-right font-bold text-pink-600">{formatPrice(m.commission)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="space-y-6">
            <form
              onSubmit={handleAddSpend}
              className="grid gap-3 rounded-2xl bg-zinc-50 p-4 sm:grid-cols-5 dark:bg-zinc-950"
            >
              <input
                required
                list="utm-campaigns-list"
                value={spendCampaign}
                onChange={(e) => setSpendCampaign(e.target.value)}
                placeholder="Kampaniya (masalan: rivomall)"
                className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900"
              />
              <datalist id="utm-campaigns-list">
                {data?.targetolog.assigned_campaigns.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              <input
                required
                type="date"
                value={spendDate}
                onChange={(e) => setSpendDate(e.target.value)}
                className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900"
              />
              <input
                required
                type="number"
                min={1}
                step="0.01"
                value={spendAmount}
                onChange={(e) => setSpendAmount(e.target.value)}
                placeholder="Summa (so‘m)"
                className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900"
              />
              <input
                value={spendNote}
                onChange={(e) => setSpendNote(e.target.value)}
                placeholder="Izoh (ixtiyoriy)"
                className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900"
              />
              <button
                type="submit"
                disabled={spendBusy}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-pink-600 px-3 py-2 text-xs font-semibold text-white hover:bg-pink-700 disabled:opacity-60"
              >
                {spendBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                Qo‘shish
              </button>
            </form>

            {spends.length === 0 ? (
              <p className="py-6 text-center text-sm text-zinc-500">Hozircha xarajatlar kiritilmagan.</p>
            ) : (
              <div className="divide-y divide-zinc-100 text-xs dark:divide-zinc-800">
                {spends.map((sp) => (
                  <div key={sp.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div>
                      <p className="font-semibold">
                        {sp.utm_campaign} • {sp.spend_date}
                      </p>
                      {sp.note && <p className="text-[11px] text-zinc-400">{sp.note}</p>}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-amber-600">{formatPrice(sp.amount)}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteSpend(sp.id)}
                        className="rounded-lg p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Explicit cancelled rule reminder */}
      <p className="flex items-center gap-1.5 text-xs text-zinc-400">
        <XCircle className="h-3.5 w-3.5 text-rose-400" />
        Bekor qilingan buyurtmalar sotuvlar summasi va targetolog komissiyasiga qo‘shilmaydi.
      </p>
    </div>
  );
}
