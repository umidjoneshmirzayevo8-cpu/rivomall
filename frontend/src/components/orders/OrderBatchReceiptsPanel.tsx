"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Layers,
  Loader2,
  MapPin,
  Package,
  Phone,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Truck,
  X,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import {
  formatDateTime,
  formatPrice,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
} from "@/lib/format";
import {
  printBatchOrderReceipts,
  printOrderReceipt,
  type ReceiptPrintLayout,
} from "@/lib/printOrder";
import { useToast } from "@/store/ToastContext";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { BatchReceiptsResponse, OrderStatus } from "@/types";

interface OrderBatchReceiptsPanelProps {
  printedBy: string;
  accent?: "orange" | "indigo";
}

const STATUS_FILTER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "ALL", label: "Barchasi" },
  { value: "ACTIVE", label: "Faol (bekor qilinmagan)" },
  { value: "NEW", label: ORDER_STATUS_META.NEW.label },
  { value: "CONFIRMED", label: ORDER_STATUS_META.CONFIRMED.label },
  { value: "PREPARING", label: ORDER_STATUS_META.PREPARING.label },
  { value: "ASSIGNED", label: ORDER_STATUS_META.ASSIGNED.label },
  { value: "ON_THE_WAY", label: ORDER_STATUS_META.ON_THE_WAY.label },
  { value: "DELIVERED", label: ORDER_STATUS_META.DELIVERED.label },
];

const PREVIEW_STEP = 40;

