"use client";

import React from "react";
import Link from "next/link";
import { Bot, QrCode, ShieldCheck, Truck } from "lucide-react";

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-zinc-200/80 bg-white p-8 sm:p-12 dark:border-zinc-800 dark:bg-zinc-900">
        <span className="inline-block rounded-full bg-orange-50 px-3.5 py-1 text-xs font-semibold text-orange-600 dark:bg-orange-950/60 dark:text-orange-400">
          RivoMall haqida
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-zinc-900 sm:text-4xl dark:text-white">
          Zamonaviy savdo, kuryerlik logistikasi va Telegram ekotizimi
        </h1>
        <p className="mt-4 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
          RivoMall — mijozlarga qulay, shaffof va tezkor online xarid tajribasini
          taqdim etish uchun yaratilgan to‘liq integratsiyalashgan savdo
          platformasi. Veb-sayt va Telegram bot yagona ma’lumotlar bazasi orqali
          ishlaydi, shuning uchun savatingiz va buyurtmalaringiz har ikki
          platformada bir xil ko‘rinadi.
        </p>

        <div className="mt-10 grid gap-5 sm:grid-cols-2">
          {[
            {
              icon: Truck,
              title: "Tezkor kuryerlar tarmog‘i",
              desc: "Har bir buyurtma kuryerga biriktirilgandan boshlab real vaqtda kuzatiladi.",
            },
            {
              icon: QrCode,
              title: "Xavfsiz QR-kod tizimi",
              desc: "Buyurtmalar shaxsiy ma’lumotlarni oshkor qilmaydigan kriptografik QR-kod orqali tasdiqlanadi.",
            },
            {
              icon: Bot,
              title: "Aqlli Telegram bildirishnomalar",
              desc: "Buyurtma holati o‘zgarganda mijoz va kuryerga avtomatik xabar yuboriladi.",
            },
            {
              icon: ShieldCheck,
              title: "Moslashuvchan to‘lov",
              desc: "Buyurtma berishda naqd pul yoki karta orqali to‘lovni o‘zingiz tanlaysiz.",
            },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-2xl border border-zinc-200/70 bg-zinc-50/60 p-5 dark:border-zinc-800 dark:bg-zinc-950/50"
            >
              <card.icon className="h-6 w-6 text-orange-600 dark:text-orange-400" />
              <h3 className="mt-3 text-base font-bold">{card.title}</h3>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                {card.desc}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            href="/products"
            className="rounded-xl border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 px-6 py-3 text-sm font-semibold "
          >
            Mahsulotlarni ko‘rish
          </Link>
          <Link
            href="/contact"
            className="rounded-xl border border-zinc-200 px-6 py-3 text-sm font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Bog‘lanish
          </Link>
        </div>
      </div>
    </div>
  );
}
