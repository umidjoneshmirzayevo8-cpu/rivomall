"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  MapPin,
  Navigation,
  Package,
  Phone,
  QrCode,
  RotateCcw,
  Truck,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { apiRequest } from "@/lib/api";
import {
  formatDateTime,
  formatPrice,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
} from "@/lib/format";
import { useToast } from "@/store/ToastContext";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { QrScannerBox } from "@/components/ui/QrScannerBox";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { CourierStats, Order, PaginatedResponse, ScanHistoryItem } from "@/types";

export default function CourierDashboardPage() {
  const { showToast } = useToast();

  const [stats, setStats] = useState<CourierStats | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeOnly, setActiveOnly] = useState(true);
  const [viewTab, setViewTab] = useState<"orders" | "history">("orders");
  const [scanHistory, setScanHistory] = useState<ScanHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  // Delivery confirmation modal state (requires QR scan or Order ID)
  const [confirmOrder, setConfirmOrder] = useState<Order | null>(null);
  const [verificationCode, setVerificationCode] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState("");

  const loadCourierData = useCallback(async () => {
    setLoading(true);
    try {
      const [statsRes, ordersRes, histRes] = await Promise.all([
        apiRequest<CourierStats>("/courier/stats/"),
        apiRequest<PaginatedResponse<Order>>(
          `/courier/orders/${activeOnly ? "?active_only=true" : ""}`
        ),
        apiRequest<ScanHistoryItem[]>("/courier/scan-history/").catch(() => []),
      ]);
      setStats(statsRes);
      setOrders(ordersRes.results);
      setScanHistory(histRes);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [activeOnly]);

  useEffect(() => {
    loadCourierData();
  }, [loadCourierData]);

  const openOrder = async (id: string) => {
    try {
      const detail = await apiRequest<Order>(`/courier/orders/${id}/`);
      setSelectedOrder(detail);
    } catch {
      showToast("Buyurtma tafsiloti yuklanmadi", "error");
    }
  };

  const openDeliveryConfirm = (order: Order) => {
    setConfirmOrder(order);
    setVerificationCode("");
    setConfirmError("");
    setScannerOpen(false);
  };

  const updateOrderStatus = async (
    orderId: string,
    nextStatus: "ON_THE_WAY" | "DELIVERED" | "RETURNED",
    codeOverride?: string
  ) => {
    const code = (codeOverride ?? verificationCode).trim();
    if (nextStatus === "DELIVERED" && !code) {
      setConfirmError("QR kodni skanerlang yoki buyurtma ID sini kiriting.");
      return;
    }

    if (nextStatus === "DELIVERED") {
      setConfirming(true);
      setConfirmError("");
    }
    try {
      const updated = await apiRequest<Order>(
        `/courier/orders/${orderId}/update-status/`,
        {
          method: "POST",
          body: {
            status: nextStatus,
            mark_paid: nextStatus === "DELIVERED",
            ...(nextStatus === "DELIVERED" ? { verification_code: code } : {}),
          },
        }
      );
      showToast(
        nextStatus === "ON_THE_WAY"
          ? "Yo‘lga chiqildi! Mijozga Telegram orqali xabar yuborildi."
          : nextStatus === "RETURNED"
          ? "Buyurtma qaytarildi deb belgilandi!"
          : "Buyurtma topshirildi va aktiv buyurtmalardan o‘chirildi!",
        nextStatus === "RETURNED" ? "info" : "success"
      );
      if (nextStatus === "DELIVERED") {
        setConfirmOrder(null);
        setScannerOpen(false);
        setVerificationCode("");
      }
      if (selectedOrder?.id === orderId) {
        setSelectedOrder(
          nextStatus === "DELIVERED" || nextStatus === "RETURNED"
            ? null
            : updated
        );
      }
      loadCourierData();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Holatni yangilashda xatolik";
      if (nextStatus === "DELIVERED") {
        setConfirmError(msg);
      }
      showToast(msg, "error");
    } finally {
      if (nextStatus === "DELIVERED") {
        setConfirming(false);
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Real-time Financial Debt & Delivery Stats */}
      {stats && (
        <div className="space-y-3">
          {stats.finance && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {[
                {
                  label: "Berilgan jami",
                  value: `${stats.finance.assigned_quantity} dona`,
                  sub: formatPrice(stats.finance.assigned_amount),
                  cls: "text-zinc-900 dark:text-white",
                },
                {
                  label: "Sotilgan",
                  value: `${stats.finance.sold_quantity} dona`,
                  sub: formatPrice(stats.finance.sold_amount),
                  cls: "text-emerald-600 dark:text-emerald-400",
                },
                {
                  label: "Qaytarilgan",
                  value: `${stats.finance.returned_quantity} dona`,
                  sub: formatPrice(stats.finance.returned_amount),
                  cls: "text-amber-600 dark:text-amber-400",
                },
                {
                  label: "Joriy qarzdorlik",
                  value: formatPrice(stats.finance.current_debt),
                  sub: "Berilgan − Qaytgan − To‘langan",
                  cls: "text-rose-600 dark:text-rose-400",
                },
                {
                  label: "To‘langan pul",
                  value: formatPrice(stats.finance.paid_amount),
                  sub: "Tasdiqlangan to‘lovlar",
                  cls: "text-emerald-600 dark:text-emerald-400",
                },
                {
                  label: "Qolgan to‘lov",
                  value: formatPrice(stats.finance.remaining_payment),
                  sub: "Topshirilishi kerak",
                  cls: "text-orange-600 dark:text-orange-400",
                },
              ].map((card) => (
                <div
                  key={card.label}
                  className="rounded-2xl border border-zinc-200/80 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <p className="text-[11px] font-medium text-zinc-500">{card.label}</p>
                  <p className={`mt-1 text-base font-extrabold ${card.cls}`}>
                    {card.value}
                  </p>
                  <p className="mt-0.5 text-[10px] text-zinc-400">{card.sub}</p>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Biriktirilgan", value: stats.assigned_count },
              { label: "Yetkazilmoqda", value: stats.on_the_way_count },
              { label: "Bugun yetkazildi", value: stats.delivered_today },
              { label: "Qaytib kelgan", value: stats.returned_count ?? 0 },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <p className="text-xs text-zinc-500">{item.label}</p>
                <p className="mt-1 text-2xl font-extrabold text-zinc-900 dark:text-white">
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => {
              setViewTab("orders");
              setActiveOnly(true);
            }}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              viewTab === "orders" && activeOnly
                ? "bg-emerald-600 text-white"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            }`}
          >
            Faol buyurtmalar
          </button>
          <button
            type="button"
            onClick={() => {
              setViewTab("orders");
              setActiveOnly(false);
            }}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              viewTab === "orders" && !activeOnly
                ? "bg-emerald-600 text-white"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            }`}
          >
            Barchasi
          </button>
          <button
            type="button"
            onClick={() => setViewTab("history")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              viewTab === "history"
                ? "bg-emerald-600 text-white"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            }`}
          >
            Skanerlash tarixi ({scanHistory.length})
          </button>
        </div>
      </div>

      {/* Scan History View */}
      {viewTab === "history" ? (
        <div className="rounded-3xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          {scanHistory.length === 0 ? (
            <p className="py-6 text-center text-sm text-zinc-500">
              Skanerlash tarixi hali bo‘sh.
            </p>
          ) : (
            <div className="divide-y divide-zinc-100 text-xs dark:divide-zinc-800">
              {scanHistory.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3"
                >
                  <div>
                    <p className="font-semibold text-zinc-900 dark:text-white">
                      {log.product_name || `#${log.order_number || log.scanned_code}`}{" "}
                      <span className="font-normal text-zinc-500">
                        • {log.scan_action_display}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      {formatDateTime(log.created_at)} • {log.old_status} →{" "}
                      <strong>{log.new_status}</strong> • Kod:{" "}
                      <code className="font-mono">{log.scanned_code}</code>
                    </p>
                  </div>
                  <div className="text-right">
                    {log.quantity_affected > 0 && (
                      <p className="font-bold">{log.quantity_affected} dona</p>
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
      ) : loading ? (
        <p className="py-10 text-center text-sm text-zinc-500">Yuklanmoqda...</p>
      ) : orders.length === 0 ? (
        <EmptyState
          icon={Truck}
          title="Biriktirilgan buyurtmalar yo‘q"
          description="Sizga yangi buyurtma biriktirilishi bilan Telegram bot orqali xabar keladi."
        />
      ) : (
        <div className="space-y-4">
          {orders.map((ord) => (
            <div
              key={ord.id}
              className="rounded-3xl border border-zinc-200/80 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-base font-extrabold">
                      #{ord.order_number}
                    </span>
                    <StatusBadge status={ord.status} />
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    {formatDateTime(ord.created_at)} • {ord.items_count} dona
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-lg font-extrabold text-zinc-900 dark:text-white">
                    {formatPrice(ord.final_amount)}
                  </p>
                  <p className="text-xs font-medium text-zinc-500">
                    {PAYMENT_METHOD_LABEL[ord.payment_method]} (
                    {PAYMENT_STATUS_LABEL[ord.payment_status]})
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-2 rounded-2xl bg-zinc-50 p-3.5 text-sm dark:bg-zinc-950">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{ord.customer_name}</span>
                  <div className="flex flex-wrap gap-1.5">
                    <a
                      href={`tel:${ord.customer_phone}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {ord.customer_phone}
                    </a>
                    {ord.customer_phone_secondary && (
                      <a
                        href={`tel:${ord.customer_phone_secondary}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        {ord.customer_phone_secondary}
                      </a>
                    )}
                  </div>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <p className="flex items-start gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
                    <span>{ord.delivery_address}</span>
                  </p>
                  {ord.delivery_latitude && ord.delivery_longitude && (
                    <a
                      href={`https://maps.google.com/?q=${ord.delivery_latitude},${ord.delivery_longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      Xarita
                    </a>
                  )}
                </div>
                {ord.delivery_landmark && (
                  <p className="text-xs text-zinc-500">
                    Mo‘ljal: {ord.delivery_landmark}
                  </p>
                )}
                {ord.notes && (
                  <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                    Izoh: {ord.notes}
                  </p>
                )}
                {ord.items && ord.items.length > 0 && (
                  <div className="mt-2 border-t border-zinc-200/70 pt-2 text-xs dark:border-zinc-800">
                    <p className="mb-1 font-semibold text-zinc-500">Mahsulotlar:</p>
                    <ul className="space-y-1">
                      {ord.items.map((item) => (
                        <li key={item.id} className="flex justify-between gap-2">
                          <span>
                            {item.product_name_snapshot} × {item.quantity}
                          </span>
                          <span className="font-semibold">
                            {formatPrice(item.total_price_snapshot)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openOrder(ord.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3.5 py-2 text-xs font-semibold hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  <Package className="h-3.5 w-3.5" />
                  Tafsilot / QR
                </button>

                {ord.status === "ASSIGNED" && (
                  <button
                    type="button"
                    onClick={() => updateOrderStatus(ord.id, "ON_THE_WAY")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 px-4 py-2 text-xs font-semibold "
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    Yo‘lga chiqdi
                  </button>
                )}

                {ord.status === "ON_THE_WAY" && (
                  <>
                    <button
                      type="button"
                      onClick={() => openDeliveryConfirm(ord)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Topshirildi
                    </button>
                    <button
                      type="button"
                      onClick={() => updateOrderStatus(ord.id, "RETURNED")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Qaytarildi
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={selectedOrder ? `Buyurtma #${selectedOrder.order_number}` : ""}
      >
        {selectedOrder && (
          <div className="space-y-4">
            <div className="space-y-2 rounded-2xl bg-zinc-50 p-4 text-sm dark:bg-zinc-950">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{selectedOrder.customer_name}</span>
                <div className="flex flex-wrap gap-1.5">
                  <a
                    href={`tel:${selectedOrder.customer_phone}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    <Phone className="h-3 w-3" />
                    {selectedOrder.customer_phone}
                  </a>
                  {selectedOrder.customer_phone_secondary && (
                    <a
                      href={`tel:${selectedOrder.customer_phone_secondary}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      <Phone className="h-3 w-3" />
                      {selectedOrder.customer_phone_secondary}
                    </a>
                  )}
                </div>
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                📍 {selectedOrder.delivery_address}
              </p>
              {selectedOrder.delivery_landmark && (
                <p className="text-xs text-zinc-500">
                  Mo‘ljal: {selectedOrder.delivery_landmark}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <span className="font-medium text-zinc-500">
                  {PAYMENT_METHOD_LABEL[selectedOrder.payment_method]} (
                  {PAYMENT_STATUS_LABEL[selectedOrder.payment_status]}) •{" "}
                  <strong className="text-zinc-900 dark:text-white">
                    {formatPrice(selectedOrder.final_amount)}
                  </strong>
                </span>
                {selectedOrder.delivery_latitude && selectedOrder.delivery_longitude && (
                  <a
                    href={`https://maps.google.com/?q=${selectedOrder.delivery_latitude},${selectedOrder.delivery_longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 font-semibold text-white"
                  >
                    <MapPin className="h-3 w-3" />
                    Google Maps
                  </a>
                )}
              </div>
            </div>

            {/* QR kod — har doim ko'rsatiladi: token bo'lsa unga, yo'q bo'lsa buyurtma raqamiga asoslangan */}
            {(() => {
              const qrValue = selectedOrder.qr_code_token
                ? `${typeof window !== "undefined" ? window.location.origin : ""}/verify-order/${selectedOrder.qr_code_token}`
                : `ORDER:${selectedOrder.order_number}`;
              return (
                <div className="flex flex-col items-center gap-3 rounded-2xl bg-zinc-50 p-5 dark:bg-zinc-900">
                  <div className="rounded-2xl bg-white p-3 shadow-sm">
                    <QRCodeSVG
                      value={qrValue}
                      size={160}
                      bgColor="#ffffff"
                      fgColor="#18181b"
                      level="M"
                      includeMargin={false}
                    />
                  </div>
                  <div className="text-center">
                    <p className="flex items-center justify-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      <QrCode className="h-3.5 w-3.5" />
                      {selectedOrder.order_number}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      {selectedOrder.qr_code_token
                        ? "Mijozga ko'rsating — QR skanerlash orqali tasdiqlaydi"
                        : "Buyurtma identifikatori"}
                    </p>
                  </div>
                </div>
              );
            })()}

            <div className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200 px-4 text-sm dark:divide-zinc-800 dark:border-zinc-800">
              {selectedOrder.items?.map((item) => (
                <div key={item.id} className="flex justify-between py-2.5">
                  <span>
                    {item.product_name_snapshot} × {item.quantity}
                  </span>
                  <span className="font-semibold">
                    {formatPrice(item.total_price_snapshot)}
                  </span>
                </div>
              ))}
            </div>

            {selectedOrder.notes && (
              <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                Mijoz izohi: {selectedOrder.notes}
              </p>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              {selectedOrder.status === "ASSIGNED" && (
                <button
                  type="button"
                  onClick={() => updateOrderStatus(selectedOrder.id, "ON_THE_WAY")}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-orange-500/45 bg-orange-500/15 py-2.5 text-sm font-semibold text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:text-orange-300"
                >
                  <Navigation className="h-4 w-4" />
                  Yo‘lga chiqdi
                </button>
              )}
              {selectedOrder.status === "ON_THE_WAY" && (
                <>
                  <button
                    type="button"
                    onClick={() => openDeliveryConfirm(selectedOrder)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Topshirildi
                  </button>
                  <button
                    type="button"
                    onClick={() => updateOrderStatus(selectedOrder.id, "RETURNED")}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Qaytarildi
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(confirmOrder)}
        onClose={() => {
          setConfirmOrder(null);
          setScannerOpen(false);
          setConfirmError("");
        }}
        title="Yetkazib berishni tasdiqlash"
      >
        {confirmOrder && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateOrderStatus(confirmOrder.id, "DELIVERED");
            }}
            className="space-y-4"
          >
            <div className="rounded-2xl bg-zinc-50 p-3.5 text-sm dark:bg-zinc-950">
              <p className="font-semibold text-zinc-900 dark:text-white">
                {confirmOrder.customer_name} • {formatPrice(confirmOrder.final_amount)}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Buyurtma topshirilganini tasdiqlash uchun mijozdagi QR kodni skanerlang yoki Buyurtma ID sini kiriting.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setScannerOpen((prev) => !prev);
                setConfirmError("");
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 py-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
            >
              <QrCode className="h-4 w-4" />
              {scannerOpen ? "Kamerani yopish" : "Kamera bilan QR skanerlash"}
            </button>

            {scannerOpen && (
              <QrScannerBox
                onDetected={(detectedValue) => {
                  setVerificationCode(detectedValue);
                  setScannerOpen(false);
                  updateOrderStatus(confirmOrder.id, "DELIVERED", detectedValue);
                }}
              />
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-500">
                Buyurtma ID yoki QR kod *
              </label>
              <input
                required
                value={verificationCode}
                onChange={(e) => {
                  setVerificationCode(e.target.value);
                  setConfirmError("");
                }}
                placeholder="Masalan: RM-303A70D4 yoki QR kod"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            {confirmError && (
              <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-400">
                {confirmError}
              </p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setConfirmOrder(null);
                  setScannerOpen(false);
                }}
                className="flex-1 rounded-xl border border-zinc-200 py-2.5 text-sm font-semibold hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={confirming || !verificationCode.trim()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {confirming ? "Tasdiqlanmoqda..." : "Tasdiqlash"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
