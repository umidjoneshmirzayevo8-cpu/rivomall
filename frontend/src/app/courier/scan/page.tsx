"use client";

import React, { useState } from "react";
import { Camera, CheckCircle2, QrCode, Search } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { formatPrice, PAYMENT_METHOD_LABEL } from "@/lib/format";
import { useToast } from "@/store/ToastContext";
import { QrScannerBox } from "@/components/ui/QrScannerBox";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { Order } from "@/types";

export default function CourierScanPage() {
  const { showToast } = useToast();
  const [qrInput, setQrInput] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [verifiedOrder, setVerifiedOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);

  const handleVerify = async (confirmDelivery: boolean, codeOverride?: string) => {
    const code = (codeOverride ?? qrInput).trim();
    if (!code) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ verified: boolean; order: Order }>(
        "/courier/verify-qr/",
        {
          method: "POST",
          body: {
            qr_token: code,
            confirm_delivery: confirmDelivery,
            mark_paid: true,
          },
        }
      );
      setVerifiedOrder(res.order);
      showToast(
        confirmDelivery
          ? "Buyurtma yetkazib berilgani tasdiqlandi!"
          : "Buyurtma topildi va tasdiqlandi",
        "success"
      );
    } catch (err) {
      setVerifiedOrder(null);
      showToast(
        err instanceof Error ? err.message : "QR kod yoki ID ni tekshirishda xatolik",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  const canDeliver =
    verifiedOrder &&
    verifiedOrder.status !== "DELIVERED" &&
    verifiedOrder.status !== "RETURNED" &&
    verifiedOrder.status !== "CANCELLED";

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="rounded-3xl border border-zinc-200/80 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60">
              <QrCode className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold">QR kod yoki Buyurtma ID</h1>
              <p className="text-xs text-zinc-500">
                QR kodni skanerlang yoki Buyurtma ID (RM-...) ni kiriting
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setScannerOpen((prev) => !prev)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
          >
            <Camera className="h-4 w-4" />
            {scannerOpen ? "Yopish" : "Skanerlash"}
          </button>
        </div>

        <div className="mt-5 space-y-3">
          {scannerOpen && (
            <QrScannerBox
              onDetected={(detected) => {
                setQrInput(detected);
                setScannerOpen(false);
                handleVerify(false, detected);
              }}
            />
          )}

          <input
            value={qrInput}
            onChange={(e) => setQrInput(e.target.value)}
            placeholder="Masalan: RM-303A70D4 yoki QR kod / havola"
            className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-950"
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={loading || !qrInput.trim()}
              onClick={() => handleVerify(false)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-200 py-2.5 text-sm font-semibold hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700"
            >
              <Search className="h-4 w-4" />
              Tekshirish
            </button>
            <button
              type="button"
              disabled={loading || !qrInput.trim()}
              onClick={() => handleVerify(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              Topshirishni tasdiqlash
            </button>
          </div>
        </div>
      </div>

      {verifiedOrder && (
        <div className="rounded-3xl border border-emerald-200 bg-white p-6 dark:border-emerald-900 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">#{verifiedOrder.order_number}</h2>
            <StatusBadge status={verifiedOrder.status} />
          </div>
          <div className="mt-4 space-y-2 text-sm">
            <p>
              <strong>Mijoz:</strong> {verifiedOrder.customer_name} (
              {verifiedOrder.customer_phone})
            </p>
            <p>
              <strong>Manzil:</strong> {verifiedOrder.delivery_address}
            </p>
            <p>
              <strong>To‘lov:</strong>{" "}
              {PAYMENT_METHOD_LABEL[verifiedOrder.payment_method]} —{" "}
              <strong>{formatPrice(verifiedOrder.final_amount)}</strong>
            </p>
          </div>

          {canDeliver && (
            <button
              type="button"
              disabled={loading}
              onClick={() => handleVerify(true)}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              Yetkazib berildi deb tasdiqlash
            </button>
          )}
        </div>
      )}
    </div>
  );
}
