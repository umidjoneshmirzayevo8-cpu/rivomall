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
  Target,
  Trash2,
  UserPlus,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { useToast } from "@/store/ToastContext";
import { Modal } from "@/components/ui/Modal";
import type { PaginatedResponse, User } from "@/types";

type Step = 1 | 2 | 3; // 1: telegram, 2: OTP, 3: details

interface OtpSendResult {
  challenge_id: string;
  telegram_username: string;
  expires_in: number;
  detail: string;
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

interface TargetologOverviewItem {
  targetolog: {
    id: string;
    full_name: string;
    username: string;
    assigned_campaigns: string[];
    commission_percent: string;
  };
  summary: {
    total_visits: number;
    unique_visitors: number;
    sold_orders: number;
    delivered_orders: number;
    cancelled_orders: number;
    sold_items: number;
    sold_revenue: string;
    ad_spend: string;
    commission_earned: string;
  };
}

const INPUT_CLS =
  "w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm dark:border-zinc-800 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-pink-400/50";
const LABEL_CLS = "mb-1 block text-xs font-semibold text-zinc-500";

export default function AdminTargetologsPage() {
  const { showToast } = useToast();

  const [targetologs, setTargetologs] = useState<User[]>([]);
  const [overviewMap, setOverviewMap] = useState<Record<string, TargetologOverviewItem["summary"]>>({});
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [deleting, setDeleting] = useState<User | null>(null);
  const [step, setStep] = useState<Step>(1);
  const [busy, setBusy] = useState(false);

  // Step 1: Telegram username
  const [telegramUsername, setTelegramUsername] = useState("");
  const [challengeId, setChallengeId] = useState("");

  // Step 2: OTP
  const [otp, setOtp] = useState("");
  const otpInputs = useRef<(HTMLInputElement | null)[]>([]);

  // Step 3: Details
  const [verificationToken, setVerificationToken] = useState<string | null>(null);
  const [promotingExistingUser, setPromotingExistingUser] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [commissionPct, setCommissionPct] = useState("5");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [usersRes, overviewRes] = await Promise.all([
        apiRequest<PaginatedResponse<User>>("/auth/admin/targetologs/?page_size=100"),
        apiRequest<{ results: TargetologOverviewItem[] }>(
          "/orders/admin/targetologs-overview/?preset=all"
        ).catch(() => ({ results: [] })),
      ]);
      setTargetologs(usersRes.results);
      const map: Record<string, TargetologOverviewItem["summary"]> = {};
      for (const item of overviewRes.results) {
        map[item.targetolog.id] = item.summary;
      }
      setOverviewMap(map);
    } catch {
      setTargetologs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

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
    setCommissionPct("5");
    setModalOpen(true);
  };

