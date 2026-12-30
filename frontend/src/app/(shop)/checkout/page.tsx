"use client";

import React, { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Banknote, CheckCircle2, CreditCard, Lock, ShoppingBag } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { UZBEKISTAN_REGION_NAMES } from "@/lib/regions";
import { getStoredUtmAttribution } from "@/lib/utm";
import { useAuth } from "@/store/AuthContext";
import { useCart } from "@/store/CartContext";
import { useToast } from "@/store/ToastContext";
import type { Order, PaymentMethod, Product, StoreSetting } from "@/types";

const LocationPickerMap = dynamic(
  () => import("@/components/shop/LocationPickerMap"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-72 w-full items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950">
        Xarita yuklanmoqda...
      </div>
    ),
  }
);

interface BuyNowPayload {
  product: Product;
  quantity: number;
}

function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isBuyNow = searchParams.get("mode") === "buy_now";

  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const { items, subtotal, estimatedDeliveryFee, estimatedTotal, refreshCart } =
    useCart();
  const { showToast } = useToast();

  const [buyNowItem, setBuyNowItem] = useState<BuyNowPayload | null>(null);
  const [storeSetting, setStoreSetting] = useState<StoreSetting | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerPhoneSecondary, setCustomerPhoneSecondary] = useState("");
  const [deliveryRegion, setDeliveryRegion] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryLandmark, setDeliveryLandmark] = useState("");
  const [deliveryLatitude, setDeliveryLatitude] = useState<number | null>(null);
  const [deliveryLongitude, setDeliveryLongitude] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest<StoreSetting>("/settings/public/", { auth: false })
      .then(setStoreSetting)
      .catch(() => {});

    if (isBuyNow && typeof window !== "undefined") {
      try {
        const raw = sessionStorage.getItem("rivomall_buy_now");
        if (raw) setBuyNowItem(JSON.parse(raw));
      } catch {
        setBuyNowItem(null);
      }
    }
  }, [isBuyNow]);

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.full_name || "");
      setCustomerPhone((prev) => prev || user.phone_number || "");
      setDeliveryAddress(
        (prev) => prev || user.customer_profile?.default_address || ""
      );
      setDeliveryLandmark(
        (prev) => prev || user.customer_profile?.landmark || ""
      );
    }
  }, [user]);

  if (!authLoading && !isAuthenticated) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="rounded-3xl border border-zinc-200 bg-white p-8 shadow-soft dark:border-zinc-800 dark:bg-zinc-900">
          <Lock className="mx-auto h-10 w-10 text-orange-600" />
          <h1 className="mt-4 text-xl font-bold">Buyurtma berish uchun kiring</h1>
          <p className="mt-2 text-sm text-zinc-500">
            Savatingiz saqlanib qoladi va kirishingiz bilan hisobingizga birlashadi.
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <Link
              href={`/login?next=${encodeURIComponent(
                isBuyNow ? "/checkout?mode=buy_now" : "/checkout"
              )}`}
              className="rounded-xl border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 py-3 text-sm font-semibold "
            >
              Hisobga kirish
            </Link>
            <Link
              href="/register"
              className="rounded-xl border border-zinc-200 py-3 text-sm font-semibold hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              Ro‘yxatdan o‘tish
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const checkoutItems = isBuyNow && buyNowItem
    ? [
        {
          product: buyNowItem.product,
          quantity: buyNowItem.quantity,
          line_total:
            Number(buyNowItem.product.effective_price) * buyNowItem.quantity,
        },
      ]
    : items.map((i) => ({
        product: i.product,
        quantity: i.quantity,
        line_total: Number(i.line_total),
      }));

  const calcSubtotal =
    isBuyNow && buyNowItem
      ? Number(buyNowItem.product.effective_price) * buyNowItem.quantity
      : subtotal;

  const baseFee = Number(storeSetting?.delivery_base_fee ?? 25000);
  const rawRegionFee =
    deliveryRegion && storeSetting?.region_delivery_fees
      ? storeSetting.region_delivery_fees[deliveryRegion]
      : undefined;
  const parsedRegionFee =
    rawRegionFee !== undefined && String(rawRegionFee).trim() !== ""
      ? Number(rawRegionFee)
      : NaN;
  const calcDelivery =
    !Number.isNaN(parsedRegionFee) && parsedRegionFee >= 0
      ? parsedRegionFee
      : baseFee;
  const calcTotal = calcSubtotal + calcDelivery;

  if (!authLoading && checkoutItems.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <ShoppingBag className="mx-auto h-12 w-12 text-zinc-400" />
        <h1 className="mt-4 text-2xl font-bold">Savatingiz bo‘sh</h1>
        <Link
          href="/products"
          className="mt-6 inline-block rounded-xl border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 px-6 py-3 text-sm font-semibold "
        >
          Mahsulotlarga o‘tish
        </Link>
      </div>
    );
  }

  const handleSelectLocation = (
    lat: number,
    lng: number,
    resolvedAddress?: string
  ) => {
    setDeliveryLatitude(lat);
    setDeliveryLongitude(lng);
    if (resolvedAddress) {
      setDeliveryAddress(resolvedAddress);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliveryRegion) {
      showToast("Iltimos, yashash viloyatingizni tanlang", "error");
      return;
    }
    if (deliveryLatitude === null || deliveryLongitude === null) {
      showToast("Iltimos, xaritadan yetkazib berish joylashuvini belgilang", "error");
      return;
    }
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        customer_name: customerName,
        customer_phone: customerPhone,
        customer_phone_secondary: customerPhoneSecondary,
        delivery_region: deliveryRegion,
        delivery_address: deliveryAddress,
        delivery_landmark: deliveryLandmark,
        delivery_latitude: deliveryLatitude,
        delivery_longitude: deliveryLongitude,
        notes,
        payment_method: paymentMethod,
      };
      if (isBuyNow && buyNowItem) {
        payload.items = [
          {
            product_id: buyNowItem.product.id,
            quantity: buyNowItem.quantity,
          },
        ];
      }

      const utm = getStoredUtmAttribution();
      if (utm) {
        payload.utm_source = utm.utm_source;
        payload.utm_medium = utm.utm_medium;
        payload.utm_campaign = utm.utm_campaign;
        payload.utm_content = utm.utm_content;
        payload.utm_term = utm.utm_term;
        payload.ad_visitor_id = utm.ad_visitor_id;
        payload.ad_first_visit_at = utm.ad_first_visit_at;
      }

      const order = await apiRequest<Order>("/orders/checkout/", {
        method: "POST",
        body: payload,
      });

      if (isBuyNow) {
        sessionStorage.removeItem("rivomall_buy_now");
      } else {
        await refreshCart();
      }

      showToast(`Buyurtma #${order.order_number} qabul qilindi!`, "success");
      router.push(`/orders?new=${order.order_number}`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Buyurtma yaratishda xatolik",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-10 lg:px-8">
      <h1 className="mb-5 text-2xl font-bold tracking-tight text-zinc-900 sm:mb-8 sm:text-3xl dark:text-white">
        Buyurtmani rasmiylashtirish
      </h1>

      <form onSubmit={handleSubmit} className="grid gap-6 sm:gap-8 lg:grid-cols-12">
        <div className="space-y-5 sm:space-y-6 lg:col-span-7">
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-4 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
              Yetkazib berish ma’lumotlari
            </h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Ism-familiya *
                </label>
                <input
                  required
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Ali Valiyev"
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Asosiy telefon raqam *
                </label>
                <input
                  required
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+998901234567"
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Qo‘shimcha telefon raqam *
                </label>
                <input
                  required
                  type="tel"
                  value={customerPhoneSecondary}
                  onChange={(e) => setCustomerPhoneSecondary(e.target.value)}
                  placeholder="+998911234567"
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Qaysi viloyatda yashaysiz? *
                </label>
                <select
                  required
                  value={deliveryRegion}
                  onChange={(e) => setDeliveryRegion(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <option value="">Viloyatni tanlang...</option>
                  {UZBEKISTAN_REGION_NAMES.map((region) => (
                    <option key={region} value={region}>
                      {region}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Yetkazib berish joylashuvi (xaritadan belgilang) *
                </label>
                <LocationPickerMap
                  latitude={deliveryLatitude}
                  longitude={deliveryLongitude}
                  onSelectLocation={handleSelectLocation}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  To‘liq manzil *
                </label>
                <input
                  required
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Toshkent sh., Yunusobod tumani, 4-mavze, 18-uy"
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Mo‘ljal (ixtiyoriy)
                </label>
                <input
                  type="text"
                  value={deliveryLandmark}
                  onChange={(e) => setDeliveryLandmark(e.target.value)}
                  placeholder="Metro bekati yonida"
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Qo‘shimcha izoh
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Domofon kodi yoki qo‘ng‘iroq vaqti"
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 dark:border-zinc-800 dark:bg-zinc-950"
                />
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-zinc-200/80 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
              To‘lov usuli
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Buyurtma yetkazib berilganda naqd yoki karta orqali to‘lash usulini belgilang
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setPaymentMethod("CASH")}
                className={`flex items-center gap-3 rounded-2xl border-2 p-4 text-left transition ${
                  paymentMethod === "CASH"
                    ? "border-orange-600 bg-orange-50/70 dark:bg-orange-950/40"
                    : "border-zinc-200 hover:border-zinc-300 dark:border-zinc-800"
                }`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
                  <Banknote className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-zinc-900 dark:text-white">
                    Naqd pul
                  </p>
                  <p className="text-xs text-zinc-500">Kuryerga naqd to‘lash</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod("CARD")}
                className={`flex items-center gap-3 rounded-2xl border-2 p-4 text-left transition ${
                  paymentMethod === "CARD"
                    ? "border-orange-600 bg-orange-50/70 dark:bg-orange-950/40"
                    : "border-zinc-200 hover:border-zinc-300 dark:border-zinc-800"
                }`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-400">
                  <CreditCard className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-zinc-900 dark:text-white">
                    Karta orqali
                  </p>
                  <p className="text-xs text-zinc-500">Terminal / Karta o‘tkazma</p>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Summary */}
        <aside className="h-fit rounded-3xl border border-zinc-200/80 bg-white p-6 lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
            Buyurtma tarkibi
          </h2>
          <div className="mt-4 divide-y divide-zinc-100 dark:divide-zinc-800">
            {checkoutItems.map((entry) => (
              <div
                key={entry.product.id}
                className="flex items-center justify-between gap-4 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-zinc-900 dark:text-white">
                    {entry.product.name}
                  </p>
                  <p className="text-xs text-zinc-500">
                    {entry.quantity} × {formatPrice(entry.product.effective_price)}
                  </p>
                </div>
                <span className="shrink-0 font-semibold">
                  {formatPrice(entry.line_total)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 space-y-2.5 border-t border-zinc-100 pt-4 text-sm dark:border-zinc-800">
            <div className="flex justify-between text-zinc-500">
              <span>Mahsulotlar:</span>
              <span>{formatPrice(calcSubtotal)}</span>
            </div>
            <div className="flex justify-between text-zinc-500">
              <span>Yetkazib berish:</span>
              <span>
                {calcDelivery === 0 ? "Bepul" : formatPrice(calcDelivery)}
              </span>
            </div>
            <div className="flex justify-between text-base font-extrabold text-zinc-900 pt-2 dark:text-white">
              <span>Jami to‘lov:</span>
              <span>{formatPrice(calcTotal)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 px-5 py-3.5 text-sm font-semibold  shadow-glow transition  disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {submitting ? "Yuborilmoqda..." : "Buyurtmani tasdiqlash"}
          </button>
        </aside>
      </form>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-12">Yuklanmoqda...</div>}>
      <CheckoutContent />
    </Suspense>
  );
}
