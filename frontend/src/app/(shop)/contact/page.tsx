"use client";

import React, { useEffect, useState } from "react";
import { Clock, Mail, MapPin, Phone, Send } from "lucide-react";
import { apiRequest } from "@/lib/api";
import type { StoreSetting } from "@/types";

export default function ContactPage() {
  const [setting, setSetting] = useState<StoreSetting | null>(null);

  useEffect(() => {
    apiRequest<StoreSetting>("/settings/public/", { auth: false })
      .then(setSetting)
      .catch(() => {});
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="text-center">
        <h1 className="text-3xl font-bold tracking-tight text-zinc-900 sm:text-4xl dark:text-white">
          Biz bilan bog‘laning
        </h1>
        <p className="mx-auto mt-2 max-w-xl text-sm text-zinc-500 dark:text-zinc-400">
          Buyurtmalar, hamkorlik yoki mahsulotlar bo‘yicha istalgan savolingizga
          tezkor javob beramiz.
        </p>
      </div>

      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[
          {
            icon: Phone,
            label: "Telefon raqam",
            value: setting?.support_phone || "+998 90 123 45 67",
          },
          {
            icon: Send,
            label: "Telegram qo‘llab-quvvatlash",
            value: setting?.telegram_support_username || "@rivomall_support",
          },
          {
            icon: Mail,
            label: "Email manzil",
            value: setting?.support_email || "support@rivomall.uz",
          },
          {
            icon: Clock,
            label: "Ish vaqti",
            value: setting?.working_hours || "09:00 - 22:00 (Har kuni)",
          },
          {
            icon: MapPin,
            label: "Manzil",
            value: setting?.address || "Toshkent sh., Amir Temur 108",
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-3xl border border-zinc-200/80 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-50 text-orange-600 dark:bg-orange-950/60 dark:text-orange-400">
              <item.icon className="h-5 w-5" />
            </div>
            <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              {item.label}
            </p>
            <p className="mt-1 text-base font-bold text-zinc-900 dark:text-white">
              {item.value}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
