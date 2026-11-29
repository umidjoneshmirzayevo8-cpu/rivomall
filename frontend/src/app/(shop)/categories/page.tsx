"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, FolderTree, Layers } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import type { Category } from "@/types";

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<Category[]>("/catalog/categories/?top_level=true", { auth: false })
      .then(setCategories)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">
          Barcha kategoriyalar
        </h1>
        <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
          Kerakli bo‘limni tanlab mahsulotlarni ko‘ring
        </p>
      </div>

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-3xl" />
          ))}
        </div>
      ) : categories.length === 0 ? (
        <EmptyState
          icon={FolderTree}
          title="Kategoriyalar hali qo‘shilmagan"
          description="Tez orada do‘konimiz bo‘limlari bu yerda paydo bo‘ladi."
          actionLabel="Mahsulotlarga o‘tish"
          actionHref="/products"
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="flex flex-col justify-between rounded-3xl border border-zinc-200/80 bg-white p-6 transition hover:border-orange-300 hover:shadow-soft dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-orange-600 dark:bg-orange-950/60 dark:text-orange-400">
                    <Layers className="h-6 w-6" />
                  </div>
                  <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                    {cat.products_count} mahsulot
                  </span>
                </div>

                <h2 className="mt-4 text-xl font-bold text-zinc-900 dark:text-white">
                  {cat.name}
                </h2>
                {cat.description && (
                  <p className="mt-1.5 line-clamp-2 text-sm text-zinc-500 dark:text-zinc-400">
                    {cat.description}
                  </p>
                )}

                {cat.children && cat.children.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {cat.children.map((sub) => (
                      <Link
                        key={sub.id}
                        href={`/products?category=${sub.slug}`}
                        className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-700 transition hover:border-orange-500 hover:text-orange-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                      >
                        {sub.name}
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <Link
                href={`/products?category=${cat.slug}`}
                className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-orange-600 hover:gap-2 dark:text-orange-400"
              >
                Bo‘limni ochish <ChevronRight className="h-4 w-4" />
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
