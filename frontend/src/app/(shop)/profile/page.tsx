"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  KeyRound,
  Package,
  Save,
  ShieldCheck,
  User,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { formatDateTime, formatPrice } from "@/lib/format";
import { useAuth } from "@/store/AuthContext";
import { useToast } from "@/store/ToastContext";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { Order, PaginatedResponse } from "@/types";

type ProfileTab = "profile" | "orders";

export default function ProfilePage() {
  const { user, isAuthenticated, loading, refreshUser } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<ProfileTab>("profile");
  const [activeOrders, setActiveOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [defaultAddress, setDefaultAddress] = useState("");
  const [landmark, setLandmark] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  const loadActiveOrders = useCallback(async () => {
    if (!isAuthenticated) return;
    setOrdersLoading(true);
    try {
      const res = await apiRequest<PaginatedResponse<Order>>(
        "/orders/my/?active_only=true"
      );
      setActiveOrders(res.results);
    } catch {
      setActiveOrders([]);
    } finally {
      setOrdersLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name || "");
      setEmail(user.email || "");
      setDefaultAddress(user.customer_profile?.default_address || "");
      setLandmark(user.customer_profile?.landmark || "");
      loadActiveOrders();
    }
  }, [user, loadActiveOrders]);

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

  if (!loading && !isAuthenticated) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState
          icon={User}
          title="Profilga kirish"
          description="Shaxsiy ma’lumotlaringizni boshqarish uchun tizimga kiring."
          actionLabel="Kirish"
          actionHref="/login?next=/profile"
        />
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiRequest("/auth/me/", {
        method: "PATCH",
        body: {
          full_name: fullName,
          email: email || null,
          default_address: defaultAddress,
          landmark,
        },
      });
      await refreshUser();
      showToast("Profil ma’lumotlari yangilandi", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Saqlashda xatolik",
        "error"
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPw(true);
    try {
      await apiRequest("/auth/change-password/", {
        method: "POST",
        body: {
          old_password: oldPassword,
          new_password: newPassword,
          new_password_confirm: newPasswordConfirm,
        },
      });
      setOldPassword("");
      setNewPassword("");
      setNewPasswordConfirm("");
      showToast("Parol muvaffaqiyatli o‘zgartirildi", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Parolni almashtirishda xatolik",
        "error"
      );
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 pb-24 sm:px-6 sm:pb-10 lg:px-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">
          Shaxsiy kabinet
        </h1>

        <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setTab("profile")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === "profile"
                ? "bg-orange-500 text-white"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            }`}
          >
            <User className="h-3.5 w-3.5" />
            Profil
          </button>
          <button
            type="button"
            onClick={() => setTab("orders")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === "orders"
                ? "bg-orange-500 text-white"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            }`}
          >
            <Package className="h-3.5 w-3.5" />
            Buyurtmalarim
            {activeOrders.length > 0 && (
              <span className="rounded-full bg-zinc-900/15 px-1.5 py-0.5 text-[10px] font-bold">
                {activeOrders.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {tab === "orders" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-zinc-500">
              Aktiv buyurtmalaringiz — mahsulot unikalligini tasdiqlash uchun kuryerga Buyurtma ID sini ko‘rsating.
            </p>
            <Link
              href="/orders"
              className="text-xs font-semibold text-orange-600 hover:underline dark:text-orange-400"
            >
              To‘liq sahifada ochish →
            </Link>
          </div>

          {ordersLoading ? (
            <p className="py-8 text-center text-sm text-zinc-500">Yuklanmoqda...</p>
          ) : activeOrders.length === 0 ? (
            <EmptyState
              icon={Package}
              title="Aktiv buyurtmalar yo‘q"
              description="Topshirilgan buyurtmalar aktiv ro‘yxatdan avtomatik o‘chiriladi."
              actionLabel="Katalogga o‘tish"
              actionHref="/products"
            />
          ) : (
            <div className="space-y-4">
              {activeOrders.map((order) => (
                <div
                  key={order.id}
                  className="space-y-3 rounded-3xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-base font-bold text-zinc-900 dark:text-white">
                          #{order.order_number}
                        </span>
                        <StatusBadge status={order.status} />
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">
                        {formatDateTime(order.created_at)} • {order.items_count} dona •{" "}
                        {formatPrice(order.final_amount)}
                      </p>
                    </div>

                    <Link
                      href="/orders"
                      className="rounded-xl border border-orange-500/45 bg-orange-500/15 px-3.5 py-2 text-xs font-semibold text-orange-600 dark:text-orange-300"
                    >
                      Batafsil / QR
                    </Link>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-500/25 bg-orange-500/5 px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck className="h-5 w-5 shrink-0 text-orange-500" />
                      <div>
                        <p className="text-[11px] font-semibold uppercase text-zinc-500">
                          Buyurtma ID
                        </p>
                        <p className="font-mono text-sm font-extrabold text-zinc-900 dark:text-white">
                          {order.order_number}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyOrderId(order.order_number)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                    >
                      {copiedId === order.order_number ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          Nusxalandi
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Nusxalash
                        </>
                      )}
                    </button>
                  </div>

                  {order.courier_info && (
                    <p className="text-xs text-zinc-500">
                      Kuryer: <strong>{order.courier_info.full_name}</strong> ({order.courier_info.phone_number})
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-8 md:grid-cols-2">
          <form
            onSubmit={handleSaveProfile}
            className="space-y-4 rounded-3xl border border-zinc-200/80 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <User className="h-5 w-5 text-orange-500" />
              Asosiy ma’lumotlar
            </h2>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-500">
                Telefon raqami
              </label>
              <input
                disabled
                value={user?.phone_number || ""}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-100 px-3.5 py-2.5 text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-500">
                Ism-familiya
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-500">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            {user?.role === "CUSTOMER" && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-500">
                    Doimiy manzil
                  </label>
                  <input
                    value={defaultAddress}
                    onChange={(e) => setDefaultAddress(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-500">
                    Mo‘ljal
                  </label>
                  <input
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={savingProfile}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-orange-500/45 bg-orange-500/15 py-3 text-sm font-semibold text-orange-600 backdrop-blur-md transition hover:border-orange-500/75 hover:bg-orange-500/25 disabled:opacity-50 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25"
            >
              <Save className="h-4 w-4" />
              {savingProfile ? "Saqlanmoqda..." : "O‘zgarishlarni saqlash"}
            </button>
          </form>

          <form
            onSubmit={handleChangePassword}
            className="h-fit space-y-4 rounded-3xl border border-zinc-200/80 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <KeyRound className="h-5 w-5 text-orange-500" />
              Parolni yangilash
            </h2>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-500">
                Joriy parol
              </label>
              <input
                required
                type="password"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-500">
                Yangi parol
              </label>
              <input
                required
                minLength={8}
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-500">
                Yangi parolni tasdiqlang
              </label>
              <input
                required
                minLength={8}
                type="password"
                value={newPasswordConfirm}
                onChange={(e) => setNewPasswordConfirm(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            <button
              type="submit"
              disabled={savingPw}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 py-3 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
            >
              {savingPw ? "Saqlanmoqda..." : "Parolni almashtirish"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