  const openEdit = (t: User) => {
    setEditing(t);
    setStep(3);
    setVerificationToken(null);
    setPromotingExistingUser(false);
    setFullName(t.full_name);
    setPhone(t.phone_number || "");
    setUsername(t.username || "");
    setPassword("");
    setCommissionPct(t.commission_percent || "0");
    setModalOpen(true);
  };

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<OtpSendResult>(
        "/auth/admin/targetologs/send-code/",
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
        err instanceof Error ? err.message : "Kod yuborib bo‘lmadi",
        "error"
      );
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length < 6) {
      showToast("6 raqamli kodni to‘liq kiriting", "error");
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<OtpVerifyResult>(
        "/auth/admin/targetologs/verify-code/",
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
      showToast("Telegram hisobi tasdiqlandi! Ma’lumotlarni kiriting.", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Kod noto‘g‘ri", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleOtpChange = (idx: number, val: string) => {
    const digit = val.replace(/\D/g, "").slice(-1);
    const arr = otp.padEnd(6, " ").split("");
    arr[idx] = digit || " ";
    const next = arr.join("").trimEnd();
    setOtp(next.replace(/ /g, ""));
    if (digit && idx < 5) otpInputs.current[idx + 1]?.focus();
  };

  const handleOtpKey = (idx: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !otp[idx] && idx > 0) {
      otpInputs.current[idx - 1]?.focus();
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (editing) {
        const payload: Record<string, unknown> = {
          full_name: fullName,
          phone_number: phone,
          username: username.trim(),
          commission_percent: commissionPct,
        };
        if (password.trim()) payload.password = password;
        await apiRequest(`/auth/admin/targetologs/${editing.id}/`, {
          method: "PATCH",
          body: payload,
        });
        showToast("Targetolog ma’lumotlari yangilandi", "success");
      } else {
        await apiRequest("/auth/admin/targetologs/", {
          method: "POST",
          body: {
            verification_token: verificationToken,
            full_name: fullName,
            phone_number: phone,
            username: username.trim(),
            password,
            commission_percent: commissionPct,
          },
        });
        showToast(
          "Yangi targetolog qo‘shildi! Telegram orqali bildirishnoma yuborildi.",
          "success"
        );
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Saqlashda xatolik", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (id: string) => {
    try {
      await apiRequest(`/auth/admin/targetologs/${id}/toggle-active/`, {
        method: "POST",
      });
      showToast("Holat o‘zgartirildi", "info");
      loadData();
    } catch {
      showToast("Xatolik yuz berdi", "error");
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await apiRequest(`/auth/admin/targetologs/${deleting.id}/`, {
        method: "DELETE",
      });
      showToast(`${deleting.full_name} o‘chirildi`, "success");
      setDeleting(null);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "O‘chirishda xatolik", "error");
    } finally {
      setBusy(false);
    }
  };

  const modalTitle = editing
    ? "Targetologni tahrirlash"
    : step === 1
    ? "Yangi targetolog — Telegram tasdiqlash"
    : step === 2
    ? "Yangi targetolog — OTP kodi"
    : "Yangi targetolog — Ma’lumotlar";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
            Targetologlar boshqaruvi
          </h1>
          <p className="text-sm text-zinc-500">
            Telegram OTP orqali targetolog qo‘shish va komissiyani nazorat qilish
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-pink-600 to-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95"
        >
          <Plus className="h-4 w-4" />
          Targetolog qo‘shish
        </button>
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-zinc-500">Yuklanmoqda...</p>
      ) : targetologs.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-zinc-200 bg-white p-12 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <Target className="mx-auto h-10 w-10 text-zinc-300" />
          <p className="mt-3 text-sm text-zinc-500">
            Hozircha targetologlar qo‘shilmagan.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {targetologs.map((t) => {
            const st = overviewMap[t.id];
            return (
              <div
                key={t.id}
                className="flex flex-col justify-between rounded-3xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-pink-50 dark:bg-pink-950/40">
                        <Target className="h-5 w-5 text-pink-600" />
                      </div>
                      <div>
                        <p className="font-semibold text-zinc-900 dark:text-white">
                          {t.full_name}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {t.phone_number || "Tel yo‘q"}
                        </p>
                        <p className="text-xs font-mono text-zinc-400">
                          Login: {t.username}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        t.is_active
                          ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40"
                          : "bg-rose-50 text-rose-500 dark:bg-rose-950/40"
                      }`}
                    >
                      {t.is_active ? "Faol" : "Noaktiv"}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                    {t.telegram_username && (
                      <span className="rounded-lg bg-blue-50 px-2 py-0.5 text-blue-600 dark:bg-blue-950/40">
                        @{t.telegram_username}
                      </span>
                    )}
                    <span className="rounded-lg bg-orange-50 px-2 py-0.5 font-bold text-orange-600 dark:bg-orange-950/40">
                      Komissiya: {t.commission_percent || "0"}%
                    </span>
                    <span className="rounded-lg bg-pink-50 px-2 py-0.5 font-semibold text-pink-600 dark:bg-pink-950/40 dark:text-pink-300">
                      Barcha kampaniyalar
                    </span>
                  </div>

                  {st && (
                    <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-2xl border border-zinc-100 bg-zinc-50 p-2.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-950">
                      <div>
                        <span className="text-zinc-500">Sotilgan:</span>{" "}
                        <strong>{st.sold_orders} ta</strong>
                      </div>
                      <div>
                        <span className="text-rose-500">Bekor:</span>{" "}
                        <strong>{st.cancelled_orders} ta</strong>
                      </div>
                      <div>
                        <span className="text-zinc-500">Xarajat:</span>{" "}
                        <strong>{formatPrice(st.ad_spend)}</strong>
                      </div>
                      <div>
                        <span className="text-pink-600">Komissiya:</span>{" "}
                        <strong>{formatPrice(st.commission_earned)}</strong>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(t)}
                    className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-zinc-200 py-2 text-xs font-semibold hover:bg-zinc-50 dark:border-zinc-700"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Tahrirlash
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggle(t.id)}
                    className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-amber-50 py-2 text-xs font-semibold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                  >
                    <Power className="h-3.5 w-3.5" />
                    {t.is_active ? "Nofaol" : "Yoqish"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(t)}
                    className="flex items-center justify-center rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600 dark:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={modalTitle}>
        {/* STEP 1: Telegram username */}
        {!editing && step === 1 && (
          <form onSubmit={handleSendCode} className="space-y-5">
            <div className="flex items-center gap-3 rounded-2xl bg-blue-50 p-4 dark:bg-blue-950/30">
              <MessageCircle className="h-5 w-5 shrink-0 text-blue-500" />
              <p className="text-xs text-blue-700 dark:text-blue-300">
                Targetolog avval <strong>Telegram botiga</strong> kirishi va{" "}
                <strong>/start</strong> bosishi kerak. Shundagina uning hisobi
                tizimda topiladi va tasdiqlash kodi shu Telegramga yuboriladi.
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
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2.5 pl-7 pr-3 text-sm dark:border-zinc-800 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-pink-400/50"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-pink-600 to-orange-500 py-3 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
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

        {/* STEP 2: OTP */}
        {!editing && step === 2 && (
          <form onSubmit={handleVerifyCode} className="space-y-5">
            <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 p-4 dark:bg-emerald-950/30">
              <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-500" />
              <p className="text-xs text-emerald-700 dark:text-emerald-300">
                <strong>@{telegramUsername.replace(/^@/, "")}</strong> ga 6 xonali
                kod yuborildi. Uni targetolog Telegramdan ko‘rib sizga aytadi.
              </p>
            </div>

            <div>
              <label className={LABEL_CLS}>6 xonali OTP kod</label>
              <div className="flex gap-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <input
                    key={i}
                    ref={(el) => {
                      otpInputs.current[i] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={otp[i] || ""}
                    onChange={(e) => handleOtpChange(i, e.target.value)}
                    onKeyDown={(e) => handleOtpKey(i, e)}
                    className="h-12 w-full rounded-xl border border-zinc-200 bg-zinc-50 text-center text-lg font-bold dark:border-zinc-800 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-pink-400/50"
                  />
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setOtp("");
                }}
                className="flex-1 rounded-xl border border-zinc-200 py-3 text-sm font-semibold text-zinc-500 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                Orqaga
              </button>
              <button
                type="submit"
                disabled={busy || otp.length < 6}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-pink-600 to-orange-500 py-3 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Tasdiqlash
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: Details */}
        {(editing || step === 3) && (
          <form onSubmit={handleSave} className="space-y-3.5">
            {!editing && verificationToken && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Telegram @{telegramUsername.replace(/^@/, "")} tasdiqlandi
                </div>
                {promotingExistingUser && (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">
                    Ushbu Telegram hisobi avval mijoz sifatida ro‘yxatdan o‘tgan — saqlanganda targetolog roliga o‘tkaziladi.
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
                placeholder="Masalan: target_ali"
                className={INPUT_CLS}
              />
              <p className="mt-1 text-[11px] text-zinc-400">
                Targetolog shu login va parol bilan /targetmanagement/ orqali kiradi
              </p>
            </div>
            <div>
              <label className={LABEL_CLS}>
                Parol {editing ? "(o‘zgartirish uchun kiriting)" : "*"}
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
            <div>
              <label className={LABEL_CLS}>Komissiya foizi (%) *</label>
              <input
                required
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={commissionPct}
                onChange={(e) => setCommissionPct(e.target.value)}
                className={INPUT_CLS}
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-pink-600 to-orange-500 py-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              {editing ? "Saqlash" : "Targetolog yaratish"}
            </button>
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Targetologni o‘chirish"
      >
        {deleting && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              <strong>{deleting.full_name}</strong> akkauntini o‘chirishni tasdiqlaysizmi?
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDeleting(null)}
                className="flex-1 rounded-xl border border-zinc-200 py-2.5 text-sm font-semibold"
              >
                Bekor qilish
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleDelete}
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white"
              >
                O‘chirish
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
