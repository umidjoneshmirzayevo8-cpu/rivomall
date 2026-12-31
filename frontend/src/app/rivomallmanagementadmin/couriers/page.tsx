"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Edit3,
  Loader2,
  MessageCircle,
  Plus,
  Power,
  Send,
  ShieldCheck,
  Trash2,
  Truck,
  UserPlus,
  Wallet,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { formatPrice, VEHICLE_TYPE_LABEL } from "@/lib/format";
import { UZBEKISTAN_REGION_NAMES } from "@/lib/regions";
import { useToast } from "@/store/ToastContext";
import { Modal } from "@/components/ui/Modal";
import type {
  CourierFinanceSummary,
  PaginatedResponse,
  PaymentMethod,
  User,
  VehicleType,
} from "@/types";

// ─── OTP flow types ───────────────────────────────────────────────────────────
type Step = 1 | 2 | 3; // 1: telegram, 2: OTP, 3: details

interface OtpSendResult {
  challenge_id: string;
  telegram_username: string;
  expires_in: number;
  detail: string;
  bot_username?: string;
  bot_url?: string;
}
interface OtpVerifyResult {
  verification_token: string;
  telegram_id: number;
  telegram_username: string;
  existing_user?: {
    full_name: string;
    phone_number: string;
    username: string;
  } | null;
  expires_in: number;
  detail: string;
}

const INPUT_CLS =
  "w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm dark:border-zinc-800 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-orange-400/50";
const LABEL_CLS = "mb-1 block text-xs font-semibold text-zinc-500";

