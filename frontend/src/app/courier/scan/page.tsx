"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Camera,
  CheckCircle2,
  History,
  Package,
  QrCode,
  RotateCcw,
  Search,
  Truck,
  Wallet,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { formatDateTime, formatPrice } from "@/lib/format";
import { useToast } from "@/store/ToastContext";
import { QrScannerBox } from "@/components/ui/QrScannerBox";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { CourierScanResponse, ScanHistoryItem } from "@/types";

type ScanMode = "dispatch" | "deliver" | "return" | "inspect";

const SCAN_MODES: Array<{
  id: ScanMode;
  label: string;
  desc: string;
  btnClass: string;
  activeClass: string;
}> = [
  {
    id: "dispatch",
    label: "Yetkazilmoqda",
    desc: "Skanerlanganda status avtomatik 'Yetkazilmoqda' ga o‘tadi",
    btnClass: "border-orange-500/40 text-orange-600 dark:text-orange-300",
    activeClass: "bg-orange-500 text-white border-orange-500",
  },
  {
    id: "deliver",
    label: "Sotildi (Topshirish)",
    desc: "Buyurtma yetkazildi va sotildi deb belgilanadi",
    btnClass: "border-emerald-500/40 text-emerald-600 dark:text-emerald-300",
    activeClass: "bg-emerald-600 text-white border-emerald-600",
  },
  {
    id: "return",
    label: "Qaytib keldi",
    desc: "Mahsulot omborga qaytadi va qarzdorlikdan avtomatik ayiriladi",
    btnClass: "border-rose-500/40 text-rose-600 dark:text-rose-300",
    activeClass: "bg-rose-600 text-white border-rose-600",
  },
  {
    id: "inspect",
    label: "Faqat tekshirish",
    desc: "Statusni o‘zgartirmasdan mahsulot ma’lumotlarini ko‘rish",
    btnClass: "border-zinc-300 text-zinc-700 dark:border-zinc-700 dark:text-zinc-300",
    activeClass: "bg-zinc-900 text-white border-zinc-900 dark:bg-white dark:text-zinc-900",
  },
];

