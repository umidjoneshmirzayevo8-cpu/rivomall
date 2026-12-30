"use client";

import React, { useEffect, useState } from "react";
import { MapPin, Save, Settings } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { UZBEKISTAN_REGION_NAMES } from "@/lib/regions";
import { useToast } from "@/store/ToastContext";
import type { StoreSetting } from "@/types";

export default function AdminSettingsPage() {
  const { showToast } = useToast();
  const [form, setForm] = useState<StoreSetting | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest<StoreSetting>("/settings/admin/")
      .then(setForm)
      .catch(() => {});
  }, []);

  if (!form) {
    return <p className="py-10 text-center text-sm text-zinc-500">Yuklanmoqda...</p>;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("store_name", form.store_name);
      fd.append("tagline", form.tagline);
      fd.append("support_phone", form.support_phone);
      fd.append("support_email", form.support_email);
      fd.append("address", form.address);
      fd.append("working_hours", form.working_hours);
      fd.append("telegram_support_username", form.telegram_support_username);
      fd.append("delivery_base_fee", String(form.delivery_base_fee));
      fd.append("free_delivery_threshold", "0");
      fd.append(
        "region_delivery_fees",
        JSON.stringify(form.region_delivery_fees || {})
      );
      fd.append("cash_payment_enabled", String(form.cash_payment_enabled));
      fd.append("card_payment_enabled", String(form.card_payment_enabled));
      fd.append(
        "telegram_notifications_enabled",
        String(Boolean(form.telegram_notifications_enabled))
      );
      fd.append("telegram_admin_chat_id", form.telegram_admin_chat_id || "");
      fd.append("is_store_open", String(form.is_store_open));
      if (logoFile) fd.append("store_logo", logoFile);

      const updated = await apiRequest<StoreSetting>("/settings/admin/", {
        method: "PATCH",
        body: fd,
      });
      setForm(updated);
      showToast("Do‘kon sozlamalari saqlandi", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Saqlashda xatolik",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-zinc-900 dark:text-white">
          <Settings className="h-6 w-6 text-orange-500" />
          Do‘kon sozlamalari
        </h1>
        <p className="text-sm text-zinc-500">
          Brending, yetkazib berish tariflari, to‘lov usullari va Telegram bot sozlamalari
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-3xl border border-zinc-200/80 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-500">
              Do‘kon nomi
            </label>
            <input
              value={form.store_name}
              onChange={(e) => setForm({ ...form, store_name: e.target.value })}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-500">
              Logo yangilash
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-zinc-500">
              Shior (Tagline)
            </label>
            <input
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-500">
              Aloqa telefoni
            </label>
            <input
              value={form.support_phone}
              onChange={(e) =>
                setForm({ ...form, support_phone: e.target.value })
              }
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-500">
              Email
            </label>
            <input
              value={form.support_email}
              onChange={(e) =>
                setForm({ ...form, support_email: e.target.value })
              }
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-zinc-500">
              Standart yetkazib berish narxi (so‘m)
            </label>
            <input
              type="number"
              min={0}
              value={form.delivery_base_fee}
              onChange={(e) =>
                setForm({ ...form, delivery_base_fee: e.target.value })
              }
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            />
            <p className="mt-1 text-[11px] text-zinc-400">
              Alohida narx kiritilmagan viloyatlar uchun shu standart narx qo‘llaniladi.
            </p>
          </div>
          <div className="sm:col-span-2 space-y-3 rounded-2xl border border-zinc-200/80 bg-zinc-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-orange-500" />
              <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
                Viloyatlar bo‘yicha yetkazib berish narxlari (so‘m)
              </h2>
            </div>
            <p className="text-xs text-zinc-500">
              Har bir viloyat uchun alohida yetkazib berish narxini kiriting. Bo‘sh qoldirilsa, standart narx ishlatiladi.
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {UZBEKISTAN_REGION_NAMES.map((region) => (
                <div key={region}>
                  <label className="mb-1 block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                    {region}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="1000"
                    placeholder={String(form.delivery_base_fee || "0")}
                    value={form.region_delivery_fees?.[region] ?? ""}
                    onChange={(e) => {
                      const nextFees = { ...(form.region_delivery_fees || {}) };
                      if (e.target.value === "") {
                        delete nextFees[region];
                      } else {
                        nextFees[region] = e.target.value;
                      }
                      setForm({ ...form, region_delivery_fees: nextFees });
                    }}
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-900"
                  />
                </div>
              ))}
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-500">
              Telegram Support Username
            </label>
            <input
              value={form.telegram_support_username}
              onChange={(e) =>
                setForm({ ...form, telegram_support_username: e.target.value })
              }
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-500">
              Telegram Admin Chat / Guruh ID
            </label>
            <input
              value={form.telegram_admin_chat_id || ""}
              onChange={(e) =>
                setForm({ ...form, telegram_admin_chat_id: e.target.value })
              }
              placeholder="-100..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-zinc-500">
              Manzil
            </label>
            <input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-5 border-t border-zinc-100 pt-4 text-sm dark:border-zinc-800">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.is_store_open}
              onChange={(e) =>
                setForm({ ...form, is_store_open: e.target.checked })
              }
            />
            Do‘kon ochiq (Buyurtma qabul qilinadi)
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.cash_payment_enabled}
              onChange={(e) =>
                setForm({ ...form, cash_payment_enabled: e.target.checked })
              }
            />
            Naqd to‘lov yoqilgan
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.card_payment_enabled}
              onChange={(e) =>
                setForm({ ...form, card_payment_enabled: e.target.checked })
              }
            />
            Karta orqali to‘lov yoqilgan
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={Boolean(form.telegram_notifications_enabled)}
              onChange={(e) =>
                setForm({
                  ...form,
                  telegram_notifications_enabled: e.target.checked,
                })
              }
            />
            Telegram xabarnomalar yoqilgan
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 px-6 py-3 text-sm font-semibold  disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? "Saqlanmoqda..." : "Sozlamalarni saqlash"}
        </button>
      </form>
    </div>
  );
}
