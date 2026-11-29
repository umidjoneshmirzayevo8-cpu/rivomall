"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Minus, Package, Plus, ShoppingCart } from "lucide-react";
import { formatPrice } from "@/lib/format";
import { useCart } from "@/store/CartContext";
import type { Product } from "@/types";

export function ProductCard({ product }: { product: Product }) {
  const { items, addToCart, updateQuantity } = useCart();
  const cartEntry = items.find((i) => i.product.id === product.id);
  const inCartQty = cartEntry?.quantity || 0;

  return (
    <motion.div
      whileHover={{ y: -3 }}
      transition={{ duration: 0.18 }}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-zinc-200/80 bg-white transition-shadow hover:shadow-soft dark:border-zinc-800/90 dark:bg-zinc-900"
    >
      <Link
        href={`/products/${product.slug}`}
        className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-100 dark:bg-zinc-800/60"
      >
        {product.primary_image ? (
          <img
            src={product.primary_image}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-zinc-400">
            <Package className="h-10 w-10 stroke-[1.5] sm:h-12 sm:w-12" />
          </div>
        )}

        <div className="absolute left-2 top-2 flex flex-wrap gap-1 sm:left-3 sm:top-3 sm:gap-1.5">
          {product.discount_percent > 0 && (
            <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm sm:px-2.5 sm:text-xs">
              -{product.discount_percent}%
            </span>
          )}
          {product.is_new_arrival && (
            <span className="rounded-full bg-zinc-900/85 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm sm:px-2.5 sm:text-xs dark:bg-white/90 dark:text-zinc-900">
              Yangi
            </span>
          )}
        </div>

        {!product.in_stock && (
          <div className="absolute inset-0 flex items-center justify-center bg-zinc-950/55 backdrop-blur-[2px]">
            <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-zinc-900 sm:px-3 sm:text-xs">
              Tugagan
            </span>
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <div className="flex items-center justify-between gap-1.5 text-[11px] text-zinc-500 sm:text-xs dark:text-zinc-400">
          <span className="truncate font-medium">{product.category_name}</span>
          {product.brand_name && (
            <span className="hidden shrink-0 rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] sm:inline-block dark:bg-zinc-800">
              {product.brand_name}
            </span>
          )}
        </div>

        <Link
          href={`/products/${product.slug}`}
          className="mt-1 line-clamp-2 min-h-[2.25rem] text-xs font-semibold leading-snug text-zinc-900 transition-colors hover:text-orange-600 sm:mt-1.5 sm:min-h-[2.5rem] sm:text-sm dark:text-zinc-100 dark:hover:text-orange-400"
        >
          {product.name}
        </Link>

        {product.short_description && (
          <p className="mt-1 hidden line-clamp-1 text-xs text-zinc-500 sm:block dark:text-zinc-400">
            {product.short_description}
          </p>
        )}

        <div className="mt-auto flex flex-col gap-2 pt-2.5 sm:flex-row sm:items-end sm:justify-between sm:pt-4">
          <div className="min-w-0">
            {product.discount_price && (
              <p className="truncate text-[11px] text-zinc-400 line-through sm:text-xs">
                {formatPrice(product.price)}
              </p>
            )}
            <p className="truncate text-sm font-extrabold tracking-tight text-zinc-900 sm:text-base dark:text-white">
              {formatPrice(product.effective_price)}
            </p>
          </div>

          {inCartQty > 0 ? (
            <div className="flex h-9 w-full items-center justify-between rounded-xl border border-orange-500/45 bg-orange-500/15 px-1.5 text-orange-600 sm:w-auto sm:gap-1.5 dark:border-orange-400/40 dark:text-orange-300">
              <button
                type="button"
                aria-label="Kamaytirish"
                onClick={() => updateQuantity(product.id, inCartQty - 1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg transition hover:bg-orange-500/20 active:scale-90"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[18px] text-center text-xs font-bold">
                {inCartQty}
              </span>
              <button
                type="button"
                aria-label="Ko‘paytirish"
                disabled={inCartQty >= product.stock_quantity}
                onClick={() => addToCart(product, 1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg transition hover:bg-orange-500/20 active:scale-90 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <motion.button
              whileTap={{ scale: 0.95 }}
              type="button"
              disabled={!product.in_stock}
              onClick={() => addToCart(product, 1)}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-300/70 bg-zinc-900/5 px-3 text-xs font-semibold text-zinc-900 backdrop-blur-md transition hover:border-orange-500/60 hover:bg-orange-500/20 hover:text-orange-600 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:border-orange-400/60 dark:hover:bg-orange-500/20 dark:hover:text-orange-300"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              <span>Savatga</span>
            </motion.button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
