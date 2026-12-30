"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  Copy,
  Eye,
  Info,
  MousePointerClick,
  Package,
  RefreshCw,
  ShoppingBag,
  Target,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { formatDateTime, formatPrice } from "@/lib/format";
import { useToast } from "@/store/ToastContext";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { OrderStatus } from "@/types";

interface ContentStat {
  utm_content: string;
  visits: number;
  unique_visitors: number;
  orders_count: number;
  cancelled_orders_excluded: number;
  items_count: number;
  revenue: string;
  conversion_rate: number;
}

interface CampaignOrder {
  id: string;
  order_number: string;
  status: OrderStatus;
  customer_name: string;
  customer_phone: string;
  delivery_region: string;
  items_count: number;
  final_amount: string;
  utm_source: string;
  utm_campaign: string;
  utm_content: string;
  ad_first_visit_at: string | null;
  created_at: string;
}

interface CampaignStat {
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  visits: number;
  unique_visitors: number;
  orders_count: number;
  delivered_orders: number;
  in_progress_orders: number;
  cancelled_orders_excluded: number;
  items_count: number;
  revenue: string;
  conversion_rate: number;
  contents: ContentStat[];
  orders?: CampaignOrder[];
}

interface TargetAnalyticsResponse {
  date_range: { preset: string; date_from: string; date_to: string };
  available_sources: string[];
  summary: {
    total_visits: number;
    unique_visitors: number;
    total_orders: number;
    delivered_orders: number;
    in_progress_orders: number;
    cancelled_orders_excluded: number;
    total_items: number;
    total_revenue: string;
    conversion_rate: number;
  };
  campaigns: CampaignStat[];
  selected_campaign_detail: CampaignStat | null;
}

const DATE_PRESETS = [
  { id: "today", label: "Bugun" },
  { id: "yesterday", label: "Kecha" },
  { id: "7d", label: "Oxirgi 7 kun" },
  { id: "30d", label: "Oxirgi 30 kun" },
  { id: "this_month", label: "Joriy oy" },
  { id: "all", label: "Barchasi" },
];

