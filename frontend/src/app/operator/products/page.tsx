"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Package, Search } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import type { PaginatedResponse, Product } from "@/types";

export default function OperatorProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page_size: "100" });
    if (search.trim()) params.set("search", search.trim());
    try {
      const res = await apiRequest<PaginatedResponse<Product>>(
        `/catalog/admin/products/?${params.toString()}`
      );
      setProducts(res.results);
    } catch {
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
            Mahsulotlar va ombor qoldig‘i
          </h1>
          <p className="text-sm text-zinc-500">
            Mijozlarga maslahat berish uchun narx va mavjudlikni tekshirish
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Nomi, SKU, kategoriya..."
            className="w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-sm dark:border-zinc-800 dark:bg-zinc-900"
          />
        </div>
      </div>

      <div className="rounded-3xl border border-zinc-200/80 bg-white p-3 sm:p-4 dark:border-zinc-800 dark:bg-zinc-900">
        {loading ? (
          <p className="py-10 text-center text-sm text-zinc-500">Yuklanmoqda...</p>
        ) : products.length === 0 ? (
          <p className="py-10 text-center text-sm text-zinc-500">
            Mahsulotlar topilmadi.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((p) => (
              <div
                key={p.id}
                className="flex items-center gap-3 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60"
              >
                {p.primary_image ? (
                  <img
                    src={p.primary_image}
                    alt={p.name}
                    className="h-14 w-14 shrink-0 rounded-xl object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-zinc-200/70 dark:bg-zinc-800">
                    <Package className="h-6 w-6 text-zinc-400" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                    {p.name}
                  </p>
                  <p className="text-xs text-zinc-400">
                    {p.category_name} • SKU: {p.sku}
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-indigo-600 dark:text-indigo-400">
                      {formatPrice(p.effective_price)}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        p.stock_quantity > 5
                          ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40"
                          : p.stock_quantity > 0
                          ? "bg-amber-50 text-amber-600 dark:bg-amber-950/40"
                          : "bg-rose-50 text-rose-500 dark:bg-rose-950/40"
                      }`}
                    >
                      {p.stock_quantity} dona
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