export default function AdminCouriersPage() {
  const { showToast } = useToast();

  const [couriers, setCouriers] = useState<User[]>([]);
  const [financeMap, setFinanceMap] = useState<Record<string, CourierFinanceSummary>>({});
  const [loading, setLoading] = useState(true);
  const [payCourier, setPayCourier] = useState<User | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("CASH");
  const [payComment, setPayComment] = useState("");
  const [payBusy, setPayBusy] = useState(false);

  // ── modal state ──────────────────────────────────────────────────────────
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [deletingCourier, setDeletingCourier] = useState<User | null>(null);
  const [step, setStep] = useState<Step>(1);
  const [busy, setBusy] = useState(false);

  // step 1
  const [telegramUsername, setTelegramUsername] = useState("");
  const [challengeId, setChallengeId] = useState("");

  // step 2
  const [otp, setOtp] = useState("");
  const otpInputs = useRef<(HTMLInputElement | null)[]>([]);

  // step 3 (create or edit)
  const [verificationToken, setVerificationToken] = useState<string | null>(null);
  const [promotingExistingUser, setPromotingExistingUser] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [assignedRegion, setAssignedRegion] = useState("");
  const [vehicleType, setVehicleType] = useState<VehicleType>("CAR");
  const [vehicleNumber, setVehicleNumber] = useState("");

  const loadCouriers = useCallback(async () => {
    setLoading(true);
    try {
      const [res, finRes] = await Promise.all([
        apiRequest<PaginatedResponse<User>>("/auth/admin/couriers/?page_size=100"),
        apiRequest<{ results: CourierFinanceSummary[] }>("/courier/admin/finance/").catch(() => ({ results: [] })),
      ]);
      setCouriers(res.results);
      const map: Record<string, CourierFinanceSummary> = {};
      for (const f of finRes.results) {
        map[f.courier_id] = f;
      }
      setFinanceMap(map);
    } catch {
      setCouriers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payCourier) return;
    setPayBusy(true);
    try {
      await apiRequest("/courier/admin/payments/", {
        method: "POST",
        body: {
          courier_id: payCourier.id,
          amount: payAmount,
          payment_method: payMethod,
          comment: payComment,
        },
      });
      showToast("Kuryer to‘lovi saqlandi va qarzdorlik yangilandi", "success");
      setPayCourier(null);
      setPayAmount("");
      setPayComment("");
      loadCouriers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "To‘lovni saqlashda xatolik", "error");
    } finally {
      setPayBusy(false);
    }
  };

  useEffect(() => {
    loadCouriers();
  }, [loadCouriers]);

  // ── open modals ───────────────────────────────────────────────────────────
  const openCreate = () => {
    setEditing(null);
    setStep(1);
    setTelegramUsername("");
    setChallengeId("");
    setOtp("");
    setVerificationToken(null);
    setPromotingExistingUser(false);
    setFullName("");
    setPhone("");
    setUsername("");
    setPassword("");
    setAssignedRegion("");
    setVehicleType("CAR");
    setVehicleNumber("");
    setModalOpen(true);
  };

  const openEdit = (c: User) => {
    setEditing(c);
    setStep(3);
    setVerificationToken(null);
    setFullName(c.full_name);
    setPhone(c.phone_number || "");
    setUsername(c.username || "");
    setPassword("");
    setAssignedRegion(c.assigned_region || "");
    setVehicleType(c.courier_profile?.vehicle_type || "CAR");
    setVehicleNumber(c.courier_profile?.vehicle_number || "");
    setModalOpen(true);
  };

  // ── Step 1: send OTP ──────────────────────────────────────────────────────
  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<OtpSendResult>(
        "/auth/admin/couriers/send-code/",
        {
          method: "POST",
          body: { telegram_username: telegramUsername.replace(/^@/, "") },
        }
      );
      setChallengeId(res.challenge_id);
      setStep(2);
      showToast(`Kod @${res.telegram_username} ga yuborildi`, "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Kod yuborib bo'lmadi",
        "error"
      );
    } finally {
      setBusy(false);
    }
  };

  // ── Step 2: verify OTP ────────────────────────────────────────────────────
  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length < 6) {
      showToast("6 raqamli kodni to'liq kiriting", "error");
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<OtpVerifyResult>(
        "/auth/admin/couriers/verify-code/",
        {
          method: "POST",
          body: { challenge_id: challengeId, code: otp },
        }
      );
      setVerificationToken(res.verification_token);
      if (res.existing_user) {
        setPromotingExistingUser(true);
        setFullName(res.existing_user.full_name || "");
        setPhone(res.existing_user.phone_number || "");
        setUsername(res.existing_user.username || "");
      } else {
        setPromotingExistingUser(false);
      }
      setStep(3);
      showToast("Telegram hisobi tasdiqlandi! Ma'lumotlarni kiriting.", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Kod noto'g'ri",
        "error"
      );
    } finally {
      setBusy(false);
    }
  };

  // ── OTP input helpers ─────────────────────────────────────────────────────
  const handleOtpChange = (idx: number, val: string) => {
    const digit = val.replace(/\D/g, "").slice(-1);
    const arr = otp.padEnd(6, " ").split("");
    arr[idx] = digit || " ";
    const next = arr.join("").trimEnd();
    setOtp(next.replace(/ /g, ""));
    if (digit && idx < 5) otpInputs.current[idx + 1]?.focus();
  };
  const handleOtpKey = (idx: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !otp[idx] && idx > 0)
      otpInputs.current[idx - 1]?.focus();
  };

  // ── Step 3: create or update ──────────────────────────────────────────────
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignedRegion) {
      showToast("Iltimos, kuryer viloyatini tanlang", "error");
      return;
    }
    setBusy(true);
    try {
      if (editing) {
        const payload: Record<string, unknown> = {
          full_name: fullName,
          phone_number: phone,
          assigned_region: assignedRegion,
          vehicle_type: vehicleType,
          vehicle_number: vehicleNumber,
        };
        if (username.trim()) payload.username = username.trim();
        if (password.trim()) payload.password = password;
        await apiRequest(`/auth/admin/couriers/${editing.id}/`, {
          method: "PATCH",
          body: payload,
        });
        showToast("Kuryer ma'lumotlari yangilandi", "success");
      } else {
        const payload: Record<string, unknown> = {
          verification_token: verificationToken,
          full_name: fullName,
          phone_number: phone,
          assigned_region: assignedRegion,
          password: password,
          vehicle_type: vehicleType,
          vehicle_number: vehicleNumber,
        };
        if (username.trim()) payload.username = username.trim();
        await apiRequest("/auth/admin/couriers/", {
          method: "POST",
          body: payload,
        });
        showToast("Yangi kuryer qo'shildi! Telegram orqali bildirishnoma yuborildi.", "success");
      }
      setModalOpen(false);
      loadCouriers();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Saqlashda xatolik",
        "error"
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (id: string) => {
    try {
      await apiRequest(`/auth/admin/couriers/${id}/toggle-active/`, {
        method: "POST",
      });
      showToast("Kuryer holati o'zgartirildi", "info");
      loadCouriers();
    } catch {
      showToast("Xatolik yuz berdi", "error");
    }
  };

  const handleDeleteCourier = async () => {
    if (!deletingCourier) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ detail?: string }>(
        `/auth/admin/couriers/${deletingCourier.id}/`,
        {
          method: "DELETE",
        }
      );
      showToast(
        res?.detail || `${deletingCourier.full_name} akkaunti o'chirildi`,
        "success"
      );
      setDeletingCourier(null);
      loadCouriers();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "O'chirishda xatolik",
        "error"
      );
    } finally {
      setBusy(false);
    }
  };

  // ── modal title ───────────────────────────────────────────────────────────
  const modalTitle = editing
    ? "Kuryerni tahrirlash"
    : step === 1
    ? "Yangi kuryer — Telegram tasdiqlash"
    : step === 2
    ? "Yangi kuryer — OTP kodi"
    : "Yangi kuryer — Ma'lumotlar";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
            Kuryerlar boshqaruvi
          </h1>
          <p className="text-sm text-zinc-500">
            Telegram OTP orqali kuryer qo'shish, tahrirlash va aktiv/noaktiv qilish
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl border border-orange-500/45 bg-orange-500/15 text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25 px-4 py-2.5 text-sm font-semibold"
        >
          <Plus className="h-4 w-4" />
          Kuryer qo'shish
        </button>
      </div>

      {/* Couriers list */}
      {loading ? (
        <p className="py-10 text-center text-sm text-zinc-500">Yuklanmoqda...</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {couriers.map((c) => (
            <div
              key={c.id}
              className="flex flex-col justify-between rounded-3xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-orange-50 dark:bg-orange-950/30">
                      <Truck className="h-5 w-5 text-orange-500" />
                    </div>
                    <div>
                      <p className="font-semibold text-zinc-900 dark:text-white">
                        {c.full_name}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {c.phone_number || "Tel yo'q"}
                      </p>
                      {c.username && (
                        <p className="text-xs font-mono text-zinc-400">
                          Login: {c.username}
                        </p>
                      )}
                    </div>
                  </div>
                  <span
                    className={`mt-1 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      c.is_active
                        ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40"
                        : "bg-rose-50 text-rose-500 dark:bg-rose-950/40"
                    }`}
                  >
                    {c.is_active ? "Faol" : "Noaktiv"}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                  {c.assigned_region ? (
                    <span className="rounded-lg bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                      📍 {c.assigned_region}
                    </span>
                  ) : (
                    <span className="rounded-lg bg-amber-50 px-2 py-0.5 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                      Viloyat tanlanmagan
                    </span>
                  )}
                  <span className="rounded-lg bg-zinc-100 px-2 py-0.5 dark:bg-zinc-800">
                    {VEHICLE_TYPE_LABEL[c.courier_profile?.vehicle_type || "CAR"]}
                  </span>
                  {c.courier_profile?.vehicle_number && (
                    <span className="rounded-lg bg-zinc-100 px-2 py-0.5 font-mono dark:bg-zinc-800">
                      {c.courier_profile.vehicle_number}
                    </span>
                  )}
                  {c.telegram_username && (
                    <span className="rounded-lg bg-blue-50 px-2 py-0.5 text-blue-600 dark:bg-blue-950/40">
                      @{c.telegram_username}
                    </span>
                  )}
                </div>
                {financeMap[c.id] && (
                  <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-2xl border border-zinc-100 bg-zinc-50 p-2.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-950">
                    <div>
                      <span className="text-zinc-500">Berilgan:</span>{" "}
                      <strong>{financeMap[c.id].assigned_quantity}</strong>
                    </div>
                    <div>
                      <span className="text-emerald-600">Sotilgan:</span>{" "}
                      <strong>{financeMap[c.id].sold_quantity}</strong>
                    </div>
                    <div>
                      <span className="text-amber-600">Qaytgan:</span>{" "}
                      <strong>{financeMap[c.id].returned_quantity}</strong>
                    </div>
                    <div>
                      <span className="text-zinc-500">To‘langan:</span>{" "}
                      <strong>{formatPrice(financeMap[c.id].paid_amount)}</strong>
                    </div>
                    <div className="col-span-2 border-t border-zinc-200/70 pt-1.5 dark:border-zinc-800">
                      <span className="text-zinc-500">Qolgan qarzdorlik:</span>{" "}
                      <strong className="text-rose-600 dark:text-rose-400">
                        {formatPrice(financeMap[c.id].current_debt)}
                      </strong>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPayCourier(c);
                    setPayAmount("");
                    setPayMethod("CASH");
                    setPayComment("");
                  }}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  To‘lov
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(c)}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 py-2 text-xs font-semibold hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Tahrirlash
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleActive(c.id)}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold ${
                    c.is_active
                      ? "bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300"
                      : "bg-emerald-50 text-emerald-600 hover:bg-emerald-100 dark:bg-emerald-950/40"
                  }`}
                >
                  <Power className="h-3.5 w-3.5" />
                  {c.is_active ? "Nofaol" : "Yoqish"}
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingCourier(c)}
                  title="Kuryer akkauntini o'chirish"
                  className="flex items-center justify-center gap-1 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Payment Modal */}
      <Modal
        open={Boolean(payCourier)}
        onClose={() => setPayCourier(null)}
        title={payCourier ? `To‘lov kiritish — ${payCourier.full_name}` : "To‘lov"}
      >
        {payCourier && (
          <form onSubmit={handleRecordPayment} className="space-y-4">
            {financeMap[payCourier.id] && (
              <div className="rounded-2xl bg-zinc-50 p-3.5 text-xs dark:bg-zinc-950">
                <p className="text-zinc-500">
                  Joriy qarzdorlik:{" "}
                  <strong className="text-rose-600 dark:text-rose-400">
                    {formatPrice(financeMap[payCourier.id].current_debt)}
                  </strong>
                </p>
                <p className="mt-1 text-zinc-400">
                  Berilgan ({formatPrice(financeMap[payCourier.id].assigned_amount)}) −
                  Qaytgan ({formatPrice(financeMap[payCourier.id].returned_amount)}) −
                  To‘langan ({formatPrice(financeMap[payCourier.id].paid_amount)})
                </p>
              </div>
            )}
            <div>
              <label className={LABEL_CLS}>To‘lov summasi (so‘m) *</label>
              <input
                required
                type="number"
                min={1}
                step="0.01"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                placeholder="Masalan: 2000000"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>To‘lov turi</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className={INPUT_CLS}
              >
                <option value="CASH">Naqd pul</option>
                <option value="CARD">Karta / O‘tkazma</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>Izoh (ixtiyoriy)</label>
              <input
                value={payComment}
                onChange={(e) => setPayComment(e.target.value)}
                placeholder="Masalan: Haftalik hisob-kitob"
                className={INPUT_CLS}
              />
            </div>
            <button
              type="submit"
              disabled={payBusy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {payBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wallet className="h-4 w-4" />}
              To‘lovni saqlash
            </button>
          </form>
        )}
      </Modal>

      {/* Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={modalTitle}
      >
        {/* ── STEP 1: Telegram username ───────────────────────────────────── */}
        {!editing && step === 1 && (
          <form onSubmit={handleSendCode} className="space-y-5">
            <div className="flex items-center gap-3 rounded-2xl bg-blue-50 p-4 dark:bg-blue-950/30">
              <MessageCircle className="h-5 w-5 shrink-0 text-blue-500" />
              <p className="text-xs text-blue-700 dark:text-blue-300">
                Kuryer avval <strong>Telegram botiga</strong> kirishi va{" "}
                <strong>/start</strong> bosishi kerak. Shundagina uning hisobi
                tizimda topiladi.
              </p>
            </div>

            <div>
              <label className={LABEL_CLS}>Telegram @username *</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-zinc-400">
                  @
                </span>
                <input
                  required
                  value={telegramUsername.replace(/^@/, "")}
                  onChange={(e) => setTelegramUsername(e.target.value)}
                  placeholder="username"
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2.5 pl-7 pr-3 text-sm dark:border-zinc-800 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-orange-400/50"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-orange-500/45 bg-orange-500/15 py-3 text-sm font-semibold text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 disabled:opacity-60 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Kod yuborish
            </button>
          </form>
        )}

        {/* ── STEP 2: OTP ────────────────────────────────────────────────── */}
        {!editing && step === 2 && (
          <form onSubmit={handleVerifyCode} className="space-y-5">
            <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 p-4 dark:bg-emerald-950/30">
              <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-500" />
              <p className="text-xs text-emerald-700 dark:text-emerald-300">
                <strong>@{telegramUsername.replace(/^@/, "")}</strong> ga 6 xonali
                kod yuborildi. Uni kuryer Telegramdan ko'rib sizga aytadi.
              </p>
            </div>

            <div>
              <label className={LABEL_CLS}>6 xonali OTP kod</label>
              <div className="flex gap-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <input
                    key={i}
                    ref={(el) => { otpInputs.current[i] = el; }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={otp[i] || ""}
                    onChange={(e) => handleOtpChange(i, e.target.value)}
                    onKeyDown={(e) => handleOtpKey(i, e)}
                    className="h-12 w-full rounded-xl border border-zinc-200 bg-zinc-50 text-center text-lg font-bold dark:border-zinc-800 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-orange-400/50"
                  />
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => { setStep(1); setOtp(""); }}
                className="flex-1 rounded-xl border border-zinc-200 py-3 text-sm font-semibold text-zinc-500 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                Orqaga
              </button>
              <button
                type="submit"
                disabled={busy || otp.length < 6}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-orange-500/45 bg-orange-500/15 py-3 text-sm font-semibold text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 disabled:opacity-60 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Tasdiqlash
              </button>
            </div>
          </form>
        )}

        {/* ── STEP 3: Details ────────────────────────────────────────────── */}
        {(editing || step === 3) && (
          <form onSubmit={handleSave} className="space-y-4">
            {!editing && verificationToken && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Telegram @{telegramUsername.replace(/^@/, "")} tasdiqlandi
                </div>
                {promotingExistingUser && (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">
                    Ushbu Telegram hisobi avval mijoz sifatida ro‘yxatdan o‘tgan — saqlanganda kuryer roliga o‘tkaziladi.
                  </p>
                )}
              </div>
            )}

            <div>
              <label className={LABEL_CLS}>F.I.Sh *</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ism Familiya"
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label className={LABEL_CLS}>Biriktirilgan viloyat *</label>
              <select
                required
                value={assignedRegion}
                onChange={(e) => setAssignedRegion(e.target.value)}
                className={INPUT_CLS}
              >
                <option value="">Viloyatni tanlang...</option>
                {UZBEKISTAN_REGION_NAMES.map((region) => (
                  <option key={region} value={region}>
                    {region}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-zinc-400">
                Kuryerga faqat shu viloyatdan tushgan buyurtmalarni biriktirish mumkin
              </p>
            </div>

            <div>
              <label className={LABEL_CLS}>Telefon raqami *</label>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+998901234567"
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label className={LABEL_CLS}>
                Login {editing ? "(ixtiyoriy)" : "*"}
              </label>
              <input
                required={!editing}
                minLength={3}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masalan: kuryer1"
                className={INPUT_CLS}
              />
              <p className="mt-1 text-[11px] text-zinc-400">
                Kuryer shu login va parol bilan tizimga kiradi
              </p>
            </div>

            <div>
              <label className={LABEL_CLS}>
                Parol {editing ? "(o'zgartirish uchun kiriting)" : "*"}
              </label>
              <input
                required={!editing}
                minLength={8}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Kamida 8 belgi"
                className={INPUT_CLS}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLS}>Transport turi</label>
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                  className={INPUT_CLS}
                >
                  <option value="CAR">Avtomobil</option>
                  <option value="MOTORCYCLE">Mototsikl / Skuter</option>
                  <option value="BICYCLE">Velosiped</option>
                  <option value="FOOT">Piyoda</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>Raqami</label>
                <input
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                  placeholder="01 A 777 AA"
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-orange-500/45 bg-orange-500/15 py-3 text-sm font-semibold text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 disabled:opacity-60 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
              {editing ? "Saqlash" : "Kuryer yaratish"}
            </button>
          </form>
        )}
      </Modal>

      {/* Delete confirmation modal */}
      <Modal
        open={Boolean(deletingCourier)}
        onClose={() => !busy && setDeletingCourier(null)}
        title="Kuryer akkauntini o'chirish"
      >
        {deletingCourier && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              Haqiqatan ham <strong>{deletingCourier.full_name}</strong> (
              {deletingCourier.phone_number || deletingCourier.username}) kuryer
              akkauntini o&lsquo;chirmoqchimisiz? Bu amalni ortga qaytarib bo&lsquo;lmaydi.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setDeletingCourier(null)}
                className="flex-1 rounded-xl border border-zinc-200 py-2.5 text-sm font-semibold text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Bekor qilish
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleDeleteCourier}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                O&lsquo;chirish
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