export default function CourierScanPage() {
  const { showToast } = useToast();
  const [mode, setMode] = useState<ScanMode>("dispatch");
  const [qrInput, setQrInput] = useState("");
  const [returnQty, setReturnQty] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [result, setResult] = useState<CourierScanResponse | null>(null);
  const [history, setHistory] = useState<ScanHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);

  const loadHistory = useCallback(async () => {
    try {
      const logs = await apiRequest<ScanHistoryItem[]>("/courier/scan-history/");
      setHistory(logs);
    } catch {
      setHistory([]);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const executeScan = async (targetMode: ScanMode, codeOverride?: string) => {
    const code = (codeOverride ?? qrInput).trim();
    if (!code) return;

    const payload: Record<string, unknown> = {
      qr_token: code,
      action: targetMode,
      mark_paid: true,
    };
    if (targetMode === "return" && returnQty.trim()) {
      const parsed = Number(returnQty.trim());
      if (!Number.isInteger(parsed) || parsed <= 0) {
        showToast("Qaytariladigan son kamida 1 bo‘lishi kerak", "error");
        return;
      }
      payload.return_quantity = parsed;
    }

    setLoading(true);
    try {
      const res = await apiRequest<CourierScanResponse>("/courier/verify-qr/", {
        method: "POST",
        body: payload,
      });
      setResult(res);
      showToast(res.message, targetMode === "return" ? "info" : "success");
      loadHistory();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "QR/shtrix-kodni tekshirishda xatolik",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  const activeModeMeta = SCAN_MODES.find((m) => m.id === mode)!;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="rounded-3xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60">
              <QrCode className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold sm:text-xl">QR / Shtrix-kod Skaner</h1>
              <p className="text-xs text-zinc-500">
                Buyurtma QR kodi, Buyurtma ID (`RM-...`) yoki Mahsulot kodi (`ITM-...`)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setScannerOpen((prev) => !prev)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
          >
            <Camera className="h-4 w-4" />
            {scannerOpen ? "Yopish" : "Kamera"}
          </button>
        </div>

        {/* Mode Selector */}
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SCAN_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                mode === m.id ? m.activeClass : `${m.btnClass} hover:bg-zinc-50 dark:hover:bg-zinc-800`
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-zinc-500">{activeModeMeta.desc}</p>

        <div className="mt-4 space-y-3">
          {scannerOpen && (
            <QrScannerBox
              onDetected={(detected) => {
                setQrInput(detected);
                setScannerOpen(false);
                executeScan(mode, detected);
              }}
            />
          )}

          <div className="grid gap-2.5 sm:grid-cols-3">
            <input
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && qrInput.trim()) executeScan(mode);
              }}
              placeholder="RM-XXXX, ITM-XXXX yoki QR havola"
              className={`rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-950 ${
                mode === "return" ? "sm:col-span-2" : "sm:col-span-3"
              }`}
            />
            {mode === "return" && (
              <input
                type="number"
                min={1}
                value={returnQty}
                onChange={(e) => setReturnQty(e.target.value)}
                placeholder="Soni (ixtiyoriy)"
                className="rounded-xl border border-rose-200 bg-rose-50/40 px-3.5 py-2.5 text-sm outline-none focus:border-rose-500 dark:border-rose-900 dark:bg-zinc-950"
              />
            )}
          </div>

          <button
            type="button"
            disabled={loading || !qrInput.trim()}
            onClick={() => executeScan(mode)}
            className={`flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white transition disabled:opacity-50 ${
              mode === "return"
                ? "bg-rose-600 hover:bg-rose-700"
                : mode === "deliver"
                ? "bg-emerald-600 hover:bg-emerald-700"
                : mode === "dispatch"
                ? "bg-orange-500 hover:bg-orange-600"
                : "bg-zinc-800 hover:bg-zinc-900 dark:bg-zinc-700"
            }`}
          >
            {mode === "return" ? (
              <RotateCcw className="h-4 w-4" />
            ) : mode === "deliver" ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : mode === "dispatch" ? (
              <Truck className="h-4 w-4" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            {loading ? "Tekshirilmoqda..." : activeModeMeta.label}
          </button>
        </div>
      </div>

      {/* Rich Scan Result Card */}
      {result && (
        <div className="space-y-4 rounded-3xl border border-emerald-200 bg-white p-5 sm:p-6 shadow-sm dark:border-emerald-900 dark:bg-zinc-900">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3.5">
              {result.item_summary.product_image ? (
                <img
                  src={result.item_summary.product_image}
                  alt={result.item_summary.product_name}
                  className="h-16 w-16 shrink-0 rounded-2xl border border-zinc-200 object-cover dark:border-zinc-700"
                />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400 dark:bg-zinc-800">
                  <Package className="h-7 w-7" />
                </div>
              )}
              <div>
                <h2 className="text-base font-extrabold text-zinc-900 dark:text-white">
                  {result.item_summary.product_name}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Buyurtma: <strong>#{result.item_summary.order_number}</strong>
                  {result.item_summary.barcode_code && (
                    <>
                      {" "}• Kod: <code className="font-mono">{result.item_summary.barcode_code}</code>
                    </>
                  )}
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Kuryer: <strong>{result.item_summary.courier_name}</strong>
                </p>
              </div>
            </div>
            <StatusBadge status={result.item_summary.order_status} />
          </div>

          <div className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
            {result.message}
          </div>

          {/* Item Financial Calculation */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-2xl bg-zinc-50 p-3 dark:bg-zinc-950">
              <p className="text-[11px] text-zinc-500">Dona narxi</p>
              <p className="mt-0.5 text-sm font-bold">
                {formatPrice(result.item_summary.unit_price)}
              </p>
            </div>
            <div className="rounded-2xl bg-zinc-50 p-3 dark:bg-zinc-950">
              <p className="text-[11px] text-zinc-500">Berilgan / Qolgan</p>
              <p className="mt-0.5 text-sm font-bold">
                {result.item_summary.quantity} / {result.item_summary.remaining_quantity} dona
              </p>
            </div>
            <div className="rounded-2xl bg-rose-50/70 p-3 dark:bg-rose-950/30">
              <p className="text-[11px] text-rose-600 dark:text-rose-400">Qaytarilgan</p>
              <p className="mt-0.5 text-sm font-bold text-rose-700 dark:text-rose-300">
                {result.item_summary.returned_quantity} dona ({formatPrice(result.item_summary.returned_amount)})
              </p>
            </div>
            <div className="rounded-2xl bg-emerald-50/70 p-3 dark:bg-emerald-950/30">
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400">Joriy status</p>
              <p className="mt-0.5 text-sm font-bold text-emerald-700 dark:text-emerald-300">
                {result.item_summary.item_status_display}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50 p-3.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-zinc-600 dark:text-zinc-400">
                Ushbu mahsulot hisob-kitobi:
              </span>
              <span className="font-extrabold text-zinc-900 dark:text-white">
                {formatPrice(result.item_summary.assigned_amount)} −{" "}
                {formatPrice(result.item_summary.returned_amount)} ={" "}
                {formatPrice(result.item_summary.net_amount)}
              </span>
            </div>
            {result.courier_finance && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/70 pt-2 dark:border-zinc-800">
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                  <Wallet className="h-3.5 w-3.5" />
                  Sizning joriy qarzdorligingiz:
                </span>
                <span className="text-sm font-extrabold text-rose-600 dark:text-rose-400">
                  {formatPrice(result.courier_finance.current_debt)}
                </span>
              </div>
            )}
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap gap-2">
            {result.item_summary.order_status !== "DELIVERED" &&
              result.item_summary.order_status !== "RETURNED" &&
              result.item_summary.order_status !== "CANCELLED" && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => executeScan("deliver", result.item_summary.order_number)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Sotildi deb tasdiqlash
                </button>
              )}
            {result.item_summary.remaining_quantity > 0 && (
              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  executeScan(
                    "return",
                    result.item_summary.barcode_code || result.item_summary.order_number
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Qaytarish ({returnQty.trim() ? `${returnQty} dona` : `barchasi: ${result.item_summary.remaining_quantity} dona`})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Recent Scan History */}
      <div className="rounded-3xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-emerald-600" />
          <h3 className="text-sm font-bold">Oxirgi skanerlashlar tarixi</h3>
        </div>
        {history.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-500">Hozircha skanerlash tarixi mavjud emas.</p>
        ) : (
          <div className="mt-3 divide-y divide-zinc-100 text-xs dark:divide-zinc-800">
            {history.slice(0, 15).map((log) => (
              <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="font-semibold text-zinc-900 dark:text-white">
                    {log.product_name || `#${log.order_number || log.scanned_code}`}{" "}
                    <span className="font-normal text-zinc-500">({log.scan_action_display})</span>
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {formatDateTime(log.created_at)} • {log.scanned_by_name || "Tizim"} •{" "}
                    {log.old_status} → <strong>{log.new_status}</strong>
                  </p>
                </div>
                <div className="text-right">
                  {log.quantity_affected > 0 && (
                    <p className="font-bold text-zinc-900 dark:text-white">
                      {log.quantity_affected} dona
                    </p>
                  )}
                  {Number(log.amount_affected) > 0 && (
                    <p className="text-[11px] text-zinc-500">
                      {formatPrice(log.amount_affected)}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
