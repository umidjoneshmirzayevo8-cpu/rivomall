"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Edit3,
  Layers,
  Loader2,
  MapPin,
  Package,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  Upload,
  User as UserIcon,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import {
  formatDateTime,
  formatPrice,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
} from "@/lib/format";
import { useToast } from "@/store/ToastContext";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type {
  Brand,
  Category,
  PaginatedResponse,
  Product,
  ProductOrdersHistoryResponse,
} from "@/types";

export default function AdminProductsPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<"products" | "categories" | "brands">("products");

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);

  // Product modal state
  const [productModal, setProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [pName, setPName] = useState("");
  const [pCategory, setPCategory] = useState<string>("");
  const [pBrand, setPBrand] = useState<string>("");
  const [pPrice, setPPrice] = useState("");
  const [pDiscount, setPDiscount] = useState("");
  const [pShortDesc, setPShortDesc] = useState("");
  const [pDesc, setPDesc] = useState("");
  const [pFeatured, setPFeatured] = useState(false);
  const [pNewArrival, setPNewArrival] = useState(true);
  const [pBestSeller, setPBestSeller] = useState(false);
  const [pActive, setPActive] = useState(true);
  const [pFiles, setPFiles] = useState<FileList | null>(null);

  // Category modal state
  const [catModal, setCatModal] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catName, setCatName] = useState("");
  const [catPopular, setCatPopular] = useState(true);

  // Brand modal state
  const [brandModal, setBrandModal] = useState(false);
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null);
  const [brandName, setBrandName] = useState("");

  // Product orders history modal state
  const [ordersModalProduct, setOrdersModalProduct] = useState<Product | null>(null);
  const [ordersHistory, setOrdersHistory] = useState<ProductOrdersHistoryResponse | null>(null);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersSearch, setOrdersSearch] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, catRes, brandRes] = await Promise.all([
        apiRequest<PaginatedResponse<Product>>("/catalog/admin/products/?page_size=100"),
        apiRequest<PaginatedResponse<Category> | Category[]>(
          "/catalog/admin/categories/?page_size=100"
        ),
        apiRequest<PaginatedResponse<Brand> | Brand[]>(
          "/catalog/admin/brands/?page_size=100"
        ),
      ]);
      setProducts(prodRes.results);
      setCategories(Array.isArray(catRes) ? catRes : catRes.results);
      setBrands(Array.isArray(brandRes) ? brandRes : brandRes.results);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Ma’lumot yuklashda xatolik",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCreateProduct = () => {
    setEditingProduct(null);
    setPName("");
    setPCategory(categories[0]?.id ? String(categories[0].id) : "");
    setPBrand("");
    setPPrice("");
    setPDiscount("");
    setPShortDesc("");
    setPDesc("");
    setPFeatured(false);
    setPNewArrival(true);
    setPBestSeller(false);
    setPActive(true);
    setPFiles(null);
    setProductModal(true);
  };

  const openEditProduct = async (p: Product) => {
    try {
      const detail = await apiRequest<Product>(`/catalog/admin/products/${p.id}/`);
      setEditingProduct(detail);
      setPName(detail.name);
      setPCategory(String(detail.category));
      setPBrand(detail.brand ? String(detail.brand) : "");
      setPPrice(detail.price);
      setPDiscount(detail.discount_price || "");
      setPShortDesc(detail.short_description || "");
      setPDesc(detail.description || "");
      setPFeatured(detail.is_featured);
      setPNewArrival(detail.is_new_arrival);
      setPBestSeller(detail.is_best_seller);
      setPActive(detail.is_active);
      setPFiles(null);
      setProductModal(true);
    } catch {
      showToast("Mahsulot ma’lumotlari yuklanmadi", "error");
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();

    const fd = new FormData();
    fd.append("name", pName);
    fd.append("category", pCategory);
    if (pBrand) fd.append("brand", pBrand);
    fd.append("price", pPrice);
    if (pDiscount.trim()) fd.append("discount_price", pDiscount.trim());
    if (!editingProduct) {
      // Auto-assign stock quantity on creation so new products are immediately purchasable
      fd.append("stock_quantity", "9999");
    }
    fd.append("short_description", pShortDesc);
    fd.append("description", pDesc);
    fd.append("is_featured", String(pFeatured));
    fd.append("is_new_arrival", String(pNewArrival));
    fd.append("is_best_seller", String(pBestSeller));
    fd.append("is_active", String(pActive));

    if (pFiles && pFiles.length > 0) {
      Array.from(pFiles).forEach((f) => fd.append("uploaded_images", f));
    }

    try {
      if (editingProduct) {
        await apiRequest(`/catalog/admin/products/${editingProduct.id}/`, {
          method: "PATCH",
          body: fd,
        });
        showToast("Mahsulot yangilandi", "success");
      } else {
        await apiRequest("/catalog/admin/products/", {
          method: "POST",
          body: fd,
        });
        showToast("Yangi mahsulot qo‘shildi", "success");
      }
      setProductModal(false);
      loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Saqlashda xatolik",
        "error"
      );
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!confirm("Ushbu mahsulotni o‘chirishni tasdiqlaysizmi?")) return;
    try {
      await apiRequest(`/catalog/admin/products/${id}/`, { method: "DELETE" });
      showToast("Mahsulot o‘chirildi", "info");
      loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "O‘chirishda xatolik (buyurtmada ishlatilgan bo‘lishi mumkin)",
        "error"
      );
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingCat) {
        await apiRequest(`/catalog/admin/categories/${editingCat.id}/`, {
          method: "PATCH",
          body: { name: catName, is_popular: catPopular },
        });
        showToast("Kategoriya yangilandi", "success");
      } else {
        await apiRequest("/catalog/admin/categories/", {
          method: "POST",
          body: { name: catName, is_popular: catPopular, is_active: true },
        });
        showToast("Kategoriya yaratildi", "success");
      }
      setCatModal(false);
      loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Saqlashda xatolik",
        "error"
      );
    }
  };

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingBrand) {
        await apiRequest(`/catalog/admin/brands/${editingBrand.id}/`, {
          method: "PATCH",
          body: { name: brandName },
        });
        showToast("Brend yangilandi", "success");
      } else {
        await apiRequest("/catalog/admin/brands/", {
          method: "POST",
          body: { name: brandName, is_active: true },
        });
        showToast("Brend yaratildi", "success");
      }
      setBrandModal(false);
      loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Saqlashda xatolik",
        "error"
      );
    }
  };

  const openProductOrders = async (p: Product) => {
    setOrdersModalProduct(p);
    setOrdersHistory(null);
    setOrdersSearch("");
    setOrdersLoading(true);
    try {
      const data = await apiRequest<ProductOrdersHistoryResponse>(
        `/catalog/admin/products/${p.id}/orders/`
      );
      setOrdersHistory(data);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Buyurtmalar tarixi yuklanmadi",
        "error"
      );
    } finally {
      setOrdersLoading(false);
    }
  };

  const filteredProductOrders = (ordersHistory?.orders || []).filter((ord) => {
    const q = ordersSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      ord.order_number.toLowerCase().includes(q) ||
      ord.customer_name.toLowerCase().includes(q) ||
      ord.customer_phone.toLowerCase().includes(q) ||
      ord.delivery_address.toLowerCase().includes(q) ||
      (ord.account_telegram_username || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
            Katalog va ombor boshqaruvi
          </h1>
          <p className="text-sm text-zinc-500">
            Mahsulotlar, kategoriyalar, brendlar, narxlar va ko‘p rasm yuklash
          </p>
        </div>

        <div className="flex gap-2">
          {tab === "products" && (
            <button
              type="button"
              onClick={openCreateProduct}
              className="inline-flex items-center gap-2 rounded-xl border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 px-4 py-2.5 text-sm font-semibold "
            >
              <Plus className="h-4 w-4" />
              Mahsulot qo‘shish
            </button>
          )}
          {tab === "categories" && (
            <button
              type="button"
              onClick={() => {
                setEditingCat(null);
                setCatName("");
                setCatPopular(true);
                setCatModal(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 px-4 py-2.5 text-sm font-semibold "
            >
              <Plus className="h-4 w-4" />
              Kategoriya qo‘shish
            </button>
          )}
          {tab === "brands" && (
            <button
              type="button"
              onClick={() => {
                setEditingBrand(null);
                setBrandName("");
                setBrandModal(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 px-4 py-2.5 text-sm font-semibold "
            >
              <Plus className="h-4 w-4" />
              Brend qo‘shish
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto border-b border-zinc-200 pb-3 dark:border-zinc-800">
        {[
          { key: "products", label: `Mahsulotlar (${products.length})`, icon: Package },
          { key: "categories", label: `Kategoriyalar (${categories.length})`, icon: Layers },
          { key: "brands", label: `Brendlar (${brands.length})`, icon: Tag },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as typeof tab)}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === t.key
                ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                : "text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            }`}
          >
            <t.icon className="h-4 w-4" />
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-zinc-500">Yuklanmoqda...</p>
      ) : tab === "products" ? (
        <div className="rounded-3xl border border-zinc-200/80 bg-white p-3 sm:p-4 dark:border-zinc-800 dark:bg-zinc-900">
          {/* Mobile Product Cards */}
          <div className="space-y-3 md:hidden">
            {products.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/60"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {p.primary_image ? (
                    <img
                      src={p.primary_image}
                      alt={p.name}
                      className="h-12 w-12 shrink-0 rounded-xl object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800">
                      <Package className="h-5 w-5 text-zinc-400" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{p.name}</p>
                    <p className="text-xs text-zinc-500">
                      {p.category_name} • {p.is_active ? "Faol" : "Nofaol"}
                    </p>
                    <p className="mt-0.5 text-xs font-extrabold text-zinc-900 dark:text-white">
                      {formatPrice(p.effective_price)}
                    </p>
                    <button
                      type="button"
                      onClick={() => openProductOrders(p)}
                      className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-orange-500/35 bg-orange-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-orange-600 transition hover:bg-orange-500/20 dark:border-orange-400/35 dark:text-orange-300"
                    >
                      <ShoppingBag className="h-3 w-3" />
                      {p.orders_count ?? 0} marta buyurtma
                    </button>
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    onClick={() => openEditProduct(p)}
                    className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-200/60 hover:text-orange-600 dark:hover:bg-zinc-800"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(p.id)}
                    className="rounded-lg p-2 text-zinc-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-100 text-xs uppercase text-zinc-400 dark:border-zinc-800">
              <tr>
                <th className="py-3 pr-4">Mahsulot</th>
                <th className="py-3 pr-4">Kategoriya</th>
                <th className="py-3 pr-4">Narx</th>
                <th className="py-3 pr-4">Ombor</th>
                <th className="py-3 pr-4">Buyurtmalar</th>
                <th className="py-3 pr-4">Holat</th>
                <th className="py-3 text-right">Amallar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {products.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-3">
                      {p.primary_image ? (
                        <img
                          src={p.primary_image}
                          alt={p.name}
                          className="h-11 w-11 rounded-xl object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800">
                          <Package className="h-5 w-5 text-zinc-400" />
                        </div>
                      )}
                      <div>
                        <p className="font-semibold">{p.name}</p>
                        <p className="text-xs text-zinc-400">SKU: {p.sku}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-4 text-zinc-500">{p.category_name}</td>
                  <td className="py-3 pr-4">
                    <p className="font-bold">{formatPrice(p.effective_price)}</p>
                    {p.discount_price && (
                      <p className="text-xs text-zinc-400 line-through">
                        {formatPrice(p.price)}
                      </p>
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        p.stock_quantity <= 5
                          ? "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                          : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      }`}
                    >
                      {p.stock_quantity} dona
                    </span>
                  </td>
                  <td className="py-3 pr-4">
                    <button
                      type="button"
                      onClick={() => openProductOrders(p)}
                      title="Buyurtma berganlar ro‘yxatini ko‘rish"
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                        (p.orders_count ?? 0) > 0
                          ? "border-orange-500/40 bg-orange-500/15 text-orange-600 hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/35 dark:text-orange-300"
                          : "border-zinc-200 bg-zinc-50 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
                      }`}
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      <span>{p.orders_count ?? 0} marta</span>
                      {(p.ordered_quantity ?? 0) > 0 && (
                        <span className="text-[10px] opacity-80">
                          ({p.ordered_quantity} dona)
                        </span>
                      )}
                    </button>
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={`text-xs font-semibold ${
                        p.is_active ? "text-emerald-600" : "text-zinc-400"
                      }`}
                    >
                      {p.is_active ? "Faol" : "Nofaol"}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditProduct(p)}
                        className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 hover:text-orange-600 dark:hover:bg-zinc-800"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(p.id)}
                        className="rounded-lg p-2 text-zinc-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      ) : tab === "categories" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div>
                <p className="font-bold">{c.name}</p>
                <p className="text-xs text-zinc-500">
                  {c.products_count} ta mahsulot {c.is_popular ? "• Ommabop" : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingCat(c);
                  setCatName(c.name);
                  setCatPopular(c.is_popular);
                  setCatModal(true);
                }}
                className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Edit3 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {brands.map((b) => (
            <div
              key={b.id}
              className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <span className="font-bold">{b.name}</span>
              <button
                type="button"
                onClick={() => {
                  setEditingBrand(b);
                  setBrandName(b.name);
                  setBrandModal(true);
                }}
                className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Edit3 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Product Modal */}
      <Modal
        open={productModal}
        onClose={() => setProductModal(false)}
        title={editingProduct ? "Mahsulotni tahrirlash" : "Yangi mahsulot"}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-500">
                Mahsulot nomi *
              </label>
              <input
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-500">
                Kategoriya *
              </label>
              <select
                required
                value={pCategory}
                onChange={(e) => setPCategory(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              >
                <option value="">Tanlang</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-500">
                Brend
              </label>
              <select
                value={pBrand}
                onChange={(e) => setPBrand(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              >
                <option value="">Brendsiz</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-500">
                Asosiy narx (so‘m) *
              </label>
              <input
                required
                type="number"
                step="0.01"
                value={pPrice}
                onChange={(e) => setPPrice(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-500">
                Chegirma narx (ixtiyoriy)
              </label>
              <input
                type="number"
                step="0.01"
                value={pDiscount}
                onChange={(e) => setPDiscount(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-500">
                Qisqa tavsif
              </label>
              <input
                value={pShortDesc}
                onChange={(e) => setPShortDesc(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-500">
              To‘liq tavsif
            </label>
            <textarea
              rows={3}
              value={pDesc}
              onChange={(e) => setPDesc(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-zinc-500">
              <Upload className="h-3.5 w-3.5" />
              Rasmlar yuklash (bir nechta tanlash mumkin)
            </label>
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={(e) => setPFiles(e.target.files)}
              className="w-full rounded-xl border border-dashed border-zinc-300 p-3 text-xs dark:border-zinc-700"
            />
          </div>

          <div className="flex flex-wrap gap-4 pt-1 text-xs font-medium">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={pActive}
                onChange={(e) => setPActive(e.target.checked)}
              />
              Faol (Sotuvda)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={pFeatured}
                onChange={(e) => setPFeatured(e.target.checked)}
              />
              Tavsiya etilgan
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={pNewArrival}
                onChange={(e) => setPNewArrival(e.target.checked)}
              />
              Yangi kelgan
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={pBestSeller}
                onChange={(e) => setPBestSeller(e.target.checked)}
              />
              Best seller
            </label>
          </div>

          <button
            type="submit"
            className="w-full rounded-xl border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 py-3 text-sm font-semibold "
          >
            Saqlash
          </button>
        </form>
      </Modal>

      {/* Category Modal */}
      <Modal
        open={catModal}
        onClose={() => setCatModal(false)}
        title={editingCat ? "Kategoriyani tahrirlash" : "Yangi kategoriya"}
      >
        <form onSubmit={handleSaveCategory} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-500">
              Kategoriya nomi *
            </label>
            <input
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={catPopular}
              onChange={(e) => setCatPopular(e.target.checked)}
            />
            Bosh sahifada ommabop sifatida ko‘rsatish
          </label>
          <button
            type="submit"
            className="w-full rounded-xl border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 py-2.5 text-sm font-semibold "
          >
            Saqlash
          </button>
        </form>
      </Modal>

      {/* Brand Modal */}
      <Modal
        open={brandModal}
        onClose={() => setBrandModal(false)}
        title={editingBrand ? "Brendni tahrirlash" : "Yangi brend"}
      >
        <form onSubmit={handleSaveBrand} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-500">
              Brend nomi *
            </label>
            <input
              required
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 py-2.5 text-sm font-semibold "
          >
            Saqlash
          </button>
        </form>
      </Modal>

      {/* Product Orders History Modal */}
      <Modal
        open={Boolean(ordersModalProduct)}
        onClose={() => setOrdersModalProduct(null)}
        title={
          ordersModalProduct
            ? `Buyurtmalar: ${ordersModalProduct.name}`
            : "Buyurtmalar"
        }
        maxWidth="max-w-3xl"
      >
        {ordersLoading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-sm text-zinc-500">
            <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
            <span>Buyurtmalar yuklanmoqda...</span>
          </div>
        ) : !ordersHistory ? (
          <p className="py-10 text-center text-sm text-zinc-500">
            Ma’lumotlar yuklanmadi.
          </p>
        ) : (
          <div className="space-y-4">
            {/* Summary bar */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-zinc-50 p-3 dark:bg-zinc-950">
                <p className="text-[11px] font-semibold uppercase text-zinc-400">
                  SKU
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold">
                  {ordersHistory.product.sku}
                </p>
              </div>
              <div className="rounded-2xl bg-zinc-50 p-3 dark:bg-zinc-950">
                <p className="text-[11px] font-semibold uppercase text-zinc-400">
                  Buyurtma berilgan
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-orange-600 dark:text-orange-400">
                  {ordersHistory.orders_count} marta
                </p>
              </div>
              <div className="col-span-2 rounded-2xl bg-zinc-50 p-3 sm:col-span-1 dark:bg-zinc-950">
                <p className="text-[11px] font-semibold uppercase text-zinc-400">
                  Jami miqdor
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                  {ordersHistory.total_quantity} dona
                </p>
              </div>
            </div>

            {ordersHistory.orders.length > 0 && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="search"
                  value={ordersSearch}
                  onChange={(e) => setOrdersSearch(e.target.value)}
                  placeholder="Mijoz ismi, telefon, #buyurtma, manzil..."
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pl-9 pr-3 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                />
              </div>
            )}

            {filteredProductOrders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-200 py-10 text-center dark:border-zinc-800">
                <ShoppingBag className="mx-auto h-8 w-8 text-zinc-300" />
                <p className="mt-2 text-sm text-zinc-500">
                  {ordersHistory.orders.length === 0
                    ? "Bu mahsulotga hali buyurtma berilmagan."
                    : "Qidiruv bo‘yicha mos buyurtma topilmadi."}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredProductOrders.map((ord) => (
                  <div
                    key={`${ord.order_id}-${ord.quantity}`}
                    className="rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-200/70 pb-3 dark:border-zinc-800">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-zinc-900 dark:text-white">
                            #{ord.order_number}
                          </span>
                          <StatusBadge status={ord.status} />
                        </div>
                        <p className="mt-0.5 text-xs text-zinc-400">
                          {formatDateTime(ord.created_at)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-extrabold text-orange-600 dark:text-orange-400">
                          {ord.quantity} dona × {formatPrice(ord.unit_price)}
                        </p>
                        <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                          Mahsulot jami: {formatPrice(ord.line_total)} • Chek:{" "}
                          {formatPrice(ord.final_amount)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <p className="font-bold uppercase text-zinc-400">
                          Mijoz ma’lumotlari
                        </p>
                        <p className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-white">
                          <UserIcon className="h-3.5 w-3.5 text-orange-500" />
                          {ord.customer_name}
                        </p>
                        <a
                          href={`tel:${ord.customer_phone}`}
                          className="inline-flex items-center gap-1.5 font-medium text-orange-600 hover:underline dark:text-orange-400"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          {ord.customer_phone}
                        </a>
                        {ord.customer_phone_secondary && (
                          <p className="text-zinc-500">
                            Qo‘shimcha tel: {ord.customer_phone_secondary}
                          </p>
                        )}
                        {(ord.account_telegram_username || ord.account_full_name) && (
                          <p className="text-zinc-500">
                            Akkaunt: {ord.account_full_name || "—"}{" "}
                            {ord.account_telegram_username && (
                              <span className="text-blue-500">
                                (@{ord.account_telegram_username})
                              </span>
                            )}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <p className="font-bold uppercase text-zinc-400">
                          Yetkazish va to‘lov
                        </p>
                        <p className="flex items-start gap-1.5 text-zinc-700 dark:text-zinc-300">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-500" />
                          <span>
                            {ord.delivery_address}
                            {ord.delivery_landmark
                              ? ` (${ord.delivery_landmark})`
                              : ""}
                          </span>
                        </p>
                        {ord.delivery_latitude && ord.delivery_longitude && (
                          <a
                            href={`https://maps.google.com/?q=${ord.delivery_latitude},${ord.delivery_longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                          >
                            Google Maps da ko‘rish
                          </a>
                        )}
                        <p className="text-zinc-500">
                          To‘lov: {PAYMENT_METHOD_LABEL[ord.payment_method]} •{" "}
                          {PAYMENT_STATUS_LABEL[ord.payment_status]}
                        </p>
                        <p className="flex items-center gap-1.5 text-zinc-500">
                          <Truck className="h-3.5 w-3.5" />
                          Kuryer:{" "}
                          {ord.courier_name
                            ? `${ord.courier_name}${
                                ord.courier_phone ? ` (${ord.courier_phone})` : ""
                              }`
                            : "Biriktirilmagan"}
                        </p>
                        {ord.notes && (
                          <p className="text-amber-600 dark:text-amber-400">
                            Izoh: {ord.notes}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
