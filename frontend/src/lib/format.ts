import type { OrderStatus, PaymentMethod, PaymentStatus, VehicleType } from "@/types";

export function formatPrice(amount: string | number | undefined | null): string {
  const num = Number(amount || 0);
  return `${Math.round(num).toLocaleString("uz-UZ").replace(/,/g, " ")} so‘m`;
}

export function formatDateTime(dateStr: string | undefined | null): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  return d.toLocaleString("uz-UZ", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; badgeClass: string }
> = {
  NEW: {
    label: "Yangi buyurtma",
    badgeClass:
      "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
  },
  CONFIRMED: {
    label: "Tasdiqlandi",
    badgeClass:
      "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800",
  },
  PREPARING: {
    label: "Tayyorlanmoqda",
    badgeClass:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  },
  ASSIGNED: {
    label: "Kuryerga biriktirildi",
    badgeClass:
      "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800",
  },
  ON_THE_WAY: {
    label: "Yetkazilmoqda",
    badgeClass:
      "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800",
  },
  DELIVERED: {
    label: "Yetkazildi",
    badgeClass:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
  },
  CANCELLED: {
    label: "Bekor qilindi",
    badgeClass:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
  },
  RETURNED: {
    label: "Qaytib keldi",
    badgeClass:
      "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700",
  },
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: "Naqd pul",
  CARD: "Karta orqali",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  PENDING: "To‘lanmagan",
  PAID: "To‘langan",
};

export const VEHICLE_TYPE_LABEL: Record<VehicleType, string> = {
  FOOT: "Piyoda",
  BICYCLE: "Velosiped",
  MOTORCYCLE: "Skuter / Mototsikl",
  CAR: "Avtomobil",
};
