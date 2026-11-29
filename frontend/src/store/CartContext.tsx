"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastContext";
import type { Cart, CartItem, Product } from "@/types";

const GUEST_CART_KEY = "rivomall_guest_cart";

interface GuestCartEntry {
  product: Product;
  quantity: number;
}

interface CartContextValue {
  items: CartItem[];
  totalItems: number;
  subtotal: number;
  estimatedDeliveryFee: number;
  freeDeliveryThreshold: number;
  estimatedTotal: number;
  loading: boolean;
  addToCart: (product: Product, quantity?: number) => Promise<void>;
  updateQuantity: (productId: string, quantity: number) => Promise<void>;
  clearCart: () => Promise<void>;
  refreshCart: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

function loadGuestCart(): GuestCartEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveGuestCart(entries: GuestCartEntry[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(GUEST_CART_KEY, JSON.stringify(entries));
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const { showToast } = useToast();

  const [serverCart, setServerCart] = useState<Cart | null>(null);
  const [guestEntries, setGuestEntries] = useState<GuestCartEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const refreshCart = useCallback(async () => {
    if (!isAuthenticated) {
      setGuestEntries(loadGuestCart());
      setServerCart(null);
      return;
    }
    setLoading(true);
    try {
      const localItems = loadGuestCart();
      if (localItems.length > 0) {
        const merged = await apiRequest<Cart>("/orders/cart/merge/", {
          method: "POST",
          body: {
            items: localItems.map((e) => ({
              product_id: e.product.id,
              quantity: e.quantity,
            })),
          },
        });
        localStorage.removeItem(GUEST_CART_KEY);
        setGuestEntries([]);
        setServerCart(merged);
      } else {
        const data = await apiRequest<Cart>("/orders/cart/");
        setServerCart(data);
      }
    } catch {
      // keep silent if non-customer or network offline
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    refreshCart();
  }, [refreshCart, user?.id]);

  const addToCart = async (product: Product, quantity = 1) => {
    if (product.stock_quantity < 1) {
      showToast("Ushbu mahsulot hozircha omborda tugagan.", "error");
      return;
    }

    if (isAuthenticated) {
      try {
        const updated = await apiRequest<Cart>("/orders/cart/add/", {
          method: "POST",
          body: { product_id: product.id, quantity },
        });
        setServerCart(updated);
        showToast(`${product.name} savatga qo‘shildi`, "success");
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : "Savatga qo‘shishda xatolik",
          "error"
        );
      }
      return;
    }

    const current = loadGuestCart();
    const existing = current.find((e) => e.product.id === product.id);
    const nextQty = (existing ? existing.quantity : 0) + quantity;
    if (nextQty > product.stock_quantity) {
      showToast(
        `Omborda faqat ${product.stock_quantity} dona mavjud.`,
        "error"
      );
      return;
    }
    const next = existing
      ? current.map((e) =>
          e.product.id === product.id ? { ...e, quantity: nextQty } : e
        )
      : [...current, { product, quantity }];
    saveGuestCart(next);
    setGuestEntries(next);
    showToast(`${product.name} savatga qo‘shildi`, "success");
  };

  const updateQuantity = async (productId: string, quantity: number) => {
    if (isAuthenticated) {
      try {
        const updated = await apiRequest<Cart>("/orders/cart/update/", {
          method: "PATCH",
          body: { product_id: productId, quantity },
        });
        setServerCart(updated);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : "Savatni yangilashda xatolik",
          "error"
        );
      }
      return;
    }

    const current = loadGuestCart();
    const next =
      quantity <= 0
        ? current.filter((e) => e.product.id !== productId)
        : current.map((e) =>
            e.product.id === productId
              ? { ...e, quantity: Math.min(quantity, e.product.stock_quantity) }
              : e
          );
    saveGuestCart(next);
    setGuestEntries(next);
  };

  const clearCart = async () => {
    if (isAuthenticated) {
      const updated = await apiRequest<Cart>("/orders/cart/clear/", {
        method: "DELETE",
      });
      setServerCart(updated);
      return;
    }
    localStorage.removeItem(GUEST_CART_KEY);
    setGuestEntries([]);
  };

  const items: CartItem[] = isAuthenticated
    ? serverCart?.items || []
    : guestEntries.map((entry, idx) => ({
        id: idx + 1,
        product: entry.product,
        quantity: entry.quantity,
        line_total: String(
          Number(entry.product.effective_price) * entry.quantity
        ),
      }));

  const totalItems = isAuthenticated
    ? serverCart?.total_items || 0
    : guestEntries.reduce((acc, e) => acc + e.quantity, 0);

  const subtotal = isAuthenticated
    ? Number(serverCart?.subtotal || 0)
    : guestEntries.reduce(
        (acc, e) => acc + Number(e.product.effective_price) * e.quantity,
        0
      );

  const freeDeliveryThreshold = isAuthenticated
    ? Number(serverCart?.free_delivery_threshold || 500000)
    : 500000;

  const estimatedDeliveryFee = isAuthenticated
    ? Number(serverCart?.estimated_delivery_fee || 0)
    : items.length === 0 || subtotal >= freeDeliveryThreshold
      ? 0
      : 25000;

  const estimatedTotal = isAuthenticated
    ? Number(serverCart?.estimated_total || 0)
    : subtotal + estimatedDeliveryFee;

  return (
    <CartContext.Provider
      value={{
        items,
        totalItems,
        subtotal,
        estimatedDeliveryFee,
        freeDeliveryThreshold,
        estimatedTotal,
        loading,
        addToCart,
        updateQuantity,
        clearCart,
        refreshCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}
