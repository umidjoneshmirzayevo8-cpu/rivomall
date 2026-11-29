"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PackageSearch, Search, SlidersHorizontal, X } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { ProductCard } from "@/components/shop/ProductCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { ProductCardSkeleton } from "@/components/ui/Skeleton";
import type { Brand, Category, PaginatedResponse, Product } from "@/types";

function ProductsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [products, setProducts] = useState<Product[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);

  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [category, setCategory] = useState(searchParams.get("category") || "");
  const [brand, setBrand] = useState(searchParams.get("brand") || "");
  const [minPrice, setMinPrice] = useState(searchParams.get("min_price") || "");
  const [maxPrice, setMaxPrice] = useState(searchParams.get("max_price") || "");
  const [inStock, setInStock] = useState(searchParams.get("in_stock") === "true");
  const [hasDiscount, setHasDiscount] = useState(
    searchParams.get("has_discount") === "true"
  );
  const [ordering, setOrdering] = useState(
    searchParams.get("ordering") || "-created_at"
  );
  const [page, setPage] = useState(Number(searchParams.get("page") || 1));

  useEffect(() => {
    setSearch(searchParams.get("search") || "");
    setCategory(searchParams.get("category") || "");
    setBrand(searchParams.get("brand") || "");
    setHasDiscount(searchParams.get("has_discount") === "true");
    setPage(Number(searchParams.get("page") || 1));
  }, [searchParams]);

  useEffect(() => {
    Promise.all([
      apiRequest<Category[]>("/catalog/categories/", { auth: false }),
      apiRequest<Brand[]>("/catalog/brands/", { auth: false }),
    ])
      .then(([cats, brs]) => {
        setCategories(cats);
        setBrands(brs);
      })
      .catch(() => {});
  }, []);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("ordering", ordering);
    if (search.trim()) params.set("search", search.trim());
    if (category) params.set("category", category);
    if (brand) params.set("brand", brand);
    if (minPrice) params.set("min_price", minPrice);
    if (maxPrice) params.set("max_price", maxPrice);
    if (inStock) params.set("in_stock", "true");
    if (hasDiscount) params.set("has_discount", "true");
    if (searchParams.get("is_featured") === "true") params.set("is_featured", "true");
    if (searchParams.get("is_new_arrival") === "true")
      params.set("is_new_arrival", "true");

    try {
      const res = await apiRequest<PaginatedResponse<Product>>(
        `/catalog/products/?${params.toString()}`,
        { auth: false }
      );
      setProducts(res.results);
      setTotalCount(res.count);
    } catch {
      setProducts([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [
    page,
    ordering,
    search,
    category,
    brand,
    minPrice,
    maxPrice,
    inStock,
    hasDiscount,
    searchParams,
  ]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const resetFilters = () => {
    setSearch("");
    setCategory("");
    setBrand("");
    setMinPrice("");
    setMaxPrice("");
    setInStock(false);
    setHasDiscount(false);
    setOrdering("-created_at");
    setPage(1);
    setFilterDrawerOpen(false);
    router.push("/products");
  };

  const activeFiltersCount =
    (category ? 1 : 0) +
    (brand ? 1 : 0) +
    (minPrice ? 1 : 0) +
    (maxPrice ? 1 : 0) +
    (inStock ? 1 : 0) +
    (hasDiscount ? 1 : 0);

  const totalPages = Math.max(1, Math.ceil(totalCount / 20));

  const filterFormContent = (
    <div className="space-y-5">
      <div className="space-y-2">
        <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Kategoriya
        </label>
        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm outline-none dark:border-zinc-800 dark:bg-zinc-950"
        >
          <option value="">Barcha kategoriyalar</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.slug}>
              {cat.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Brend
        </label>
        <select
          value={brand}
          onChange={(e) => {
            setBrand(e.target.value);
            setPage(1);
          }}
          className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm outline-none dark:border-zinc-800 dark:bg-zinc-950"
        >
          <option value="">Barcha brendlar</option>
          {brands.map((br) => (
            <option key={br.id} value={br.slug}>
              {br.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Narx oralig‘i (so‘m)
        </label>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            placeholder="Dan"
            value={minPrice}
            onChange={(e) => {
              setMinPrice(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm outline-none dark:border-zinc-800 dark:bg-zinc-950"
          />
          <input
            type="number"
            placeholder="Gacha"
            value={maxPrice}
            onChange={(e) => {
              setMaxPrice(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm outline-none dark:border-zinc-800 dark:bg-zinc-950"
          />
        </div>
      </div>

      <div className="space-y-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-zinc-700 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={inStock}
            onChange={(e) => {
              setInStock(e.target.checked);
              setPage(1);
            }}
            className="h-4 w-4 rounded border-zinc-300 text-orange-600 focus:ring-orange-500"
          />
          Faqat omborda borlar
        </label>
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-zinc-700 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={hasDiscount}
            onChange={(e) => {
              setHasDiscount(e.target.checked);
              setPage(1);
            }}
            className="h-4 w-4 rounded border-zinc-300 text-orange-600 focus:ring-orange-500"
          />
          Faqat chegirmalilar
        </label>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-10 lg:px-8">
      <div className="mb-5 flex flex-col gap-3 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl dark:text-white">
            Mahsulotlar katalogi
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500 sm:mt-1 sm:text-sm dark:text-zinc-400">
            Jami {totalCount} ta mahsulot topildi
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Qidirish..."
              className="w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-900"
            />
          </div>
          <select
            value={ordering}
            onChange={(e) => {
              setOrdering(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-orange-500 sm:text-sm dark:border-zinc-800 dark:bg-zinc-900"
          >
            <option value="-created_at">Eng yangi</option>
            <option value="effective_price_annotated">Arzondan qimmatga</option>
            <option value="-effective_price_annotated">Qimmatdan arzonga</option>
            <option value="-sales_count">Eng ko‘p sotilgan</option>
          </select>
          <button
            type="button"
            onClick={() => setFilterDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 active:scale-95 lg:hidden dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <SlidersHorizontal className="h-4 w-4 text-orange-500" />
            Filtrlar
            {activeFiltersCount > 0 && (
              <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-orange-600 px-1 text-[10px] font-bold text-white">
                {activeFiltersCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Horizontal quick category & discount pills */}
      <div className="no-scrollbar -mx-3 mb-5 flex items-center gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0">
        <button
          type="button"
          onClick={() => {
            setCategory("");
            setHasDiscount(false);
            setPage(1);
          }}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition active:scale-95 ${
            !category && !hasDiscount
              ? "bg-orange-500 text-white shadow-sm"
              : "border border-zinc-200 bg-white text-zinc-600 hover:border-orange-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
          }`}
        >
          Barchasi
        </button>
        <button
          type="button"
          onClick={() => {
            setHasDiscount((d) => !d);
            setPage(1);
          }}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition active:scale-95 ${
            hasDiscount
              ? "bg-rose-500 text-white shadow-sm"
              : "border border-zinc-200 bg-white text-zinc-600 hover:border-rose-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
          }`}
        >
          🔥 Chegirmalar
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              setCategory(category === cat.slug ? "" : cat.slug);
              setPage(1);
            }}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition active:scale-95 ${
              category === cat.slug
                ? "bg-orange-500 text-white shadow-sm"
                : "border border-zinc-200 bg-white text-zinc-600 hover:border-orange-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            }`}
          >
            {cat.name}
          </button>
        ))}
        {activeFiltersCount > 0 && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-zinc-200/80 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
          >
            <X className="h-3 w-3" /> Tozalash
          </button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Desktop Sidebar Filters */}
        <aside className="hidden h-fit space-y-6 rounded-2xl border border-zinc-200/80 bg-white p-5 lg:col-span-3 lg:block dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-white">
              <SlidersHorizontal className="h-4 w-4 text-orange-500" />
              Filtrlar
            </h2>
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-medium text-orange-600 hover:underline dark:text-orange-400"
            >
              Tozalash
            </button>
          </div>
          {filterFormContent}
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-9">
          {loading ? (
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <ProductCardSkeleton key={i} />
              ))}
            </div>
          ) : products.length === 0 ? (
            <EmptyState
              icon={PackageSearch}
              title="Mahsulot topilmadi"
              description="Tanlangan filtrlar bo‘yicha mos mahsulot mavjud emas. Filtrlarni tozalab ko‘ring."
              actionLabel="Filtrlarni tozalash"
              onAction={resetFilters}
            />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
                {products.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-medium disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    Oldingi
                  </button>
                  <span className="px-3 text-sm font-medium text-zinc-500">
                    {page} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-medium disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    Keyingi
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile Filter Bottom Sheet Modal */}
      <Modal
        open={filterDrawerOpen}
        onClose={() => setFilterDrawerOpen(false)}
        title="Mahsulotlarni filtrlash"
      >
        <div className="space-y-5">
          {filterFormContent}
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={resetFilters}
              className="flex-1 rounded-xl border border-zinc-200 py-3 text-sm font-semibold dark:border-zinc-700"
            >
              Tozalash
            </button>
            <button
              type="button"
              onClick={() => setFilterDrawerOpen(false)}
              className="flex-1 rounded-xl bg-orange-500 py-3 text-sm font-semibold text-white"
            >
              Natijalarni ko‘rish ({totalCount})
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-3 py-8 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <ProductCardSkeleton key={i} />
            ))}
          </div>
        </div>
      }
    >
      <ProductsContent />
    </Suspense>
  );
}
