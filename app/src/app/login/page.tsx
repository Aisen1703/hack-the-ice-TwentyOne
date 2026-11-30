"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Phone, ShieldCheck, Sparkles, UserCheck } from "lucide-react";
import { PageShell } from "@/components/PageShell";
import {
  ApiError,
  esiaAuthorize,
  esiaCallback,
  moderatorLogin,
  smsRequest,
  smsVerify,
  type EsiaDemoProfileOut,
} from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { t } from "@/lib/i18n";
import { PhoneInput } from "@/components/PhoneInput";
import { RU_PHONE_PREFIX, isCompleteRuPhone, normalizeRuPhone } from "@/lib/phone";

type LoginTab = "sms" | "esia" | "moderator";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next") || "/profile";
  const { lang, setAuthSession, user } = useApp();

  const [tab, setTab] = useState<LoginTab>("sms");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // SMS state
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState(RU_PHONE_PREFIX);
  const [smsCode, setSmsCode] = useState("");
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [maskedPhone, setMaskedPhone] = useState<string | null>(null);

  // ESIA OAuth2 Mock state
  const [esiaProfiles, setEsiaProfiles] = useState<EsiaDemoProfileOut[]>([]);
  const [esiaLoading, setEsiaLoading] = useState(false);
  const [customOid, setCustomOid] = useState("");
  const [customEsiaPhone, setCustomEsiaPhone] = useState(RU_PHONE_PREFIX);
  const [customEsiaName, setCustomEsiaName] = useState("");

  // Moderator state
  const [modUsername, setModUsername] = useState("admin");
  const [modPassword, setModPassword] = useState("");

  useEffect(() => {
    const qTab = searchParams.get("tab");
    if (qTab === "esia" || qTab === "moderator" || qTab === "sms") {
      setTab(qTab);
    }
  }, [searchParams]);

  useEffect(() => {
    if (tab === "esia" && esiaProfiles.length === 0 && !esiaLoading) {
      setEsiaLoading(true);
      esiaAuthorize()
        .then((res) => setEsiaProfiles(res.profiles))
        .catch((err) =>
          setError(err instanceof Error ? err.message : "Не удалось загрузить профили ЕСИА")
        )
        .finally(() => setEsiaLoading(false));
    }
  }, [tab, esiaProfiles.length, esiaLoading]);

  async function handleSmsRequest(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isCompleteRuPhone(phone)) {
      setError("Введите номер телефона полностью: 10 цифр после +7");
      return;
    }
    setBusy(true);
    try {
      const res = await smsRequest(normalizeRuPhone(phone));
      setDemoCode(res.demo_code);
      setMaskedPhone(res.masked_phone);
      setSmsCode(res.demo_code);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Ошибка отправки SMS-кода");
    } finally {
      setBusy(false);
    }
  }

  async function handleSmsVerify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isCompleteRuPhone(phone)) {
      setError("Введите номер телефона полностью: 10 цифр после +7");
      return;
    }
    setBusy(true);
    try {
      const res = await smsVerify(normalizeRuPhone(phone), smsCode, fullName);
      setAuthSession(res.access_token, res.user);
      router.push(nextUrl);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Неверный код подтверждения");
    } finally {
      setBusy(false);
    }
  }

  async function handleEsiaProfileLogin(profile: EsiaDemoProfileOut) {
    setError(null);
    setBusy(true);
    try {
      const res = await esiaCallback({
        code: profile.code,
        state: profile.state,
      });
      setAuthSession(res.access_token, res.user);
      router.push(nextUrl);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Ошибка входа через ЕСИА");
    } finally {
      setBusy(false);
    }
  }

  async function handleCustomEsia(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isCompleteRuPhone(customEsiaPhone)) {
      setError("Введите номер телефона полностью: 10 цифр после +7");
      return;
    }
    setBusy(true);
    try {
      const res = await esiaCallback({
        esia_oid: customOid.trim(),
        phone: normalizeRuPhone(customEsiaPhone),
        full_name: customEsiaName.trim() || undefined,
      });
      setAuthSession(res.access_token, res.user);
      router.push(nextUrl);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Ошибка входа через ЕСИА");
    } finally {
      setBusy(false);
    }
  }

  async function handleModSubmit(u: string, p: string) {
    setError(null);
    setBusy(true);
    try {
      const res = await moderatorLogin(u, p);
      setAuthSession(res.access_token, res.user);
      router.push("/moderator");
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Неверный логин или пароль модератора");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="yak-container py-10">
      <div className="yak-card mx-auto max-w-2xl space-y-5 p-6 sm:p-8">
        <div>
          <h1 className="text-2xl font-bold text-[#111827]">{t(lang, "loginTitle")}</h1>
          <p className="text-sm text-[#4B5563] mt-1">
            {lang === "sah"
              ? "Төлөпүөнүнэн (SMS), ЕСИА (Госуслуги) эбэтэр модератор быһыытынан киириҥ."
              : "Подтвердите личность по телефону (SMS) или через Госуслуги (Mock ЕСИА OAuth2 без СНИЛС)."}
          </p>
        </div>

        {user && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-sm text-emerald-950 flex flex-wrap items-center justify-between gap-2">
            <span>
              Вы уже вошли как <strong>{user.full_name}</strong> ({user.masked_phone}).
            </span>
            <button
              type="button"
              onClick={() => router.push(user.is_moderator ? "/moderator" : "/profile")}
              className="text-[#0052CC] font-semibold underline cursor-pointer"
            >
              Перейти в кабинет
            </button>
          </div>
        )}

        {/* Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {[
            { id: "sms" as const, label: "По телефону (SMS)", icon: Phone },
            { id: "esia" as const, label: "Госуслуги (ЕСИА)", icon: UserCheck },
            { id: "moderator" as const, label: "Модератор", icon: ShieldCheck },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError(null);
                }}
                className={`yak-button gap-2 border text-sm ${
                  tab === item.id
                    ? "bg-[#0052CC] text-white border-[#0052CC]"
                    : "bg-white text-[#1F2937] border-[#D1D5DB] hover:bg-[#F3F4F6]"
                }`}
              >
                <Icon size={16} aria-hidden />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-red-50 border border-red-300 text-red-900 text-sm font-medium"
          >
            {error}
          </div>
        )}

        {/* TAB 1: SMS */}
        {tab === "sms" && (
          <form onSubmit={demoCode ? handleSmsVerify : handleSmsRequest} className="space-y-4">
            <label className="block space-y-1">
              <span className="text-sm font-semibold">Имя и фамилия (необязательно)</span>
              <input
                type="text"
                className="yak-field"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Например, Айтал Иванов"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">Номер телефона</span>
              <PhoneInput
                required
                value={phone}
                onValueChange={(nextPhone) => {
                  setPhone(nextPhone);
                  setDemoCode(null);
                  setSmsCode("");
                }}
              />
            </label>

            {demoCode && (
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-[#EBF3FF] border border-[#0052CC]/30 text-sm text-[#003D99]">
                  Код для {maskedPhone} (демо-режим):{" "}
                  <strong className="text-base tracking-widest">{demoCode}</strong>
                </div>
                <label className="block space-y-1">
                  <span className="text-sm font-semibold">Код из SMS</span>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    className="yak-field"
                    value={smsCode}
                    onChange={(e) => setSmsCode(e.target.value)}
                    placeholder="4 цифры"
                  />
                </label>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="yak-button w-full bg-[#0052CC] text-white hover:bg-[#0043A8]"
            >
              {busy
                ? "Проверка..."
                : demoCode
                ? "Подтвердить код и войти"
                : "Получить SMS-код"}
            </button>
          </form>
        )}

        {/* TAB 2: ESIA OAuth2 Mock */}
        {tab === "esia" && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[#EBF3FF] border border-[#0052CC]/30 text-sm text-[#003D99]">
              <strong>Mock ЕСИА OAuth2 (152-ФЗ):</strong> СНИЛС не запрашивается. В БД
              сохраняется только верифицированный идентификатор{" "}
              <code className="font-mono">esia_oid</code> (<code>urn:esia:sbj_id</code>) и
              номер телефона.
            </div>

            {esiaLoading ? (
              <p className="text-sm text-[#4B5563]">{t(lang, "loading")}</p>
            ) : (
              <div className="space-y-2.5">
                <div className="text-sm font-semibold text-[#111827]">
                  Выберите подтверждённый профиль гражданина:
                </div>
                {esiaProfiles.map((p) => (
                  <button
                    key={p.esia_oid}
                    type="button"
                    disabled={busy}
                    onClick={() => handleEsiaProfileLogin(p)}
                    className="w-full text-left p-4 rounded-xl border border-[#D1D5DB] bg-white hover:border-[#0052CC] hover:bg-[#F5F9FF] transition cursor-pointer flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="font-bold text-[#111827] flex items-center gap-1.5">
                        <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                        <span>{p.full_name}</span>
                      </div>
                      <div className="text-xs text-[#4B5563]">
                        {p.masked_phone} · <code className="font-mono">{p.esia_oid}</code>
                      </div>
                      <div className="text-xs text-[#6B7280]">{p.description}</div>
                    </div>
                    <span className="px-3 py-1.5 rounded-lg bg-[#0052CC] text-white text-xs font-semibold">
                      Войти через ЕСИА
                    </span>
                  </button>
                ))}
              </div>
            )}

            <details className="pt-2 border-t border-[#E5E7EB]">
              <summary className="text-xs font-semibold text-[#0052CC] cursor-pointer">
                Ручной вход по esia_oid + телефону (для проверки антинакрутки со 2-го телефона)
              </summary>
              <form onSubmit={handleCustomEsia} className="space-y-3 mt-3">
                <input
                  type="text"
                  required
                  className="yak-field text-sm"
                  value={customOid}
                  onChange={(e) => setCustomOid(e.target.value)}
                  placeholder="urn:esia:sbj_id:1000001001"
                />
                <PhoneInput
                  required
                  className="yak-field text-sm"
                  value={customEsiaPhone}
                  onValueChange={setCustomEsiaPhone}
                />
                <input
                  type="text"
                  className="yak-field text-sm"
                  value={customEsiaName}
                  onChange={(e) => setCustomEsiaName(e.target.value)}
                  placeholder="Имя (необязательно)"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="yak-button w-full border border-[#0052CC] text-[#0052CC]"
                >
                  Войти с указанным esia_oid
                </button>
              </form>
            </details>
          </div>
        )}

        {/* TAB 3: Moderator */}
        {tab === "moderator" && (
          <div className="space-y-4">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleModSubmit("admin", "yakutsk2026")}
              className="yak-button w-full bg-[#EBF3FF] border-2 border-[#0052CC] text-[#0052CC] gap-2"
            >
              <Sparkles size={18} aria-hidden />
              <span>Быстрый демо-вход модератора (admin / yakutsk2026)</span>
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleModSubmit(modUsername, modPassword);
              }}
              className="space-y-3 pt-3 border-t border-[#E5E7EB]"
            >
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Логин</span>
                <input
                  type="text"
                  required
                  className="yak-field"
                  value={modUsername}
                  onChange={(e) => setModUsername(e.target.value)}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Пароль</span>
                <input
                  type="password"
                  required
                  className="yak-field"
                  value={modPassword}
                  onChange={(e) => setModPassword(e.target.value)}
                  placeholder="yakutsk2026"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="yak-button w-full bg-[#0052CC] text-white hover:bg-[#0043A8]"
              >
                Войти в панель модератора
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <PageShell>
      <Suspense fallback={<div className="yak-container py-10">Загрузка...</div>}>
        <LoginContent />
      </Suspense>
    </PageShell>
  );
}
