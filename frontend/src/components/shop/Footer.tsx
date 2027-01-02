"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Mail, MapPin, Phone, Send } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { apiRequest } from "@/lib/api";
import type { StoreSetting } from "@/types";

export function Footer() {
  const [setting, setSetting] = useState<StoreSetting | null>(null);

  useEffect(() => {
    apiRequest<StoreSetting>("/settings/public/", { auth: false })
      .then(setSetting)
      .catch(() => {});
  }, []);

  return (
    <footer className="border-t border-zinc-200/80 bg-white pb-20 md:pb-0 dark:border-zinc-800/80 dark:bg-zinc-950">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-4 md:gap-10">
          <div className="col-span-2 space-y-4 md:col-span-1">
            <Link href="/" className="inline-flex items-center">
              <BrandLogo storeName={setting?.store_name || "RivoMall"} />
            </Link>
            <p className="text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
              {setting?.tagline ||
                "Sifatli mahsulotlar, tezkor kuryerlik xizmati va QR kod bilan kafolatlangan buyurtmalar."}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <span className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-600 dark:border-zinc-800 dark:text-zinc-300">
                💵 Naqd pul
              </span>
              <span className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-600 dark:border-zinc-800 dark:text-zinc-300">
                💳 Karta orqali
              </span>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Xaridorlarga
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-zinc-500 dark:text-zinc-400">
              <li>
                <Link href="/products" className="hover:text-orange-600">
                  Barcha mahsulotlar
                </Link>
              </li>
              <li>
                <Link href="/categories" className="hover:text-orange-600">
                  Kategoriyalar
                </Link>
              </li>
              <li>
                <Link href="/orders" className="hover:text-orange-600">
                  Buyurtmalarim
                </Link>
              </li>
              <li>
                <Link href="/cart" className="hover:text-orange-600">
                  Savat
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Kompaniya
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-zinc-500 dark:text-zinc-400">
              <li>
                <Link href="/about" className="hover:text-orange-600">
                  Biz haqimizda
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-orange-600">
                  Aloqa
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-orange-600">
                  Maxfiylik siyosati
                </Link>
              </li>
              <li>
                <Link href="/kuryermanagement" className="hover:text-orange-600">
                  Kuryerlar bo‘limi
                </Link>
              </li>
              <li>
                <Link href="/operatormanagement" className="hover:text-orange-600">
                  Operatorlar bo‘limi
                </Link>
              </li>
              <li>
                <Link href="/rivomallmanagementadmin/gate" className="hover:text-orange-600">
                  Boshqaruv paneli
                </Link>
              </li>
            </ul>
          </div>

          <div className="col-span-2 md:col-span-1">
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Aloqa markazi
            </h4>
            <ul className="mt-4 space-y-3 text-sm text-zinc-500 dark:text-zinc-400">
              <li className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 text-orange-500" />
                <span>{setting?.support_phone || "+998 90 123 45 67"}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 text-orange-500" />
                <span>{setting?.support_email || "support@rivomall.uz"}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Send className="h-4 w-4 text-orange-500" />
                <span>{setting?.telegram_support_username || "@rivomall_support"}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
                <span>{setting?.address || "Toshkent sh., Amir Temur 108"}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-zinc-100 pt-6 text-xs text-zinc-400 sm:flex-row dark:border-zinc-800/80">
          <p>© {new Date().getFullYear()} {setting?.store_name || "RivoMall"}. Barcha huquqlar himoyalangan.</p>
          <p>Ish vaqti: {setting?.working_hours || "09:00 - 22:00"}</p>
        </div>
      </div>
    </footer>
  );
}