export function OrderBatchReceiptsPanel({
  printedBy,
  accent = "orange",
}: OrderBatchReceiptsPanelProps) {
  const { showToast } = useToast();

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedProductKey, setSelectedProductKey] = useState("");
  const [selectedRegion, setSelectedRegion] = useState("");
  const [selectedCity, setSelectedCity] = useState("");
  const [printLayout, setPrintLayout] = useState<ReceiptPrintLayout>("thermal");
  const [visibleCount, setVisibleCount] = useState(PREVIEW_STEP);

  const [data, setData] = useState<BatchReceiptsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [printingBusy, setPrintingBusy] = useState(false);

  const isIndigo = accent === "indigo";
  const activePillCls = isIndigo
    ? "bg-indigo-600 text-white border-indigo-600"
    : "bg-orange-500 text-white border-orange-500";
  const accentBtnCls = isIndigo
    ? "border-indigo-500/45 bg-indigo-500/15 text-indigo-600 hover:border-indigo-500/75 hover:bg-indigo-500/25 dark:border-indigo-400/40 dark:text-indigo-300"
    : "border-orange-500/45 bg-orange-500/15 text-orange-600 hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:text-orange-300";
  const selectedRowCls = isIndigo
    ? "bg-indigo-50/80 dark:bg-indigo-950/30"
    : "bg-orange-50/80 dark:bg-orange-950/30";
  const selectedBadgeCls = isIndigo
    ? "text-indigo-600 dark:text-indigo-400"
    : "text-orange-600 dark:text-orange-400";

  const buildQueryParams = useCallback(
    (overrides?: {
      productKey?: string;
      region?: string;
      city?: string;
      limit?: number;
    }) => {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());
      if (dateFrom) params.set("date_from", dateFrom);
      if (dateTo) params.set("date_to", dateTo);

      const pKey =
        overrides?.productKey !== undefined
          ? overrides.productKey
          : selectedProductKey;
      const reg =
        overrides?.region !== undefined ? overrides.region : selectedRegion;
      const cit = overrides?.city !== undefined ? overrides.city : selectedCity;

      if (pKey) params.set("product_key", pKey);
      if (reg) params.set("region", reg);
      if (cit) params.set("city", cit);
      params.set("limit", String(overrides?.limit ?? 300));
      return params;
    },
    [
      statusFilter,
      search,
      dateFrom,
      dateTo,
      selectedProductKey,
      selectedRegion,
      selectedCity,
    ]
  );

  const loadBatchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = buildQueryParams();
      const res = await apiRequest<BatchReceiptsResponse>(
        `/orders/admin/batch-receipts/?${params.toString()}`
      );
      setData(res);
      setVisibleCount(PREVIEW_STEP);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : "Buyurtmalarni guruhlashda xatolik yuz berdi",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams, showToast]);

  useEffect(() => {
    loadBatchData();
  }, [loadBatchData]);

  const activeRegionObj =
    data?.regions.find((r) => r.region === selectedRegion) || null;
  const selectedProductObj =
    data?.products.find((p) => p.product_key === selectedProductKey) || null;

  const handleSelectRegion = (regionName: string) => {
    if (selectedRegion === regionName) {
      setSelectedRegion("");
      setSelectedCity("");
    } else {
      setSelectedRegion(regionName);
      setSelectedCity("");
    }
  };

  const handleSelectProduct = (productKey: string) => {
    setSelectedProductKey((prev) => (prev === productKey ? "" : productKey));
  };

  const executeBatchPrint = async (overrides?: {
    productKey?: string;
    region?: string;
    city?: string;
    title?: string;
  }) => {
    setPrintingBusy(true);
    try {
      const pKey =
        overrides?.productKey !== undefined
          ? overrides.productKey
          : selectedProductKey;
      const reg =
        overrides?.region !== undefined ? overrides.region : selectedRegion;
      const cit = overrides?.city !== undefined ? overrides.city : selectedCity;

      // Reuse already loaded orders when they represent the exact complete result set
      const sameFilters =
        pKey === selectedProductKey &&
        reg === selectedRegion &&
        cit === selectedCity;
      let ordersToPrint =
        sameFilters &&
        data &&
        data.summary.filtered_orders_count <= data.orders.length
          ? data.orders
          : null;

      if (!ordersToPrint) {
        const params = buildQueryParams({
          productKey: pKey,
          region: reg,
          city: cit,
          limit: 5000,
        });
        const fullRes = await apiRequest<BatchReceiptsResponse>(
          `/orders/admin/batch-receipts/?${params.toString()}`
        );
        ordersToPrint = fullRes.orders;
      }

      if (!ordersToPrint || ordersToPrint.length === 0) {
        showToast("Chop etish uchun mos buyurtma topilmadi", "error");
        return;
      }

      const titleParts = [
        overrides?.title ||
          (pKey && selectedProductObj ? selectedProductObj.product_name : "Buyurtmalar"),
        reg || "Barcha hududlar",
        cit || "",
      ].filter(Boolean);

      printBatchOrderReceipts(ordersToPrint, {
        printedBy,
        layout: printLayout,
        title: titleParts.join(" — "),
        onStatusUpdated: () => {
          showToast("Chop etilgan buyurtmalar avtomatik 'Tayyorlanmoqda' holatiga o‘tdi", "success");
          loadBatchData();
        },
      });
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : "Ommaviy chop etishda xatolik yuz berdi",
        "error"
      );
    } finally {
      setPrintingBusy(false);
    }
  };

  const summary = data?.summary;
  const visibleOrders = (data?.orders || []).slice(0, visibleCount);
  const hasMorePreview = (data?.orders.length || 0) > visibleCount;

  return (
    <div className="space-y-6">
      {/* Top Filters & Print Controls */}
      <div className="rounded-3xl border border-zinc-200/80 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid flex-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Mahsulot, mijoz, hudud, #ID..."
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pl-9 pr-3 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            >
              {STATUS_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Holat: {opt.label}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              title="Sanadan"
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title="Sanagacha"
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Print format toggle */}
            <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-50 p-1 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-950">
              <button
                type="button"
                onClick={() => setPrintLayout("thermal")}
                className={`rounded-lg px-2.5 py-1.5 transition ${
                  printLayout === "thermal"
                    ? activePillCls
                    : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                }`}
              >
                Termo 105×68
              </button>
              <button
                type="button"
                onClick={() => setPrintLayout("a4")}
                className={`rounded-lg px-2.5 py-1.5 transition ${
                  printLayout === "a4"
                    ? activePillCls
                    : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                }`}
              >
                A4 (2×N chek)
              </button>
            </div>

            <button
              type="button"
              onClick={loadBatchData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Yangilash
            </button>
          </div>
        </div>

        {/* Summary KPIs + Bulk Print Action Bar */}
        <div className="mt-4 flex flex-col gap-3 border-t border-zinc-100 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
            <span className="rounded-xl bg-zinc-100 px-3 py-1.5 font-semibold dark:bg-zinc-800">
              Cheklar:{" "}
              <strong className={selectedBadgeCls}>
                {summary?.filtered_orders_count ?? 0} ta
              </strong>
            </span>
            <span className="rounded-xl bg-zinc-100 px-3 py-1.5 font-semibold dark:bg-zinc-800">
              Jami dona:{" "}
              <strong>{summary?.total_quantity ?? 0} dona</strong>
            </span>
            <span className="rounded-xl bg-zinc-100 px-3 py-1.5 font-semibold dark:bg-zinc-800">
              Summa:{" "}
              <strong className="text-emerald-600 dark:text-emerald-400">
                {formatPrice(summary?.total_amount ?? 0)}
              </strong>
            </span>
            {(selectedProductKey || selectedRegion || selectedCity) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedProductKey("");
                  setSelectedRegion("");
                  setSelectedCity("");
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-500 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                <X className="h-3.5 w-3.5" />
                Filtrni tozalash
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {(selectedRegion || selectedCity) &&
              (summary?.all_regions_orders_count ?? 0) >
                (summary?.filtered_orders_count ?? 0) && (
                <button
                  type="button"
                  disabled={printingBusy}
                  onClick={() =>
                    executeBatchPrint({
                      region: "",
                      city: "",
                      title: selectedProductObj
                        ? `${selectedProductObj.product_name} (Barcha hududlar)`
                        : "Barcha hududlar",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Barchasini chop etish ({summary?.all_regions_orders_count} ta)
                </button>
              )}

            <button
              type="button"
              disabled={printingBusy || (summary?.filtered_orders_count ?? 0) === 0}
              onClick={() => executeBatchPrint()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-40 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              {printingBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Printer className="h-3.5 w-3.5" />
              )}
              {selectedRegion || selectedCity
                ? `Tanlangan hududni chop etish (${summary?.filtered_orders_count ?? 0} ta)`
                : `Barchasini chop etish (${summary?.filtered_orders_count ?? 0} ta)`}
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-3xl border border-zinc-200/80 bg-white py-14 text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span>Buyurtmalar mahsulot va hududlar bo‘yicha saralanmoqda...</span>
        </div>
      ) : (
        <>
          {/* 1) Region & City Auto-Grouping Panel */}
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-white">
                <MapPin className={`h-4 w-4 ${selectedBadgeCls}`} />
                Hududlar (viloyat va shaharlar) bo‘yicha guruhlash
              </h2>
              <span className="text-xs text-zinc-500">
                {data?.regions.length ?? 0} ta hudud
                {selectedProductObj
                  ? ` • Mahsulot: ${selectedProductObj.product_name}`
                  : ""}
              </span>
            </div>

            {!data || data.regions.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Tanlangan mezon bo‘yicha hududlar topilmadi.
              </p>
            ) : (
              <div className="space-y-3">
                {/* Regions Pills */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRegion("");
                      setSelectedCity("");
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      selectedRegion === ""
                        ? activePillCls
                        : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Barcha hududlar
                    <span className="rounded-full bg-black/10 px-2 py-0.5 text-[11px] font-bold dark:bg-white/15">
                      {summary?.all_regions_orders_count ?? 0}
                    </span>
                  </button>

                  {data.regions.map((reg) => {
                    const isSelected = selectedRegion === reg.region;
                    return (
                      <div
                        key={reg.region}
                        className={`inline-flex items-center overflow-hidden rounded-xl border transition ${
                          isSelected
                            ? activePillCls
                            : "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectRegion(reg.region)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold hover:opacity-90"
                        >
                          <span>{reg.region}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              isSelected
                                ? "bg-white/20 text-white"
                                : "bg-zinc-200/80 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
                            }`}
                          >
                            {reg.orders_count}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={printingBusy}
                          onClick={() =>
                            executeBatchPrint({
                              region: reg.region,
                              city: "",
                            })
                          }
                          title={`${reg.region} buyurtmalarini chop etish`}
                          className={`border-l px-2.5 py-2 text-xs transition hover:bg-black/10 disabled:opacity-40 dark:hover:bg-white/10 ${
                            isSelected
                              ? "border-white/25 text-white"
                              : "border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400"
                          }`}
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Cities / Districts Drilldown */}
                {activeRegionObj && activeRegionObj.cities.length > 0 && (
                  <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/60">
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                      {activeRegionObj.region} — shahar va tumanlar:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedCity("")}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                          selectedCity === ""
                            ? activePillCls
                            : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                        }`}
                      >
                        Barchasi ({activeRegionObj.orders_count})
                      </button>

                      {activeRegionObj.cities.map((c) => {
                        const isCitySelected = selectedCity === c.city;
                        return (
                          <div
                            key={c.city}
                            className={`inline-flex items-center overflow-hidden rounded-lg border transition ${
                              isCitySelected
                                ? activePillCls
                                : "border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedCity(isCitySelected ? "" : c.city)
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium"
                            >
                              <span>{c.city}</span>
                              <span
                                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                  isCitySelected
                                    ? "bg-white/20 text-white"
                                    : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                                }`}
                              >
                                {c.orders_count}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={printingBusy}
                              onClick={() =>
                                executeBatchPrint({
                                  region: activeRegionObj.region,
                                  city: c.city,
                                })
                              }
                              title={`${c.city} buyurtmalarini chop etish`}
                              className={`border-l px-2 py-1.5 text-xs transition hover:bg-black/10 dark:hover:bg-white/10 ${
                                isCitySelected
                                  ? "border-white/25 text-white"
                                  : "border-zinc-200 text-zinc-500 dark:border-zinc-800"
                              }`}
                            >
                              <Printer className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2) Products Summary Table */}
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-white">
                  <Package className={`h-4 w-4 ${selectedBadgeCls}`} />
                  Mahsulotlar bo‘yicha jami buyurtmalar
                </h2>
                <p className="text-xs text-zinc-500">
                  Bir xil mahsulotdan kelgan barcha cheklarni ko‘rish uchun mahsulot ustiga bosing
                </p>
              </div>
              {selectedProductKey && (
                <button
                  type="button"
                  onClick={() => setSelectedProductKey("")}
                  className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ${accentBtnCls}`}
                >
                  <X className="h-3.5 w-3.5" />
                  Barcha mahsulotlarni ko‘rsatish
                </button>
              )}
            </div>

            {!data || data.products.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-500">
                Mahsulotlar bo‘yicha buyurtmalar topilmadi.
              </p>
            ) : (
              <>
                {/* Mobile Product Cards */}
                <div className="space-y-2.5 md:hidden">
                  {data.products.map((prod) => {
                    const isSelected = selectedProductKey === prod.product_key;
                    return (
                      <div
                        key={prod.product_key}
                        className={`rounded-2xl border p-3.5 transition ${
                          isSelected
                            ? `${selectedRowCls} border-orange-400/60 dark:border-orange-500/50`
                            : "border-zinc-200/80 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-950/60"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleSelectProduct(prod.product_key)}
                            className="text-left"
                          >
                            <p className="font-bold text-zinc-900 dark:text-white">
                              {prod.product_name}
                            </p>
                            <p className="text-[11px] text-zinc-400">
                              SKU: {prod.product_sku || "—"} • {prod.regions_count} ta hudud
                            </p>
                          </button>
                          <span className={`shrink-0 text-xs font-extrabold ${selectedBadgeCls}`}>
                            {prod.orders_count} ta buyurtma
                          </span>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between text-xs">
                          <span className="text-zinc-500">
                            Dona narxi: {formatPrice(prod.unit_price)} •{" "}
                            {prod.total_quantity} dona
                          </span>
                          <span className="font-extrabold text-zinc-900 dark:text-white">
                            {formatPrice(prod.total_amount)}
                          </span>
                        </div>

                        <div className="mt-2.5 flex gap-2 border-t border-zinc-200/70 pt-2.5 dark:border-zinc-800">
                          <button
                            type="button"
                            onClick={() => handleSelectProduct(prod.product_key)}
                            className={`flex-1 rounded-xl border py-1.5 text-xs font-semibold ${
                              isSelected ? activePillCls : accentBtnCls
                            }`}
                          >
                            {isSelected ? "Tanlangan" : "Cheklarni ko‘rish"}
                          </button>
                          <button
                            type="button"
                            disabled={printingBusy}
                            onClick={() =>
                              executeBatchPrint({
                                productKey: prod.product_key,
                                title: prod.product_name,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-white dark:text-zinc-900"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Chop etish
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-zinc-100 text-xs uppercase text-zinc-400 dark:border-zinc-800">
                      <tr>
                        <th className="py-2.5 pr-4">Mahsulot</th>
                        <th className="py-2.5 pr-4">Buyurtmalar soni</th>
                        <th className="py-2.5 pr-4">Dona narxi</th>
                        <th className="py-2.5 pr-4">Umumiy summa</th>
                        <th className="py-2.5 pr-4">Hududlar</th>
                        <th className="py-2.5 text-right">Cheklar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                      {data.products.map((prod) => {
                        const isSelected =
                          selectedProductKey === prod.product_key;
                        return (
                          <tr
                            key={prod.product_key}
                            className={`transition ${
                              isSelected
                                ? selectedRowCls
                                : "hover:bg-zinc-50/80 dark:hover:bg-zinc-950/60"
                            }`}
                          >
                            <td className="py-3 pr-4">
                              <button
                                type="button"
                                onClick={() =>
                                  handleSelectProduct(prod.product_key)
                                }
                                className="text-left"
                              >
                                <p className="font-semibold text-zinc-900 dark:text-white">
                                  {prod.product_name}
                                </p>
                                <p className="text-xs text-zinc-400">
                                  SKU: {prod.product_sku || "—"}
                                </p>
                              </button>
                            </td>
                            <td className="py-3 pr-4">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${accentBtnCls}`}
                              >
                                {prod.orders_count} ta buyurtma ({prod.total_quantity} dona)
                              </span>
                            </td>
                            <td className="py-3 pr-4 text-xs font-medium text-zinc-600 dark:text-zinc-300">
                              {formatPrice(prod.unit_price)}
                            </td>
                            <td className="py-3 pr-4 font-extrabold text-zinc-900 dark:text-white">
                              {formatPrice(prod.total_amount)}
                            </td>
                            <td className="py-3 pr-4 text-xs text-zinc-500">
                              {prod.regions_count} ta hudud
                            </td>
                            <td className="py-3 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSelectProduct(prod.product_key)
                                  }
                                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                                    isSelected ? activePillCls : accentBtnCls
                                  }`}
                                >
                                  {isSelected ? "Tanlangan ✓" : "Cheklarni ochish"}
                                </button>
                                <button
                                  type="button"
                                  disabled={printingBusy}
                                  onClick={() =>
                                    executeBatchPrint({
                                      productKey: prod.product_key,
                                      title: prod.product_name,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                                >
                                  <Printer className="h-3.5 w-3.5" />
                                  Chop etish
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {/* 3) Individual Receipts Grid */}
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-white">
                  <CheckCircle2 className={`h-4 w-4 ${selectedBadgeCls}`} />
                  Alohida buyurtma cheklari ({summary?.filtered_orders_count ?? 0} ta)
                </h2>
                <p className="text-xs text-zinc-500">
                  {selectedProductObj
                    ? `Mahsulot: ${selectedProductObj.product_name}`
                    : "Barcha mahsulotlar"}{" "}
                  • {selectedRegion || "Barcha hududlar"}
                  {selectedCity ? ` / ${selectedCity}` : ""}
                </p>
              </div>
              {summary &&
                summary.filtered_orders_count > summary.returned_orders_count && (
                  <span className="rounded-xl bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                    Oldindan ko‘rishda {summary.returned_orders_count} ta ko‘rsatilmoqda —
                    chop etishda barcha {summary.filtered_orders_count} ta chek chiqadi.
                  </span>
                )}
            </div>

            {visibleOrders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-200 py-12 text-center dark:border-zinc-800">
                <Package className="mx-auto h-9 w-9 text-zinc-300" />
                <p className="mt-2 text-sm text-zinc-500">
                  Tanlangan filtrlar bo‘yicha buyurtmalar topilmadi.
                </p>
              </div>
            ) : (
              <>
                <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
                  {visibleOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="flex flex-col justify-between rounded-2xl border border-zinc-200/90 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60"
                    >
                      <div className="space-y-3">
                        {/* Receipt Card Header */}
                        <div className="flex items-start justify-between gap-2 border-b border-zinc-200/70 pb-2.5 dark:border-zinc-800">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-zinc-900 dark:text-white">
                                #{ord.order_number}
                              </span>
                              <StatusBadge status={ord.status as OrderStatus} />
                            </div>
                            <p className="mt-0.5 text-[11px] text-zinc-400">
                              {formatDateTime(ord.created_at)}
                            </p>
                          </div>
                          {ord.qr_code_image ? (
                            <img
                              src={ord.qr_code_image}
                              alt="QR"
                              className="h-11 w-11 shrink-0 rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-700"
                            />
                          ) : (
                            <QrCode className="h-8 w-8 shrink-0 text-zinc-300" />
                          )}
                        </div>

                        {/* Customer & Location */}
                        <div className="space-y-1 text-xs">
                          <p className="font-bold text-zinc-900 dark:text-white">
                            {ord.customer_name}
                          </p>
                          <a
                            href={`tel:${ord.customer_phone}`}
                            className={`inline-flex items-center gap-1 font-semibold hover:underline ${selectedBadgeCls}`}
                          >
                            <Phone className="h-3 w-3" />
                            {ord.customer_phone}
                          </a>
                          {ord.customer_phone_secondary && (
                            <span className="ml-2 text-zinc-500">
                              / {ord.customer_phone_secondary}
                            </span>
                          )}
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {ord.delivery_region && (
                              <span className="rounded-md bg-zinc-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                                {ord.delivery_region}
                              </span>
                            )}
                            {ord.delivery_city && (
                              <span className="rounded-md bg-zinc-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                                {ord.delivery_city}
                              </span>
                            )}
                          </div>
                          <p className="text-zinc-600 dark:text-zinc-300">
                            📍 {ord.delivery_address}
                            {ord.delivery_landmark
                              ? ` (${ord.delivery_landmark})`
                              : ""}
                          </p>
                          {ord.notes && (
                            <p className="text-amber-600 dark:text-amber-400">
                              Izoh: {ord.notes}
                            </p>
                          )}
                        </div>

                        {/* Items */}
                        <div className="rounded-xl border border-zinc-200/80 bg-white p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-900">
                          <div className="space-y-1">
                            {ord.items?.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-start justify-between gap-2"
                              >
                                <span className="font-medium text-zinc-800 dark:text-zinc-200">
                                  {item.product_name_snapshot} × {item.quantity}
                                </span>
                                <span className="shrink-0 font-semibold">
                                  {formatPrice(item.total_price_snapshot)}
                                </span>
                              </div>
                            ))}
                          </div>
                          <div className="mt-2 flex items-center justify-between border-t border-zinc-100 pt-1.5 text-xs dark:border-zinc-800">
                            <span className="text-zinc-500">
                              {PAYMENT_METHOD_LABEL[ord.payment_method]} •{" "}
                              {PAYMENT_STATUS_LABEL[ord.payment_status]}
                            </span>
                            <span className="text-sm font-extrabold text-zinc-900 dark:text-white">
                              {formatPrice(ord.final_amount)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Receipt Footer Action */}
                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-200/70 pt-2.5 text-xs dark:border-zinc-800">
                        <span className="inline-flex items-center gap-1 truncate text-zinc-500">
                          <Truck className="h-3.5 w-3.5 shrink-0" />
                          {ord.courier_name || "Kuryer biriktirilmagan"}
                        </span>
                        <button
                          type="button"
                          onClick={() => printOrderReceipt(ord, printedBy)}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Chop etish
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {hasMorePreview && (
                  <div className="mt-5 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((c) => c + PREVIEW_STEP)}
                      className={`rounded-xl border px-5 py-2 text-xs font-semibold transition ${accentBtnCls}`}
                    >
                      Yana ko‘rsatish ({(data?.orders.length || 0) - visibleCount} ta qoldi)
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
