"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { AlertTriangle, CheckCircle2, QrCode } from "lucide-react";
import { apiRequest } from "@/lib/api";
import {
  formatDateTime,
  formatPrice,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
} from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { Order } from "@/types";

interface VerifyResponse {
  valid: boolean;
  access_level: "public" | "full";
  order: Partial<Order> & { status_display?: string };
}

function resolveToken(paramToken?: string): string {
  if (paramToken && paramToken !== "_") return paramToken;
  if (typeof window !== "undefined") {
    const parts = window.location.pathname.split("/").filter(Boolean);
    if (parts[0] === "verify-order" && parts[1] && parts[1] !== "_") {
      return decodeURIComponent(parts[1]);
    }
  }
  return "";
}

export function VerifyOrderClient() {
  const params = useParams<{ token?: string }>();
  const pathname = usePathname();
  const [token, setToken] = useState<string>(() => resolveToken(params?.token));
  const [data, setData] = useState<VerifyResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setToken(resolveToken(params?.token));
  }, [params?.token, pathname]);

  useEffect(() => {
    if (!token) {
      setData(null);
      setError("QR kod yaroqsiz yoki topilmadi.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    apiRequest<VerifyResponse>(`/orders/verify-qr/${encodeURIComponent(token)}/`)
      .then(setData)
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : "QR kod yaroqsiz yoki topilmadi."
        );
      })
      .finally(() => setLoading(false));
  }, [token]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-zinc-950">
      <div className="w-full max-w-lg rounded-3xl border border-zinc-200 bg-white p-8 shadow-soft dark:border-zinc-800 dark:bg-zinc-900">
        {loading ? (
          <p className="text-center text-sm text-zinc-500">QR kod tekshirilmoqda...</p>
        ) : error || !data?.valid ? (
          <div className="text-center">
            <AlertTriangle className="mx-auto h-12 w-12 text-rose-500" />
            <h1 className="mt-4 text-xl font-bold">QR kod tasdiqlanmadi</h1>
            <p className="mt-2 text-sm text-zinc-500">{error}</p>
            <Link
              href="/"
              className="mt-6 inline-block rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900"
            >
              Bosh sahifaga qaytish
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold">Buyurtma tasdiqlandi</h1>
                <p className="text-xs text-zinc-500">
                  Buyurtma #{data.order.order_number}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 rounded-2xl bg-zinc-50 p-4 text-sm dark:bg-zinc-950">
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">Holat:</span>
                {data.order.status && <StatusBadge status={data.order.status} />}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">To‘lov:</span>
                <span className="font-medium">
                  {data.order.payment_method
                    ? PAYMENT_METHOD_LABEL[data.order.payment_method]
                    : "—"}{" "}
                  (
                  {data.order.payment_status
                    ? PAYMENT_STATUS_LABEL[data.order.payment_status]
                    : "—"}
                  )
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">Sana:</span>
                <span>{formatDateTime(data.order.created_at)}</span>
              </div>

              {data.access_level === "full" && (
                <>
                  <div className="border-t border-zinc-200 pt-2.5 dark:border-zinc-800" />
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Mijoz:</span>
                    <span className="font-semibold">{data.order.customer_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Telefon:</span>
                    <span>{data.order.customer_phone}</span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-zinc-500">Manzil:</span>
                    <span className="text-right">{data.order.delivery_address}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Summa:</span>
                    <span className="font-bold">
                      {formatPrice(data.order.final_amount)}
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span className="flex items-center gap-1">
                <QrCode className="h-3.5 w-3.5" />
                {data.access_level === "public"
                  ? "Xavfsizlik rejimi: shaxsiy ma’lumotlar yashirilgan"
                  : "To‘liq ruxsat bilan ochildi"}
              </span>
              <Link href="/" className="font-semibold text-orange-600">
                RivoMall →
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
