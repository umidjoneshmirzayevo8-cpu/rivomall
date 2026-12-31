"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Eye,
  Layers,
  MapPin,
  Phone,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  ShoppingCart,
  Truck,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { printOrderReceipt } from "@/lib/printOrder";
import { OrderBatchReceiptsPanel } from "@/components/orders/OrderBatchReceiptsPanel";
import {
  formatDateTime,
  formatPrice,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
} from "@/lib/format";
import { useAuth } from "@/store/AuthContext";
import { useToast } from "@/store/ToastContext";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type {
  AdminStats,
  Order,
  OrderStatus,
  PaginatedResponse,
  User,
} from "@/types";

const ALL_STATUSES: OrderStatus[] = [
  "NEW",
  "CONFIRMED",
  "PREPARING",
  "ASSIGNED",
  "ON_THE_WAY",
  "DELIVERED",
  "RETURNED",
  "CANCELLED",
];

export default function OperatorOrdersPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const printedBy = user?.username || user?.full_name || "Operator";

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [couriers, setCouriers] = useState<User[]>([]);
  const [viewTab, setViewTab] = useState<"list" | "batch">("list");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [assignCourierId, setAssignCourierId] = useState("");
  const [newStatus, setNewStatus] = useState<OrderStatus>("CONFIRMED");
  const [statusComment, setStatusComment] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter) params.set("status", statusFilter);
    if (search.trim()) params.set("search", search.trim());

    try {
      const [statsRes, ordRes, courRes] = await Promise.all([
        apiRequest<AdminStats>("/orders/admin/stats/"),
        apiRequest<PaginatedResponse<Order>>(
          `/orders/admin/orders/?${params.toString()}`
        ),
        apiRequest<PaginatedResponse<User>>(
          "/auth/admin/couriers/?is_active=true&page_size=100"
        ),
      ]);
      setStats(statsRes);
      setOrders(ordRes.results);
      setCouriers(courRes.results);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openDetail = async (id: string) => {
    try {
      const detail = await apiRequest<Order>(`/orders/admin/orders/${id}/`);
      setSelectedOrder(detail);
      setNewStatus(detail.status);
      setAssignCourierId(detail.courier || "");
      setStatusComment("");
    } catch {
      showToast("Buyurtma ma’lumotlari yuklanmadi", "error");
    }
  };

  const handleStatusChange = async () => {
    if (!selectedOrder) return;
    try {
      const updated = await apiRequest<Order>(
        `/orders/admin/orders/${selectedOrder.id}/change-status/`,
        {
          method: "POST",
          body: {
            status: newStatus,
            comment: statusComment,
            mark_paid: newStatus === "DELIVERED",
          },
        }
      );
      setSelectedOrder(updated);
      showToast("Buyurtma holati yangilandi", "success");
      loadData();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Holatni o‘zgartirishda xatolik",
        "error"
      );
    }
  };

  const handleAssignCourier = async () => {
    if (!selectedOrder || !assignCourierId) return;
    try {
      const updated = await apiRequest<Order>(
        `/orders/admin/orders/${selectedOrder.id}/assign-courier/`,
        {
          method: "POST",
          body: { courier_id: assignCourierId },
        }
      );
      setSelectedOrder(updated);
      showToast("Kuryer biriktirildi va xabar yuborildi", "success");
      loadData();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Kuryer biriktirishda xatolik",
        "error"
      );
    }
  };

  const handleRegenerateQR = async () => {
    if (!selectedOrder) return;
    try {
      const updated = await apiRequest<Order>(
        `/orders/admin/orders/${selectedOrder.id}/regenerate-qr/`,
        { method: "POST" }
      );
      setSelectedOrder(updated);
      showToast("Yangi QR-kod yaratildi", "success");
    } catch {
      showToast("QR yaratishda xatolik", "error");
    }
  };

  const handleMarkPaid = async () => {
    if (!selectedOrder) return;
    try {
      const updated = await apiRequest<Order>(
        `/orders/admin/orders/${selectedOrder.id}/mark-paid/`,
        { method: "POST" }
      );
      setSelectedOrder(updated);
      showToast("To‘lov holati PAID ga o‘zgartirildi", "success");
      loadData();
    } catch {
      showToast("Xatolik yuz berdi", "error");
    }
  };

  const handleQuickPrint = async (id: string) => {
    try {
      const detail = await apiRequest<Order>(`/orders/admin/orders/${id}/`);
      printOrderReceipt(detail, printedBy);
    } catch {
      showToast("Buyurtmani chop etish uchun yuklab bo‘lmadi", "error");
    }
  };

  return (
    <div className="space-y-6">
      {/* Compact Operational KPIs */}
      {stats && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          {[
            {
              label: "Jami buyurtma",
              value: stats.total_orders,
              icon: ShoppingCart,
              tone: "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50",
            },
            {
              label: "Jarayondagi",
              value: stats.pending_orders,
              icon: Clock,
              tone: "text-amber-600 bg-amber-50 dark:bg-amber-950/50",
            },
            {
              label: "Yetkazilgan",
              value: stats.completed_orders,
              icon: CheckCircle2,
              tone: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50",
            },
            {
              label: "Faol kuryerlar",
              value: stats.active_couriers,
              icon: Truck,
              tone: "text-sky-600 bg-sky-50 dark:bg-sky-950/50",
            },
          ].map((card) => (
            <div
              key={card.label}
              className="rounded-2xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-500">
                  {card.label}
                </span>
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-xl ${card.tone}`}
                >
                  <card.icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-zinc-900 dark:text-white">
                {card.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Header + Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
            Buyurtmalar boshqaruvi
          </h1>
          <p className="text-sm text-zinc-500">
            {user?.assigned_region
              ? `${user.assigned_region} bo‘yicha buyurtmalarni tasdiqlash, kuryerga yo‘naltirish va chop etish`
              : "Buyurtmalarni tasdiqlash, kuryerga yo‘naltirish va hudud bo‘yicha chop etish"}
          </p>
        </div>

        <div className="inline-flex rounded-2xl border border-zinc-200 bg-white p-1 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setViewTab("list")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 transition ${
              viewTab === "list"
                ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
            }`}
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            Buyurtmalar ro‘yxati
          </button>
          <button
            type="button"
            onClick={() => setViewTab("batch")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 transition ${
              viewTab === "batch"
                ? "bg-indigo-600 text-white"
                : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Mahsulot va hudud cheklari
          </button>
        </div>
      </div>

      {viewTab === "batch" ? (
        <OrderBatchReceiptsPanel printedBy={printedBy} accent="indigo" />
      ) : (
        <>
          <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:justify-end">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Raqam, ism, telefon..."
                className="w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-sm dark:border-zinc-800 dark:bg-zinc-900"
              />
            </div>
            <button
              type="button"
              onClick={loadData}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <RefreshCw className="h-4 w-4" />
              Yangilash
            </button>
          </div>

      {/* Status Filter Chips */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setStatusFilter("")}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            statusFilter === ""
              ? "bg-indigo-600 text-white"
              : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
          }`}
        >
          Barchasi
        </button>
        {ALL_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              statusFilter === s
                ? "bg-indigo-600 text-white"
                : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            }`}
          >
            {ORDER_STATUS_META[s].label}
          </button>
        ))}
      </div>

      {/* Orders Table / Cards */}
      <div className="rounded-3xl border border-zinc-200/80 bg-white p-3 sm:p-4 dark:border-zinc-800 dark:bg-zinc-900">
        {loading ? (
          <p className="py-10 text-center text-sm text-zinc-500">Yuklanmoqda...</p>
        ) : orders.length === 0 ? (
          <p className="py-10 text-center text-sm text-zinc-500">
            Buyurtmalar topilmadi.
          </p>
        ) : (
          <>
            <div className="space-y-3 md:hidden">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold">#{ord.order_number}</p>
                      <p className="text-[11px] text-zinc-400">
                        {formatDateTime(ord.created_at)}
                      </p>
                    </div>
                    <StatusBadge status={ord.status} />
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-zinc-900 dark:text-white">
                        {ord.customer_name}
                      </p>
                      <p className="text-zinc-500">{ord.customer_phone}</p>
                    </div>
                    <p className="text-sm font-extrabold text-zinc-900 dark:text-white">
                      {formatPrice(ord.final_amount)}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-200/70 pt-2.5 text-xs dark:border-zinc-800">
                    <span className="truncate text-zinc-500">
                      Kuryer: {ord.courier_name || "Biriktirilmagan"}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleQuickPrint(ord.id)}
                        title="Buyurtmani chop etish"
                        className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Chop etish
                      </button>
                      <button
                        type="button"
                        onClick={() => openDetail(ord.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/45 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-500/25 dark:border-indigo-400/40 dark:text-indigo-300"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Ochish
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-100 text-xs uppercase text-zinc-400 dark:border-zinc-800">
                  <tr>
                    <th className="py-3 pr-4">Buyurtma</th>
                    <th className="py-3 pr-4">Mijoz</th>
                    <th className="py-3 pr-4">Kuryer</th>
                    <th className="py-3 pr-4">Holat</th>
                    <th className="py-3 pr-4">To‘lov</th>
                    <th className="py-3 pr-4">Summa</th>
                    <th className="py-3 text-right">Boshqarish</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {orders.map((ord) => (
                    <tr key={ord.id}>
                      <td className="py-3 pr-4">
                        <p className="font-bold">#{ord.order_number}</p>
                        <p className="text-xs text-zinc-400">
                          {formatDateTime(ord.created_at)}
                        </p>
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-medium">{ord.customer_name}</p>
                        <p className="text-xs text-zinc-400">{ord.customer_phone}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        {ord.courier_name || (
                          <span className="text-zinc-400">Biriktirilmagan</span>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={ord.status} />
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <p>{PAYMENT_METHOD_LABEL[ord.payment_method]}</p>
                        <p className="text-zinc-400">
                          {PAYMENT_STATUS_LABEL[ord.payment_status]}
                        </p>
                      </td>
                      <td className="py-3 pr-4 font-bold">
                        {formatPrice(ord.final_amount)}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleQuickPrint(ord.id)}
                            title="Buyurtmani chop etish"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Chop etish
                          </button>
                          <button
                            type="button"
                            onClick={() => openDetail(ord.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/45 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-600 backdrop-blur-md transition hover:border-indigo-500/75 hover:bg-indigo-500/25 dark:border-indigo-400/40 dark:text-indigo-300"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Ochish
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
        </>
      )}

      {/* Order Detail Modal */}
      <Modal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={selectedOrder ? `Buyurtma #${selectedOrder.order_number}` : ""}
        maxWidth="max-w-3xl"
      >
        {selectedOrder && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 rounded-2xl bg-zinc-50 p-4 text-sm dark:bg-zinc-950">
                <p className="text-xs font-bold uppercase text-zinc-400">Mijoz</p>
                <p className="font-semibold">{selectedOrder.customer_name}</p>
                <a
                  href={`tel:${selectedOrder.customer_phone}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <Phone className="h-3.5 w-3.5" />
                  {selectedOrder.customer_phone}
                </a>
                {selectedOrder.customer_phone_secondary && (
                  <p className="text-xs text-zinc-500">
                    Qo‘shimcha: {selectedOrder.customer_phone_secondary}
                  </p>
                )}
                <p className="text-xs text-zinc-500">
                  📍 {selectedOrder.delivery_address}
                </p>
                {selectedOrder.delivery_latitude &&
                  selectedOrder.delivery_longitude && (
                    <a
                      href={`https://maps.google.com/?q=${selectedOrder.delivery_latitude},${selectedOrder.delivery_longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      Google Maps da ko‘rish
                    </a>
                  )}
                {selectedOrder.notes && (
                  <p className="text-xs text-amber-600">
                    Izoh: {selectedOrder.notes}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-4 rounded-2xl bg-zinc-50 p-4 dark:bg-zinc-950">
                <div>
                  <p className="text-xs font-bold uppercase text-zinc-400">
                    QR-kod & To‘lov
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {PAYMENT_METHOD_LABEL[selectedOrder.payment_method]} •{" "}
                    {PAYMENT_STATUS_LABEL[selectedOrder.payment_status]}
                  </p>
                  <p className="mt-1 text-base font-extrabold">
                    {formatPrice(selectedOrder.final_amount)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => printOrderReceipt(selectedOrder, printedBy)}
                      className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
                    >
                      <Printer className="h-3 w-3" />
                      Chop etish
                    </button>
                    <button
                      type="button"
                      onClick={handleRegenerateQR}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700"
                    >
                      <RefreshCw className="h-3 w-3" />
                      QR yangilash
                    </button>
                    {selectedOrder.payment_status === "PENDING" && (
                      <button
                        type="button"
                        onClick={handleMarkPaid}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        To‘landi
                      </button>
                    )}
                  </div>
                </div>
                {selectedOrder.qr_code_image ? (
                  <img
                    src={selectedOrder.qr_code_image}
                    alt="QR"
                    className="h-24 w-24 rounded-xl bg-white p-1"
                  />
                ) : (
                  <QrCode className="h-16 w-16 text-zinc-300" />
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
              <h4 className="mb-3 flex items-center gap-2 text-sm font-bold">
                <Truck className="h-4 w-4 text-indigo-500" />
                Kuryer biriktirish
              </h4>
              <div className="flex flex-col gap-2 sm:flex-row">
                <select
                  value={assignCourierId}
                  onChange={(e) => setAssignCourierId(e.target.value)}
                  className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <option value="">Kuryer tanlang...</option>
                  {couriers
                    .filter((c) => {
                      const ordReg = (selectedOrder.delivery_region || "").trim();
                      const cReg = (c.assigned_region || "").trim();
                      if (!ordReg || !cReg) return true;
                      return cReg === ordReg;
                    })
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.full_name} ({c.phone_number})
                        {c.assigned_region ? ` — ${c.assigned_region}` : ""}
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  disabled={!assignCourierId}
                  onClick={handleAssignCourier}
                  className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40 dark:bg-white dark:text-zinc-900"
                >
                  Biriktirish
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
              <h4 className="mb-3 text-sm font-bold">Buyurtma holatini o‘zgartirish</h4>
              <div className="grid gap-2 sm:grid-cols-3">
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as OrderStatus)}
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                >
                  {ALL_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {ORDER_STATUS_META[s].label}
                    </option>
                  ))}
                </select>
                <input
                  value={statusComment}
                  onChange={(e) => setStatusComment(e.target.value)}
                  placeholder="Izoh (ixtiyoriy)"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                />
                <button
                  type="button"
                  onClick={handleStatusChange}
                  className="rounded-xl border border-indigo-500/45 bg-indigo-500/15 px-4 py-2 text-sm font-semibold text-indigo-600 backdrop-blur-md hover:border-indigo-500/75 hover:bg-indigo-500/25 dark:border-indigo-400/40 dark:text-indigo-300"
                >
                  Holatni saqlash
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
                <h4 className="mb-2 text-xs font-bold uppercase text-zinc-400">
                  Mahsulotlar
                </h4>
                <div className="space-y-2 text-sm">
                  {selectedOrder.items?.map((item) => (
                    <div key={item.id} className="flex justify-between">
                      <span>
                        {item.product_name_snapshot} × {item.quantity}
                      </span>
                      <span className="font-semibold">
                        {formatPrice(item.total_price_snapshot)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
                <h4 className="mb-2 text-xs font-bold uppercase text-zinc-400">
                  Holat tarixi
                </h4>
                <div className="space-y-2 text-xs">
                  {selectedOrder.history?.map((h) => (
                    <div key={h.id} className="border-l-2 border-indigo-400 pl-2">
                      <p className="font-semibold">
                        {ORDER_STATUS_META[h.new_status]?.label || h.new_status}
                      </p>
                      <p className="text-zinc-400">
                        {formatDateTime(h.created_at)}{" "}
                        {h.changed_by_name ? `• ${h.changed_by_name}` : ""}
                      </p>
                      {h.comment && (
                        <p className="text-zinc-500">{h.comment}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
