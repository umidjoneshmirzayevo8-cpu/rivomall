"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Bot,
  ChevronRight,
  Layers,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Truck,
  Zap,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { ProductCard } from "@/components/shop/ProductCard";
import { ProductCardSkeleton } from "@/components/ui/Skeleton";
import type { HomeCatalogData, Product } from "@/types";

function ProductSection({
  title,
  subtitle,
  href,
  products,
  loading,
}: {
  title: string;
  subtitle: string;
  href: string;
  products: Product[];
  loading: boolean;
}) {
  if (!loading && products.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-3 py-7 sm:px-6 sm:py-10 lg:px-8">
      <div className="mb-4 flex items-end justify-between gap-3 sm:mb-6">
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-2xl dark:text-white">
            {title}
          </h2>
          <p className="mt-0.5 truncate text-xs text-zinc-500 sm:mt-1 sm:text-sm dark:text-zinc-400">
            {subtitle}
          </p>
        </div>
        <Link
          href={href}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-orange-600 transition hover:gap-2 sm:gap-1.5 sm:text-sm dark:text-orange-400"
        >
          Barchasi <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={i} />)
          : products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
      </div>
    </section>
  );
}

export default function HomePage() {
  const router = useRouter();
  const [data, setData] = useState<HomeCatalogData | null>(null);
  const [loading, setLoading] = useState(true);
  const [heroSearch, setHeroSearch] = useState("");

  useEffect(() => {
    apiRequest<HomeCatalogData>("/catalog/home/", { auth: false })
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = heroSearch.trim();
    router.push(q ? `/products?search=${encodeURIComponent(q)}` : "/products");
  };

  return (
    <div className="pb-12 sm:pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-zinc-950">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(249,115,22,0.16),transparent_45%),radial-gradient(circle_at_bottom_left,rgba(245,158,11,0.10),transparent_40%)]" />
        <div className="relative mx-auto max-w-7xl px-3 py-8 sm:px-6 sm:py-20 lg:px-8">
          {/* Mobile quick search */}
          <form onSubmit={handleHeroSearch} className="mb-6 md:hidden">
            <div className="relative flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="search"
                  value={heroSearch}
                  onChange={(e) => setHeroSearch(e.target.value)}
                  placeholder="Nima qidiryapsiz?"
                  className="w-full rounded-2xl border border-zinc-200 bg-zinc-50 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-orange-500 focus:bg-white dark:border-zinc-800 dark:bg-zinc-900"
                />
              </div>
              <button
                type="submit"
                className="shrink-0 rounded-2xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white active:scale-95"
              >
                Izlash
              </button>
            </div>
          </form>

          <div className="grid items-center gap-8 sm:gap-12 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="lg:col-span-7"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50/80 px-3 py-1 text-[11px] font-semibold text-orange-700 sm:px-3.5 sm:text-xs dark:border-orange-900 dark:bg-orange-950/60 dark:text-orange-300">
                <Sparkles className="h-3.5 w-3.5" />
                Yangi avlod online savdo tajribasi
              </div>

              <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-zinc-900 sm:mt-5 sm:text-5xl lg:text-6xl dark:text-white">
                Sifatli texnika va mahsulotlar{" "}
                <span className="bg-gradient-to-r from-orange-600 to-amber-500 bg-clip-text text-transparent">
                  bir necha soatda
                </span>{" "}
                eshigingizda.
              </h1>

              <p className="mt-3.5 max-w-2xl text-sm leading-relaxed text-zinc-600 sm:mt-5 sm:text-lg dark:text-zinc-400">
                RivoMall — veb-sayt va Telegram bot orqali yagona narxda xarid qilish,
                naqd yoki karta orqali qulay to‘lov va har bir buyurtma uchun xavfsiz
                QR-kod kafolati.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-8 sm:gap-3.5">
                <Link
                  href="/products"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-orange-500/45 bg-orange-500/15 px-5 py-3 text-sm font-semibold text-orange-600 backdrop-blur-md transition hover:border-orange-500/75 hover:bg-orange-500/25 active:scale-95 sm:flex-none sm:px-6 sm:py-3.5 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25"
                >
                  Katalogni ko‘rish
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/categories"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-zinc-300/70 bg-zinc-900/5 px-5 py-3 text-sm font-semibold text-zinc-800 backdrop-blur-md transition hover:bg-zinc-900/10 active:scale-95 sm:flex-none sm:px-6 sm:py-3.5 dark:border-white/15 dark:bg-white/5 dark:text-zinc-100 dark:hover:bg-white/10"
                >
                  Kategoriyalar
                </Link>
              </div>

              <div className="mt-7 grid grid-cols-3 gap-3 border-t border-zinc-100 pt-6 sm:mt-10 sm:gap-4 sm:pt-8 dark:border-zinc-800/80">
                <div>
                  <p className="text-base font-bold text-zinc-900 sm:text-xl dark:text-white">Tezkor</p>
                  <p className="text-[11px] text-zinc-500 sm:text-xs dark:text-zinc-400">
                    Kuryerlik yetkazish
                  </p>
                </div>
                <div>
                  <p className="text-base font-bold text-zinc-900 sm:text-xl dark:text-white">QR Kafolat</p>
                  <p className="text-[11px] text-zinc-500 sm:text-xs dark:text-zinc-400">
                    Har bir buyurtmada
                  </p>
                </div>
                <div>
                  <p className="text-base font-bold text-zinc-900 sm:text-xl dark:text-white">Bot + Web</p>
                  <p className="text-[11px] text-zinc-500 sm:text-xs dark:text-zinc-400">
                    Yagona sinxron baza
                  </p>
                </div>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-5"
            >
              {[
                {
                  icon: Truck,
                  title: "Ekspress Yetkazish",
                  desc: "Buyurtma holatini real vaqtda kuzating",
                  color: "text-orange-600 bg-orange-50 dark:bg-orange-950/60 dark:text-orange-400",
                },
                {
                  icon: QrCode,
                  title: "Xavfsiz QR-kod",
                  desc: "Kuryer va admin uchun tezkor tekshiruv",
                  color: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-400",
                },
                {
                  icon: Bot,
                  title: "Telegram Bot",
                  desc: "Bot orqali xarid va holat bildirishnomalari",
                  color: "text-sky-600 bg-sky-50 dark:bg-sky-950/60 dark:text-sky-400",
                },
                {
                  icon: ShieldCheck,
                  title: "Qulay To‘lov",
                  desc: "Naqd pul yoki karta orqali belgilang",
                  color: "text-amber-600 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-400",
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 backdrop-blur-sm sm:rounded-3xl sm:p-5 dark:border-zinc-800 dark:bg-zinc-900/70"
                >
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-xl sm:h-11 sm:w-11 sm:rounded-2xl ${card.color}`}
                  >
                    <card.icon className="h-4 w-4 sm:h-5 sm:w-5" />
                  </div>
                  <h3 className="mt-3 text-xs font-semibold text-zinc-900 sm:mt-4 sm:text-sm dark:text-white">
                    {card.title}
                  </h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-500 sm:text-xs dark:text-zinc-400">
                    {card.desc}
                  </p>
                </div>
              ))}
            </motion.div>
          </div>
        </div>
      </section>

      {/* Popular Categories */}
      {(loading || (data?.popular_categories && data.popular_categories.length > 0)) && (
        <section className="mx-auto max-w-7xl px-3 pt-8 pb-4 sm:px-6 sm:pt-12 sm:pb-6 lg:px-8">
          <div className="mb-4 flex items-end justify-between sm:mb-6">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-2xl dark:text-white">
                Ommabop kategoriyalar
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500 sm:mt-1 sm:text-sm dark:text-zinc-400">
                Eng ko‘p qidirilayotgan bo‘limlar
              </p>
            </div>
            <Link
              href="/categories"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-orange-600 sm:text-sm dark:text-orange-400"
            >
              Barchasi <ChevronRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="no-scrollbar -mx-3 flex snap-x gap-3 overflow-x-auto px-3 pb-1 sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-4 sm:px-0">
            {loading
              ? Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-20 w-44 shrink-0 animate-pulse rounded-2xl bg-zinc-200/80 sm:h-24 sm:w-auto dark:bg-zinc-800/80"
                  />
                ))
              : data?.popular_categories.map((cat) => (
                  <Link
                    key={cat.id}
                    href={`/products?category=${cat.slug}`}
                    className="group flex w-48 shrink-0 snap-start items-center justify-between gap-2 rounded-2xl border border-zinc-200/80 bg-white p-3.5 transition hover:border-orange-300 hover:shadow-soft active:scale-95 sm:w-auto sm:p-4 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-orange-700"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-zinc-900 group-hover:text-orange-600 dark:text-white dark:group-hover:text-orange-400">
                        {cat.name}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {cat.products_count} ta mahsulot
                      </p>
                    </div>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600 group-hover:bg-orange-50 group-hover:text-orange-600 sm:h-10 sm:w-10 dark:bg-zinc-800 dark:text-zinc-300">
                      <Layers className="h-4 w-4 sm:h-5 sm:w-5" />
                    </div>
                  </Link>
                ))}
          </div>
        </section>
      )}

      {/* Featured Products */}
      <ProductSection
        title="Tavsiya etilgan mahsulotlar"
        subtitle="Mutaxassislarimiz tomonidan saralangan eng yaxshi takliflar"
        href="/products?is_featured=true"
        products={data?.featured_products || []}
        loading={loading}
      />

      {/* Special Offer Banner */}
      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-zinc-900 via-orange-950 to-zinc-900 px-6 py-10 text-white shadow-xl sm:px-12">
          <div className="relative z-10 flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-amber-300">
                <Tag className="h-3.5 w-3.5" />
                Maxsus takliflar
              </div>
              <h2 className="mt-3 text-2xl font-bold sm:text-3xl">
                Eng sara chegirmali mahsulotlar — qulay narxlarda!
              </h2>
              <p className="mt-2 text-sm text-zinc-300">
                Chegirmali mahsulotlarni ko‘ring va O‘zbekiston bo‘ylab tezkor yetkazib berish bilan buyurtma bering.
              </p>
            </div>
            <Link
              href="/products?has_discount=true"
              className="inline-flex shrink-0 items-center gap-2 rounded-2xl bg-white px-6 py-3 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-100"
            >
              <Zap className="h-4 w-4 text-orange-600" />
              Chegirmalarni ko‘rish
            </Link>
          </div>
        </div>
      </section>

      {/* Discounted Products */}
      <ProductSection
        title="Chegirmadagi mahsulotlar"
        subtitle="Eng foydali narxlarda xarid qiling"
        href="/products?has_discount=true"
        products={data?.discounted_products || []}
        loading={loading}
      />

      {/* New Arrivals */}
      <ProductSection
        title="Yangi kelgan mahsulotlar"
        subtitle="Do‘konimizga eng so‘nggi qo‘shilgan tovarlar"
        href="/products?is_new_arrival=true"
        products={data?.new_arrivals || []}
        loading={loading}
      />

      {/* Best Sellers */}
      <ProductSection
        title="Eng ko‘p sotilganlar"
        subtitle="Mijozlarimiz eng ko‘p tanlagan mahsulotlar"
        href="/products?ordering=-sales_count"
        products={data?.best_sellers || []}
        loading={loading}
      />
    </div>
  );
}
