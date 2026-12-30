"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Edit3,
  Headset,
  Loader2,
  MessageCircle,
  Plus,
  Power,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { UZBEKISTAN_REGION_NAMES } from "@/lib/regions";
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

const INPUT_CLS =
  "w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm dark:border-zinc-800 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-orange-400/50";
const LABEL_CLS = "mb-1 block text-xs font-semibold text-zinc-500";

export default function AdminOperatorsPage() {
  const { showToast } = useToast();

  const [operators, setOperators] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [deletingOperator, setDeletingOperator] = useState<User | null>(null);
  const [step, setStep] = useState<Step>(1);
  const [busy, setBusy] = useState(false);

  const [telegramUsername, setTelegramUsername] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [otp, setOtp] = useState("");
  const otpInputs = useRef<(HTMLInputElement | null)[]>([]);

  const [verificationToken, setVerificationToken] = useState<string | null>(null);
  const [promotingExistingUser, setPromotingExistingUser] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [assignedRegion, setAssignedRegion] = useState("");

  const loadOperators = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<PaginatedResponse<User>>(
        "/auth/admin/operators/?page_size=100"
      );
      setOperators(res.results);
    } catch {
      setOperators([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOperators();
  }, [loadOperators]);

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
    setModalOpen(true);
  };

  const openEdit = (op: User) => {
    setEditing(op);
    setStep(3);
    setVerificationToken(null);
    setFullName(op.full_name);
    setPhone(op.phone_number || "");
    setUsername(op.username || "");
    setPassword("");
    setAssignedRegion(op.assigned_region || "");
    setModalOpen(true);
  };

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<OtpSendResult>(
        "/auth/admin/operators/send-code/",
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
        "/auth/admin/operators/verify-code/",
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
    if (!assignedRegion) {
      showToast("Iltimos, operator viloyatini tanlang", "error");
      return;
    }
    setBusy(true);
    try {
      if (editing) {
        const payload: Record<string, unknown> = {
          full_name: fullName,
          phone_number: phone,
          assigned_region: assignedRegion,
        };
        if (username.trim()) payload.username = username.trim();
        if (password.trim()) payload.password = password;
        await apiRequest(`/auth/admin/operators/${editing.id}/`, {
          method: "PATCH",
          body: payload,
        });
        showToast("Operator ma’lumotlari yangilandi", "success");
      } else {
        const payload: Record<string, unknown> = {
          verification_token: verificationToken,
          full_name: fullName,
          phone_number: phone,
          assigned_region: assignedRegion,
          password,
        };
        if (username.trim()) payload.username = username.trim();
        await apiRequest("/auth/admin/operators/", {
          method: "POST",
          body: payload,
        });
        showToast(
          "Yangi operator qo‘shildi! Telegram orqali bildirishnoma yuborildi.",
          "success"
        );
      }
      setModalOpen(false);
      loadOperators();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Saqlashda xatolik", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (id: string) => {
    try {
      await apiRequest(`/auth/admin/operators/${id}/toggle-active/`, {
        method: "POST",
      });
      showToast("Operator holati o‘zgartirildi", "info");
      loadOperators();
    } catch {
      showToast("Xatolik yuz berdi", "error");
    }
  };

  const handleDeleteOperator = async () => {
    if (!deletingOperator) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ detail?: string }>(
        `/auth/admin/operators/${deletingOperator.id}/`,
        {
          method: "DELETE",
        }
      );
      showToast(
        res?.detail || `${deletingOperator.full_name} akkaunti o‘chirildi`,
        "success"
      );
      setDeletingOperator(null);
      loadOperators();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "O‘chirishda xatolik",
        "error"
      );
    } finally {
      setBusy(false);
    }
  };

  const modalTitle = editing
    ? "Operatorni tahrirlash"
    : step === 1
    ? "Yangi operator — Telegram tasdiqlash"
    : step === 2
    ? "Yangi operator — OTP kodi"
    : "Yangi operator — Ma’lumotlar";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
            Operatorlar boshqaruvi
          </h1>
          <p className="text-sm text-zinc-500">
            Telegram OTP orqali operator qo‘shish, tahrirlash va aktiv/noaktiv qilish
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl border border-orange-500/45 bg-orange-500/15 px-4 py-2.5 text-sm font-semibold text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:border-orange-400/70 dark:hover:bg-orange-500/25"
        >
          <Plus className="h-4 w-4" />
          Operator qo‘shish
        </button>
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-zinc-500">Yuklanmoqda...</p>
      ) : operators.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-zinc-200 bg-white p-12 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <Headset className="mx-auto h-10 w-10 text-zinc-300" />
          <p className="mt-3 text-sm font-medium text-zinc-500">
            Hozircha operatorlar qo‘shilmagan.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {operators.map((op) => (
            <div
              key={op.id}
              className="flex flex-col justify-between rounded-3xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/40">
                      <Headset className="h-5 w-5 text-indigo-500" />
                    </div>
                    <div>
                      <p className="font-semibold text-zinc-900 dark:text-white">
                        {op.full_name}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {op.phone_number || "Tel yo‘q"}
                      </p>
                      {op.username && (
                        <p className="text-xs font-mono text-zinc-400">
                          Login: {op.username}
                        </p>
                      )}
                    </div>
                  </div>
                  <span
                    className={`mt-1 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      op.is_active
                        ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40"
                        : "bg-rose-50 text-rose-500 dark:bg-rose-950/40"
                    }`}
                  >
                    {op.is_active ? "Faol" : "Noaktiv"}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                  {op.telegram_username && (
                    <span className="rounded-lg bg-blue-50 px-2 py-0.5 text-blue-600 dark:bg-blue-950/40">
                      @{op.telegram_username}
                    </span>
                  )}
                  {op.assigned_region ? (
                    <span className="rounded-lg bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                      📍 {op.assigned_region}
                    </span>
                  ) : (
                    <span className="rounded-lg bg-amber-50 px-2 py-0.5 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                      Viloyat tanlanmagan
                    </span>
                  )}
                  <span className="rounded-lg bg-indigo-50 px-2 py-0.5 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-300">
                    Operator
                  </span>
                </div>
              </div>

              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(op)}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 py-2 text-xs font-semibold hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Tahrirlash
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleActive(op.id)}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold ${
                    op.is_active
                      ? "bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300"
                      : "bg-emerald-50 text-emerald-600 hover:bg-emerald-100 dark:bg-emerald-950/40"
                  }`}
                >
                  <Power className="h-3.5 w-3.5" />
                  {op.is_active ? "Nofaol" : "Yoqish"}
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingOperator(op)}
                  title="Operator akkauntini o‘chirish"
                  className="flex items-center justify-center gap-1 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={modalTitle}>
        {!editing && step === 1 && (
          <form onSubmit={handleSendCode} className="space-y-5">
            <div className="flex items-center gap-3 rounded-2xl bg-blue-50 p-4 dark:bg-blue-950/30">
              <MessageCircle className="h-5 w-5 shrink-0 text-blue-500" />
              <p className="text-xs text-blue-700 dark:text-blue-300">
                Operator avval <strong>Telegram botiga</strong> kirishi va{" "}
                <strong>/start</strong> bosishi kerak. Shundagina uning hisobi
                tizimda topiladi va kirish kodlari shu Telegramga yuboriladi.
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

        {!editing && step === 2 && (
          <form onSubmit={handleVerifyCode} className="space-y-5">
            <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 p-4 dark:bg-emerald-950/30">
              <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-500" />
              <p className="text-xs text-emerald-700 dark:text-emerald-300">
                <strong>@{telegramUsername.replace(/^@/, "")}</strong> ga 6 xonali
                kod yuborildi. Uni operator Telegramdan ko‘rib sizga aytadi.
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
                    className="h-12 w-full rounded-xl border border-zinc-200 bg-zinc-50 text-center text-lg font-bold dark:border-zinc-800 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-orange-400/50"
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
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-orange-500/45 bg-orange-500/15 py-3 text-sm font-semibold text-orange-600 backdrop-blur-md hover:border-orange-500/75 hover:bg-orange-500/25 disabled:opacity-60 dark:border-orange-400/40 dark:bg-orange-500/15 dark:text-orange-300"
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
                    Ushbu Telegram hisobi avval mijoz sifatida ro‘yxatdan o‘tgan — saqlanganda operator roliga o‘tkaziladi.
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
                {UZBEKISTAN_REGION_NAMES.map((region) => {
                  const takenBy = operators.find(
                    (op) =>
                      op.assigned_region === region &&
                      (!editing || op.id !== editing.id)
                  );
                  return (
                    <option
                      key={region}
                      value={region}
                      disabled={Boolean(takenBy)}
                    >
                      {region}
                      {takenBy ? ` (Band — ${takenBy.full_name})` : ""}
                    </option>
                  );
                })}
              </select>
              <p className="mt-1 text-[11px] text-zinc-400">
                Har bir viloyatga faqat 1 ta operator biriktiriladi. Band viloyatga
                yangi operator ochish uchun eskisini o‘chiring.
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
                placeholder="Masalan: operator1"
                className={INPUT_CLS}
              />
              <p className="mt-1 text-[11px] text-zinc-400">
                Operator shu login va parol bilan /operatormanagement/ orqali kiradi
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
              {editing ? "Saqlash" : "Operator yaratish"}
            </button>
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(deletingOperator)}
        onClose={() => !busy && setDeletingOperator(null)}
        title="Operator akkauntini o‘chirish"
      >
        {deletingOperator && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              Haqiqatan ham <strong>{deletingOperator.full_name}</strong> (
              {deletingOperator.phone_number || deletingOperator.username}) operator
              akkauntini o&lsquo;chirmoqchimisiz? Bu amalni ortga qaytarib bo&lsquo;lmaydi.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setDeletingOperator(null)}
                className="flex-1 rounded-xl border border-zinc-200 py-2.5 text-sm font-semibold text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Bekor qilish
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleDeleteOperator}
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
