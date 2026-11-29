"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  Package,
  QrCode,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import {
  formatDateTime,
  formatPrice,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
} from "@/lib/format";
import { useAuth } from "@/store/AuthContext";
import { useToast } from "@/store/ToastContext";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { Order, PaginatedResponse } from "@/types";

function MyOrdersContent() {
  const searchParams = useSearchParams();
  const createdNumber = searchParams.get("new");

  const { isAuthenticated, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<Order[]>([]);
  const [activeOnly, setActiveOnly] = useState(true);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<PaginatedResponse<Order>>(
        `/orders/my/${activeOnly ? "?active_only=true" : ""}`
      );
      setOrders(res.results);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, activeOnly]);

  useEffect(() => {
    if (!authLoading) loadOrders();
  }, [authLoading, loadOrders]);

  const copyOrderId = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(value);
      showToast("Buyurtma ID nusxalandi", "success");
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      showToast("Nusxalab bo‘lmadi", "error");
    }
  };

  const openDetail = async (id: string) => {
    setDetailLoading(true);
    try {
      const detail = await apiRequest<Order>(`/orders/my/${id}/`);
      setSelectedOrder(detail);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Ma’lumot yuklanmadi",
        "error"
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCancel = async (id: string) => {
    try {
      const updated = await apiRequest<Order>(`/orders/my/${id}/cancel/`, {
        method: "POST",
      });
      showToast("Buyurtma bekor qilindi", "info");
      setSelectedOrder(updated);
      loadOrders();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Bekor qilib bo‘lmadi",
        "error"
      );
    }
  };

  if (!authLoading && !isAuthenticated) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState
          icon={Package}
          title="Buyurtmalarni ko‘rish uchun kiring"
          description="Aktiv buyurtmalaringiz holati va unikallik ID sini ko‘rish uchun hisobingizga kiring."
          actionLabel="Hisobga kirish"
          actionHref="/login?next=/orders"
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 pb-24 sm:px-6 sm:pb-10 lg:px-8">
      {createdNumber && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>
            <strong>#{createdNumber}</strong> raqamli buyurtmangiz muvaffaqiyatli qabul qilindi!
          </span>
        </div>
      )}

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Buyurtmalarim
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Mahsulotni qabul qilishda kuryerga aktiv Buyurtma ID sini ko‘rsating
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setActiveOnly(true)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              activeOnly
                ? "bg-orange-500 text-white"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            }`}
          >
            Aktiv buyurtmalar
          </button>
          <button
            type="button"
            onClick={() => setActiveOnly(false)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              !activeOnly
                ? "bg-orange-500 text-white"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            }`}
          >
            Barchasi
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-3xl" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          icon={Package}
          title={activeOnly ? "Aktiv buyurtmalar yo‘q" : "Buyurtmalar topilmadi"}
          description={
            activeOnly
              ? "Hozircha yetkazilayotgan yoki kutilayotgan buyurtmalaringiz yo‘q."
              : "Siz hali birorta ham buyurtma bermagansiz."
          }
          actionLabel="Katalogni ko‘rish"
          actionHref="/products"
        />
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const isClosed =
              order.status === "DELIVERED" ||
              order.status === "CANCELLED" ||
              order.status === "RETURNED";
            return (
              <div
                key={order.id}
                className="flex flex-col gap-4 rounded-3xl border border-zinc-200/80 bg-white p-5 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-base font-bold text-zinc-900 dark:text-white">
                        {isClosed ? "Buyurtma yakunlangan" : `#${order.order_number}`}
                      </span>
                      <StatusBadge status={order.status} />
                    </div>
                    <p className="text-xs text-zinc-500">
                      {formatDateTime(order.created_at)} • {order.items_count} dona mahsulot •{" "}
                      {PAYMENT_METHOD_LABEL[order.payment_method]}
                    </p>
                    <p className="line-clamp-1 text-xs text-zinc-500">
                      📍 {order.delivery_address}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <div className="text-left sm:text-right">
                      <p className="text-base font-extrabold text-zinc-900 dark:text-white">
                        {formatPrice(order.final_amount)}
                      </p>
                      <p className="text-xs text-zinc-400">
                        {PAYMENT_STATUS_LABEL[order.payment_status]}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => openDetail(order.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-orange-500/45 bg-orange-500/15 px-3.5 py-2 text-xs font-semibold text-orange-600 backdrop-blur-md transition hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300"
                    >
                      <Eye className="h-4 w-4" />
                      Batafsil
                    </button>
                  </div>
                </div>

                {!isClosed && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-500/25 bg-orange-500/5 px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck className="h-5 w-5 shrink-0 text-orange-500" />
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                          Tasdiqlash uchun Buyurtma ID
                        </p>
                        <p className="font-mono text-sm font-extrabold text-zinc-900 dark:text-white">
                          {order.order_number}
                          {order.qr_code_token && (
                            <span className="ml-2 text-xs font-normal text-zinc-500">
                              ({order.qr_code_token})
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyOrderId(order.order_number)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                    >
                      {copiedId === order.order_number ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          Nusxalandi
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          ID nusxalash
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(selectedOrder) || detailLoading}
        onClose={() => setSelectedOrder(null)}
        title={
          selectedOrder
            ? selectedOrder.status === "DELIVERED"
              ? "Topshirilgan buyurtma"
              : `Buyurtma #${selectedOrder.order_number}`
            : "Yuklanmoqda..."
        }
        maxWidth="max-w-2xl"
      >
        {detailLoading || !selectedOrder ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <StatusBadge status={selectedOrder.status} />
              <span className="text-xs text-zinc-500">
                {formatDateTime(selectedOrder.created_at)}
              </span>
            </div>

            {selectedOrder.status !== "DELIVERED" &&
              selectedOrder.status !== "CANCELLED" &&
              selectedOrder.status !== "RETURNED" && (
                <div className="rounded-2xl border border-orange-500/30 bg-orange-500/5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-zinc-500">
                        Buyurtma ID (unikallikni tasdiqlash uchun)
                      </p>
                      <p className="mt-0.5 font-mono text-lg font-extrabold text-zinc-900 dark:text-white">
                        {selectedOrder.order_number}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyOrderId(selectedOrder.order_number)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-orange-500/40 bg-white px-3 py-1.5 text-xs font-semibold text-orange-600 dark:bg-zinc-900 dark:text-orange-300"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Nusxalash
                    </button>
                  </div>
                </div>
              )}

            {selectedOrder.qr_code_image && (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 sm:flex-row dark:border-zinc-800 dark:bg-zinc-950">
                <img
                  src={selectedOrder.qr_code_image}
                  alt={`QR ${selectedOrder.order_number}`}
                  className="h-28 w-28 rounded-xl bg-white p-1.5 shadow-sm"
                />
                <div className="space-y-1 text-center sm:text-left">
                  <p className="flex items-center justify-center gap-1.5 text-sm font-bold sm:justify-start">
                    <QrCode className="h-4 w-4 text-orange-500" />
                    Buyurtma QR-kodi
                  </p>
                  <p className="text-xs text-zinc-500">
                    Kuryer buyurtmani topshirishda ushbu QR-kodni yoki ID ni tekshiradi. Topshirilgach ID o‘chiriladi.
                  </p>
                  {selectedOrder.qr_code_token && (
                    <Link
                      href={`/verify-order/${selectedOrder.qr_code_token}`}
                      className="inline-block text-xs font-semibold text-orange-600 hover:underline"
                    >
                      Tekshiruv sahifasini ochish →
                    </Link>
                  )}
                </div>
              </div>
            )}

            <div className="grid gap-4 text-sm sm:grid-cols-2">
              <div className="rounded-2xl bg-zinc-50 p-3.5 dark:bg-zinc-950">
                <p className="text-xs font-semibold text-zinc-400">Manzil</p>
                <p className="mt-1 font-medium">{selectedOrder.delivery_address}</p>
                <p className="mt-1 text-xs text-zinc-500">
                  {selectedOrder.customer_name} • {selectedOrder.customer_phone}
                </p>
              </div>
              <div className="rounded-2xl bg-zinc-50 p-3.5 dark:bg-zinc-950">
                <p className="text-xs font-semibold text-zinc-400">To‘lov & Kuryer</p>
                <p className="mt-1 font-medium">
                  {PAYMENT_METHOD_LABEL[selectedOrder.payment_method]} (
                  {PAYMENT_STATUS_LABEL[selectedOrder.payment_status]})
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Kuryer:{" "}
                  {selectedOrder.courier_info
                    ? `${selectedOrder.courier_info.full_name} (${selectedOrder.courier_info.phone_number})`
                    : "Hali biriktirilmagan"}
                </p>
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Mahsulotlar
              </h4>
              <div className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200 px-4 dark:divide-zinc-800 dark:border-zinc-800">
                {selectedOrder.items?.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium">{item.product_name_snapshot}</p>
                      <p className="text-xs text-zinc-500">
                        {item.quantity} × {formatPrice(item.unit_price_snapshot)}
                      </p>
                    </div>
                    <span className="font-semibold">
                      {formatPrice(item.total_price_snapshot)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {selectedOrder.history && selectedOrder.history.length > 0 && (
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Holat tarixi
                </h4>
                <div className="space-y-2 text-xs">
                  {selectedOrder.history.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between rounded-xl bg-zinc-50 px-3 py-2 dark:bg-zinc-950"
                    >
                      <span>
                        <strong>{h.new_status}</strong>
                        {h.comment ? ` — ${h.comment}` : ""}
                      </span>
                      <span className="text-zinc-400">
                        {formatDateTime(h.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-zinc-100 pt-4 dark:border-zinc-800">
              <div>
                <span className="text-xs text-zinc-500">Jami to‘lov:</span>
                <p className="text-lg font-extrabold">
                  {formatPrice(selectedOrder.final_amount)}
                </p>
              </div>
              {selectedOrder.status === "NEW" && (
                <button
                  type="button"
                  onClick={() => handleCancel(selectedOrder.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-400"
                >
                  <XCircle className="h-4 w-4" />
                  Buyurtmani bekor qilish
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function MyOrdersPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-4 py-12">Yuklanmoqda...</div>}>
      <MyOrdersContent />
    </Suspense>
  );
}
