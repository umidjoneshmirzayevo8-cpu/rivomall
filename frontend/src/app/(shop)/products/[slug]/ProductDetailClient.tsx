"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Minus,
  Package,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Zap,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { useCart } from "@/store/CartContext";
import { ProductCard } from "@/components/shop/ProductCard";
import { Skeleton } from "@/components/ui/Skeleton";
import type { Product } from "@/types";

function resolveSlug(paramSlug?: string): string {
  if (paramSlug && paramSlug !== "_") return paramSlug;
  if (typeof window !== "undefined") {
    const parts = window.location.pathname.split("/").filter(Boolean);
    if (parts[0] === "products" && parts[1] && parts[1] !== "_") {
      return decodeURIComponent(parts[1]);
    }
  }
  return "";
}

export function ProductDetailClient() {
  const params = useParams<{ slug?: string }>();
  const pathname = usePathname();
  const router = useRouter();
  const { addToCart } = useCart();

  const [slug, setSlug] = useState<string>(() => resolveSlug(params?.slug));
  const [product, setProduct] = useState<Product | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSlug(resolveSlug(params?.slug));
  }, [params?.slug, pathname]);

  useEffect(() => {
    if (!slug) {
      setProduct(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    apiRequest<Product>(`/catalog/products/${encodeURIComponent(slug)}/`, {
      auth: false,
    })
      .then((res) => {
        setProduct(res);
        setSelectedImage(res.images?.[0]?.image || res.primary_image || null);
      })
      .catch(() => setProduct(null))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-2">
          <Skeleton className="aspect-square rounded-3xl" />
          <div className="space-y-4">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-10 w-3/4" />
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-32 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Mahsulot topilmadi</h1>
        <Link
          href="/products"
          className="mt-6 inline-block rounded-xl border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 px-5 py-2.5 text-sm font-semibold "
        >
          Katalogga qaytish
        </Link>
      </div>
    );
  }

  const gallery = product.images || [];
  const touchStartX = useRef<number | null>(null);
  const currentImgIndex = Math.max(
    0,
    gallery.findIndex((g) => g.image === selectedImage)
  );

  const cycleImage = (delta: number) => {
    if (gallery.length <= 1) return;
    const nextIdx = (currentImgIndex + delta + gallery.length) % gallery.length;
    setSelectedImage(gallery[nextIdx].image);
  };

  const specEntries = Object.entries(product.specifications || {});

  const handleBuyNow = () => {
    sessionStorage.setItem(
      "rivomall_buy_now",
      JSON.stringify({ product, quantity: qty })
    );
    router.push("/checkout?mode=buy_now");
  };

  return (
    <div className="mx-auto max-w-7xl px-3 py-6 pb-24 sm:px-6 sm:py-10 md:pb-12 lg:px-8">
      {/* Breadcrumb */}
      <nav className="mb-4 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-xs font-medium text-zinc-500 sm:mb-6 sm:gap-2">
        <Link href="/" className="shrink-0 hover:text-zinc-900 dark:hover:text-white">
          Bosh sahifa
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        <Link
          href={`/products?category=${product.category_slug}`}
          className="shrink-0 hover:text-zinc-900 dark:hover:text-white"
        >
          {product.category_name}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate text-zinc-900 dark:text-zinc-200">
          {product.name}
        </span>
      </nav>

      <div className="grid gap-6 sm:gap-10 lg:grid-cols-12">
        {/* Gallery */}
        <div className="space-y-3 sm:space-y-4 lg:col-span-6">
          <div
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null || gallery.length <= 1) return;
              const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
              const diff = touchStartX.current - endX;
              if (Math.abs(diff) > 40) {
                cycleImage(diff > 0 ? 1 : -1);
              }
              touchStartX.current = null;
            }}
            className="relative aspect-square overflow-hidden rounded-3xl border border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-900"
          >
            {selectedImage ? (
              <img
                src={selectedImage}
                alt={product.name}
                className="h-full w-full object-contain p-4"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-zinc-400">
                <Package className="h-20 w-20 stroke-[1.2]" />
              </div>
            )}
            {product.discount_percent > 0 && (
              <span className="absolute left-3 top-3 rounded-full bg-rose-500 px-3 py-1 text-xs font-bold text-white sm:left-4 sm:top-4">
                -{product.discount_percent}%
              </span>
            )}
            {gallery.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Oldingi rasm"
                  onClick={() => cycleImage(-1)}
                  className="absolute left-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-zinc-800 shadow backdrop-blur-sm transition hover:bg-white active:scale-90 dark:bg-zinc-900/85 dark:text-zinc-100"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Keyingi rasm"
                  onClick={() => cycleImage(1)}
                  className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-zinc-800 shadow backdrop-blur-sm transition hover:bg-white active:scale-90 dark:bg-zinc-900/85 dark:text-zinc-100"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/30 px-2.5 py-1 backdrop-blur-sm">
                  {gallery.map((g, idx) => (
                    <button
                      key={g.id}
                      type="button"
                      aria-label={`Rasm ${idx + 1}`}
                      onClick={() => setSelectedImage(g.image)}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === currentImgIndex ? "w-4 bg-white" : "w-1.5 bg-white/50"
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>

          {gallery.length > 1 && (
            <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1 sm:gap-3">
              {gallery.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedImage(img.image)}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-2xl border-2 bg-white p-1 transition sm:h-20 sm:w-20 dark:bg-zinc-900 ${
                    selectedImage === img.image
                      ? "border-orange-600"
                      : "border-zinc-200 opacity-70 hover:opacity-100 dark:border-zinc-800"
                  }`}
                >
                  <img
                    src={img.image}
                    alt={img.alt_text || product.name}
                    className="h-full w-full rounded-xl object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info & Actions */}
        <div className="flex flex-col lg:col-span-6">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-lg bg-orange-50 px-2.5 py-1 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300">
              {product.category_name}
            </span>
            {product.brand_name && (
              <span className="rounded-lg bg-zinc-100 px-2.5 py-1 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                {product.brand_name}
              </span>
            )}
            <span className="text-zinc-400">SKU: {product.sku}</span>
          </div>

          <h1 className="mt-3 text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">
            {product.name}
          </h1>

          <div className="mt-5 flex items-baseline gap-3">
            <span className="text-3xl font-extrabold text-zinc-900 dark:text-white">
              {formatPrice(product.effective_price)}
            </span>
            {product.discount_price && (
              <span className="text-lg text-zinc-400 line-through">
                {formatPrice(product.price)}
              </span>
            )}
          </div>

          <div className="mt-4 flex items-center gap-2 text-sm">
            {product.in_stock ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                Omborda mavjud ({product.stock_quantity} dona)
              </span>
            ) : (
              <span className="font-medium text-rose-500">
                Hozircha omborda mavjud emas
              </span>
            )}
          </div>

          {product.short_description && (
            <p className="mt-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {product.short_description}
            </p>
          )}

          {/* Quantity + Buttons */}
          <div className="mt-6 space-y-4 rounded-3xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-zinc-600 dark:text-zinc-300">
                Miqdor:
              </span>
              <div className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-950">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="rounded-lg p-1.5 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-8 text-center text-sm font-bold">{qty}</span>
                <button
                  type="button"
                  onClick={() =>
                    setQty((q) => Math.min(product.stock_quantity || 1, q + 1))
                  }
                  className="rounded-lg p-1.5 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={!product.in_stock}
                onClick={() => addToCart(product, qty)}
                className="flex items-center justify-center gap-2 rounded-2xl bg-zinc-900 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
              >
                <ShoppingCart className="h-4 w-4" />
                Savatga qo‘shish
              </button>
              <button
                type="button"
                disabled={!product.in_stock}
                onClick={handleBuyNow}
                className="flex items-center justify-center gap-2 rounded-2xl border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 px-5 py-3.5 text-sm font-semibold  shadow-glow transition  disabled:opacity-40"
              >
                <Zap className="h-4 w-4" />
                Hozir sotib olish
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 text-xs text-zinc-600 dark:text-zinc-400">
            <div className="flex items-center gap-2.5 rounded-2xl border border-zinc-200/70 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
              <Truck className="h-5 w-5 text-orange-500" />
              <span>Tezkor kuryerlik yetkazib berish</span>
            </div>
            <div className="flex items-center gap-2.5 rounded-2xl border border-zinc-200/70 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
              <ShieldCheck className="h-5 w-5 text-emerald-500" />
              <span>Naqd yoki karta orqali to‘lov</span>
            </div>
          </div>
        </div>
      </div>

      {/* Description & Specifications */}
      {(product.description || specEntries.length > 0) && (
        <div className="mt-14 grid gap-8 lg:grid-cols-12">
          {product.description && (
            <div className="rounded-3xl border border-zinc-200/80 bg-white p-6 lg:col-span-7 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
                Batafsil tavsif
              </h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                {product.description}
              </p>
            </div>
          )}

          {specEntries.length > 0 && (
            <div className="rounded-3xl border border-zinc-200/80 bg-white p-6 lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
                Texnik xususiyatlari
              </h2>
              <dl className="mt-4 divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
                {specEntries.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-2.5">
                    <dt className="text-zinc-500 dark:text-zinc-400">{k}</dt>
                    <dd className="text-right font-medium text-zinc-900 dark:text-zinc-100">
                      {String(v)}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      )}

      {/* Related Products */}
      {product.related_products && product.related_products.length > 0 && (
        <div className="mt-10 sm:mt-14">
          <h2 className="mb-4 text-xl font-bold text-zinc-900 sm:mb-6 sm:text-2xl dark:text-white">
            O‘xshash mahsulotlar
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {product.related_products.map((rel) => (
              <ProductCard key={rel.id} product={rel} />
            ))}
          </div>
        </div>
      )}

      {/* Mobile Sticky Action Bar (sits cleanly above MobileBottomNav) */}
      <div className="fixed inset-x-0 bottom-16 z-30 border-t border-zinc-200/80 bg-white/95 px-3 py-2.5 backdrop-blur-lg md:hidden dark:border-zinc-800 dark:bg-zinc-950/95">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="truncate text-[11px] text-zinc-400">
              {qty} dona narxi:
            </p>
            <p className="truncate text-sm font-extrabold text-zinc-900 dark:text-white">
              {formatPrice(Number(product.effective_price) * qty)}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={!product.in_stock}
              onClick={() => addToCart(product, qty)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 text-xs font-semibold text-white active:scale-95 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              Savatga
            </button>
            <button
              type="button"
              disabled={!product.in_stock}
              onClick={handleBuyNow}
              className="inline-flex h-10 items-center gap-1 rounded-xl bg-orange-500 px-3.5 text-xs font-semibold text-white active:scale-95 disabled:opacity-40"
            >
              <Zap className="h-3.5 w-3.5" />
              Olish
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
