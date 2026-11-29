"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Minus, Package, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { formatPrice } from "@/lib/format";
import { useCart } from "@/store/CartContext";
import { EmptyState } from "@/components/ui/EmptyState";

export default function CartPage() {
  const {
    items,
    totalItems,
    subtotal,
    estimatedDeliveryFee,
    freeDeliveryThreshold,
    estimatedTotal,
    updateQuantity,
    clearCart,
  } = useCart();

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <EmptyState
          icon={ShoppingCart}
          title="Savatingiz hozircha bo‘sh"
          description="Katalogdan o‘zingizga yoqqan mahsulotlarni tanlab savatga qo‘shing."
          actionLabel="Xaridni boshlash"
          actionHref="/products"
        />
      </div>
    );
  }

  const remainingForFree = Math.max(0, freeDeliveryThreshold - subtotal);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 pb-24 sm:px-6 sm:pb-10 lg:px-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Savat ({totalItems})
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Buyurtma berishdan oldin mahsulotlarni tekshiring
          </p>
        </div>
        <button
          type="button"
          onClick={clearCart}
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400 dark:hover:bg-rose-950/40"
        >
          <Trash2 className="h-4 w-4" />
          Tozalash
        </button>
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          {items.map((item) => (
            <div
              key={item.product.id}
              className="flex flex-col gap-4 rounded-3xl border border-zinc-200/80 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-center gap-4">
                <Link
                  href={`/products/${item.product.slug}`}
                  className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-zinc-100 dark:bg-zinc-800"
                >
                  {item.product.primary_image ? (
                    <img
                      src={item.product.primary_image}
                      alt={item.product.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-zinc-400">
                      <Package className="h-7 w-7" />
                    </div>
                  )}
                </Link>
                <div>
                  <Link
                    href={`/products/${item.product.slug}`}
                    className="font-semibold text-zinc-900 hover:text-orange-600 dark:text-white"
                  >
                    {item.product.name}
                  </Link>
                  <p className="mt-1 text-sm text-zinc-500">
                    {formatPrice(item.product.effective_price)} / dona
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 sm:justify-end">
                <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-950">
                  <button
                    type="button"
                    onClick={() =>
                      updateQuantity(item.product.id, item.quantity - 1)
                    }
                    className="rounded-lg p-1 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-7 text-center text-sm font-bold">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateQuantity(item.product.id, item.quantity + 1)
                    }
                    className="rounded-lg p-1 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <div className="min-w-[120px] text-right">
                  <p className="font-bold text-zinc-900 dark:text-white">
                    {formatPrice(item.line_total)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => updateQuantity(item.product.id, 0)}
                  className="rounded-xl p-2 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <aside className="h-fit rounded-3xl border border-zinc-200/80 bg-white p-6 lg:col-span-4 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
            Buyurtma xulosasi
          </h2>

          {freeDeliveryThreshold > 0 && (
            <div className="mt-4 rounded-2xl bg-zinc-50 p-3.5 text-xs dark:bg-zinc-950">
              {remainingForFree > 0 ? (
                <p className="text-zinc-600 dark:text-zinc-400">
                  Tekin yetkazib berish uchun yana{" "}
                  <strong className="text-orange-600 dark:text-orange-400">
                    {formatPrice(remainingForFree)}
                  </strong>{" "}
                  lik mahsulot qo‘shing.
                </p>
              ) : (
                <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                  🎉 Sizga yetkazib berish BEPUL!
                </p>
              )}
            </div>
          )}

          <div className="mt-5 space-y-3 border-b border-zinc-100 pb-4 text-sm dark:border-zinc-800">
            <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
              <span>Mahsulotlar ({totalItems}):</span>
              <span>{formatPrice(subtotal)}</span>
            </div>
            <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
              <span>Yetkazib berish:</span>
              <span>
                {estimatedDeliveryFee === 0
                  ? "Bepul"
                  : formatPrice(estimatedDeliveryFee)}
              </span>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between">
            <span className="text-base font-semibold">Jami:</span>
            <span className="text-xl font-extrabold text-zinc-900 dark:text-white">
              {formatPrice(estimatedTotal)}
            </span>
          </div>

          <Link
            href="/checkout"
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 px-5 py-3.5 text-sm font-semibold  shadow-glow transition "
          >
            Buyurtma berish
            <ArrowRight className="h-4 w-4" />
          </Link>
        </aside>
      </div>
    </div>
  );
}