export default function AdminTargetAnalyticsPage() {
  const { showToast } = useToast();

  const [preset, setPreset] = useState("30d");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [data, setData] = useState<TargetAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [detailCampaign, setDetailCampaign] = useState<CampaignStat | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const buildParams = useCallback(
    (extraCampaign?: string) => {
      const p = new URLSearchParams();
      if (dateFrom || dateTo) {
        if (dateFrom) p.set("date_from", dateFrom);
        if (dateTo) p.set("date_to", dateTo);
      } else {
        p.set("preset", preset);
      }
      if (sourceFilter) p.set("source", sourceFilter);
      if (extraCampaign) p.set("campaign", extraCampaign);
      return p;
    },
    [preset, dateFrom, dateTo, sourceFilter]
  );

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<TargetAnalyticsResponse>(
        `/orders/admin/target-analytics/?${buildParams().toString()}`
      );
      setData(res);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Statistika yuklanmadi",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [buildParams, showToast]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const openCampaignDetail = async (campaignName: string) => {
    setDetailLoading(true);
    try {
      const res = await apiRequest<TargetAnalyticsResponse>(
        `/orders/admin/target-analytics/?${buildParams(campaignName).toString()}`
      );
      if (res.selected_campaign_detail) {
        setDetailCampaign(res.selected_campaign_detail);
      }
    } catch {
      showToast("Kampaniya tafsilotini yuklab bo‘lmadi", "error");
    } finally {
      setDetailLoading(false);
    }
  };

  const copyUtmTemplate = (campaign: string) => {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "https://rivomall.uz";
    const url = `${origin}/?utm_source=instagram&utm_medium=paid&utm_campaign=${encodeURIComponent(
      campaign
    )}`;
    navigator.clipboard?.writeText(url).then(() => {
      showToast("Reklama havolasi nusxalandi!", "success");
    });
  };

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-500 to-orange-500 text-white shadow-sm">
            <Target className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
              Instagram Target Analytics
            </h1>
            <p className="text-sm text-zinc-500">
              UTM reklamalar bo‘yicha tashriflar, buyurtmalar va sof sotuvlar statistikasi
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadAnalytics}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Yangilash
        </button>
      </div>

      {/* Date & Source Filter Bar */}
      <div className="space-y-3 rounded-3xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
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
                    ? "bg-orange-500 text-white"
                    : "border border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
            <Calendar className="h-3.5 w-3.5" />
            <span>Sana oralig‘i:</span>
          </div>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
          />
          <span className="text-xs text-zinc-400">—</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
          />

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="ml-auto rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
          >
            <option value="">Barcha manbalar</option>
            <option value="instagram">instagram</option>
            {(data?.available_sources || [])
              .filter((s) => s && s !== "instagram")
              .map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
          </select>
        </div>
      </div>

      {/* KPI Cards */}
      {summary && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              {
                label: "Jami kirganlar",
                value: summary.total_visits.toLocaleString("uz-UZ"),
                icon: MousePointerClick,
                tone: "text-sky-600 bg-sky-50 dark:bg-sky-950/50",
              },
              {
                label: "Noyob foydalanuvchilar",
                value: summary.unique_visitors.toLocaleString("uz-UZ"),
                icon: Users,
                tone: "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50",
              },
              {
                label: "Buyurtmalar (haqiqiy)",
                value: summary.total_orders.toLocaleString("uz-UZ"),
                icon: ShoppingBag,
                tone: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50",
              },
              {
                label: "Mahsulotlar soni",
                value: `${summary.total_items} dona`,
                icon: Package,
                tone: "text-amber-600 bg-amber-50 dark:bg-amber-950/50",
              },
              {
                label: "Umumiy summa",
                value: formatPrice(summary.total_revenue),
                icon: Wallet,
                tone: "text-orange-600 bg-orange-50 dark:bg-orange-950/50",
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-2xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-500">
                    {card.label}
                  </span>
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${card.tone}`}
                  >
                    <card.icon className="h-3.5 w-3.5" />
                  </span>
                </div>
                <p className="mt-2 text-lg font-extrabold text-zinc-900 dark:text-white">
                  {card.value}
                </p>
              </div>
            ))}
          </div>

          {/* Cancelled Exclusion & Status Breakdown Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 bg-zinc-50 px-4 py-3 text-xs dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                <Info className="h-4 w-4 text-sky-500" />
                Jarayonda: <strong>{summary.in_progress_orders}</strong>
              </span>
              <span className="text-emerald-600 dark:text-emerald-400">
                Yetkazilgan: <strong>{summary.delivered_orders}</strong>
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 font-semibold text-rose-600 dark:text-rose-400">
              <XCircle className="h-4 w-4" />
              Bekor qilingan (hisobga olinmagan): {summary.cancelled_orders_excluded} ta
            </span>
          </div>
        </>
      )}

      {/* Campaigns Table */}
      <div className="rounded-3xl border border-zinc-200/80 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-zinc-900 dark:text-white">
            Har bir reklama (UTM kampaniya) bo‘yicha statistika
          </h2>
          <button
            type="button"
            onClick={() => copyUtmTemplate("rivomall")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300"
          >
            <Copy className="h-3.5 w-3.5" />
            Namuna UTM havola nusxalash
          </button>
        </div>

        {loading ? (
          <p className="py-10 text-center text-sm text-zinc-500">Yuklanmoqda...</p>
        ) : !data || data.campaigns.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-200 p-10 text-center dark:border-zinc-800">
            <Target className="mx-auto h-10 w-10 text-zinc-300" />
            <p className="mt-3 text-sm font-medium text-zinc-500">
              Tanlangan sana oralig‘ida UTM reklama ma’lumotlari topilmadi.
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Reklama havolasi namunasi:{" "}
              <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono dark:bg-zinc-800">
                /?utm_source=instagram&amp;utm_medium=paid&amp;utm_campaign=rivomall
              </code>
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-100 text-xs uppercase text-zinc-400 dark:border-zinc-800">
                <tr>
                  <th className="py-3 pr-4">Reklama</th>
                  <th className="py-3 pr-4">Manba</th>
                  <th className="py-3 pr-4 text-right">Kirganlar</th>
                  <th className="py-3 pr-4 text-right">Noyob</th>
                  <th className="py-3 pr-4 text-right">Buyurtmalar</th>
                  <th className="py-3 pr-4 text-right">Mahsulotlar</th>
                  <th className="py-3 pr-4 text-right">Summa</th>
                  <th className="py-3 text-right">Batafsil</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {data.campaigns.map((camp) => (
                  <tr
                    key={`${camp.utm_source}:${camp.utm_campaign}`}
                    className="cursor-pointer transition hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                    onClick={() => openCampaignDetail(camp.utm_campaign)}
                  >
                    <td className="py-3 pr-4">
                      <p className="font-bold text-zinc-900 dark:text-white">
                        {camp.utm_campaign}
                      </p>
                      {camp.cancelled_orders_excluded > 0 && (
                        <p className="text-[11px] text-rose-500">
                          {camp.cancelled_orders_excluded} ta bekor qilingan (hisoblanmadi)
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <span className="rounded-lg bg-pink-50 px-2 py-0.5 text-xs font-semibold text-pink-600 dark:bg-pink-950/40 dark:text-pink-300">
                        {camp.utm_source}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-right font-medium">{camp.visits}</td>
                    <td className="py-3 pr-4 text-right text-zinc-500">
                      {camp.unique_visitors}
                    </td>
                    <td className="py-3 pr-4 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      {camp.orders_count}
                    </td>
                    <td className="py-3 pr-4 text-right">{camp.items_count} dona</td>
                    <td className="py-3 pr-4 text-right font-bold">
                      {formatPrice(camp.revenue)}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        disabled={detailLoading}
                        onClick={(e) => {
                          e.stopPropagation();
                          openCampaignDetail(camp.utm_campaign);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 px-2.5 py-1 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Ko‘rish
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Campaign Detail Modal */}
      <Modal
        open={Boolean(detailCampaign)}
        onClose={() => setDetailCampaign(null)}
        title={
          detailCampaign
            ? `Reklama: ${detailCampaign.utm_campaign} (${detailCampaign.utm_source})`
            : ""
        }
        maxWidth="max-w-3xl"
      >
        {detailCampaign && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-2xl bg-zinc-50 p-3 dark:bg-zinc-950">
                <p className="text-[11px] text-zinc-500">Kirganlar / Noyob</p>
                <p className="mt-0.5 text-sm font-extrabold">
                  {detailCampaign.visits} / {detailCampaign.unique_visitors}
                </p>
              </div>
              <div className="rounded-2xl bg-emerald-50/70 p-3 dark:bg-emerald-950/30">
                <p className="text-[11px] text-emerald-600">Buyurtmalar</p>
                <p className="mt-0.5 text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                  {detailCampaign.orders_count} ta ({detailCampaign.items_count} dona)
                </p>
              </div>
              <div className="rounded-2xl bg-orange-50/70 p-3 dark:bg-orange-950/30">
                <p className="text-[11px] text-orange-600">Umumiy summa</p>
                <p className="mt-0.5 text-sm font-extrabold text-orange-700 dark:text-orange-300">
                  {formatPrice(detailCampaign.revenue)}
                </p>
              </div>
              <div className="rounded-2xl bg-rose-50/70 p-3 dark:bg-rose-950/30">
                <p className="text-[11px] text-rose-600">Bekor qilingan</p>
                <p className="mt-0.5 text-sm font-extrabold text-rose-700 dark:text-rose-300">
                  {detailCampaign.cancelled_orders_excluded} ta (hisoblanmadi)
                </p>
              </div>
            </div>

            {/* Breakdown by utm_content */}
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase text-zinc-400">
                Kontent (utm_content) bo‘yicha taqsimot
              </h3>
              <div className="overflow-x-auto rounded-2xl border border-zinc-200 dark:border-zinc-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-950">
                    <tr>
                      <th className="px-3 py-2">Kontent</th>
                      <th className="px-3 py-2 text-right">Kirganlar</th>
                      <th className="px-3 py-2 text-right">Buyurtmalar</th>
                      <th className="px-3 py-2 text-right">Mahsulotlar</th>
                      <th className="px-3 py-2 text-right">Summa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {detailCampaign.contents.map((ct) => (
                      <tr key={ct.utm_content}>
                        <td className="px-3 py-2 font-medium">{ct.utm_content}</td>
                        <td className="px-3 py-2 text-right">{ct.visits}</td>
                        <td className="px-3 py-2 text-right font-bold text-emerald-600">
                          {ct.orders_count}
                        </td>
                        <td className="px-3 py-2 text-right">{ct.items_count} dona</td>
                        <td className="px-3 py-2 text-right font-semibold">
                          {formatPrice(ct.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Attributed Valid Orders */}
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase text-zinc-400">
                Haqiqiy buyurtmalar ro‘yxati ({detailCampaign.orders?.length || 0})
              </h3>
              {!detailCampaign.orders || detailCampaign.orders.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  Hozircha bekor qilinmagan buyurtmalar yo‘q.
                </p>
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {detailCampaign.orders.map((ord) => (
                    <div
                      key={ord.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold">#{ord.order_number}</span>
                          <StatusBadge status={ord.status} />
                        </div>
                        <p className="mt-1 text-zinc-600 dark:text-zinc-400">
                          {ord.customer_name} • {ord.customer_phone} •{" "}
                          {ord.delivery_region}
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-400">
                          Birinchi kirish: {formatDateTime(ord.ad_first_visit_at)} •
                          Buyurtma: {formatDateTime(ord.created_at)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-extrabold text-zinc-900 dark:text-white">
                          {formatPrice(ord.final_amount)}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {ord.items_count} dona
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
