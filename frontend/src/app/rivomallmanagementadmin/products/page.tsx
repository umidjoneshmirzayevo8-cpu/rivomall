"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Edit3, Layers, Package, Plus, Tag, Trash2, Upload } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { useToast } from "@/store/ToastContext";
import { Modal } from "@/components/ui/Modal";
import type { Brand, Category, PaginatedResponse, Product } from "@/types";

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
    </div>
  );
}
