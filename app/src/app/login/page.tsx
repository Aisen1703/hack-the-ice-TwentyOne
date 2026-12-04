"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Phone,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { PageShell } from "@/components/PageShell";
import { YakutskShieldLogo } from "@/components/YakutskShieldLogo";
import {
  esiaAuthorize,
  esiaCallback,
  moderatorLogin,
  smsRequest,
  smsVerify,
  type EsiaDemoProfileOut,
} from "@/lib/api";
import { formatUserError } from "@/lib/errors";
import { useApp } from "@/providers/AppProvider";
import { t, tf } from "@/lib/i18n";
import { PhoneInput } from "@/components/PhoneInput";
import { RU_PHONE_PREFIX, isCompleteRuPhone, normalizeRuPhone } from "@/lib/phone";

type LoginTab = "sms" | "esia" | "moderator";

// Gosuslugi profile number is typed as digits; the backend expects the full subject id.
const ESIA_OID_PREFIX = "urn:esia:sbj_id:";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

function DemoNote({ children }: { children: React.ReactNode }) {
  const { lang } = useApp();
  return (
    <div className="yak-demo space-y-2 p-3.5 text-sm sm:text-base">
      <span className="yak-badge border border-yak-border-blue bg-yak-surface text-yak-primary-dark">
        {t(lang, "demoBadge")}
      </span>
      <div>{children}</div>
    </div>
  );
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next") || "/profile";
  // Only same-site paths: never redirect to another origin after login.
  const nextUrl = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/profile";
  const { lang, setAuthSession, user, blockedNotice, clearBlockedNotice } = useApp();

  const [tab, setTab] = useState<LoginTab>("sms");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // SMS state
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState(RU_PHONE_PREFIX);
  const [smsCode, setSmsCode] = useState("");
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [maskedPhone, setMaskedPhone] = useState<string | null>(null);

  // Gosuslugi state
  const [esiaProfiles, setEsiaProfiles] = useState<EsiaDemoProfileOut[]>([]);
  const [esiaLoading, setEsiaLoading] = useState(false);
  const [customOid, setCustomOid] = useState("");
  const [customEsiaPhone, setCustomEsiaPhone] = useState(RU_PHONE_PREFIX);
  const [customEsiaName, setCustomEsiaName] = useState("");

  // Moderator state
  const [modUsername, setModUsername] = useState("admin");
  const [modPassword, setModPassword] = useState("");
  const [showModPassword, setShowModPassword] = useState(false);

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
        .catch((err) => setError(formatUserError(err, lang, "auth")))
        .finally(() => setEsiaLoading(false));
    }
  }, [tab, esiaProfiles.length, esiaLoading, lang]);

  async function run(action: () => Promise<void>) {
    setError(null);
    clearBlockedNotice();
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(formatUserError(err, lang, "auth"));
    } finally {
      setBusy(false);
    }
  }

  function requestSmsCode() {
    if (!isCompleteRuPhone(phone)) return setError(t(lang, "loginPhoneIncomplete"));
    run(async () => {
      const res = await smsRequest(normalizeRuPhone(phone));
      setDemoCode(res.demo_code);
      setMaskedPhone(res.masked_phone);
      setSmsCode(res.demo_code);
    });
  }

  function handleSmsRequest(e: React.FormEvent) {
    e.preventDefault();
    requestSmsCode();
  }

  function handleSmsVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!isCompleteRuPhone(phone)) return setError(t(lang, "loginPhoneIncomplete"));
    run(async () => {
      const res = await smsVerify(normalizeRuPhone(phone), smsCode, fullName);
      setAuthSession(res.access_token, res.user);
      router.push(nextUrl);
    });
  }

  function handleChangePhone() {
    setDemoCode(null);
    setSmsCode("");
    setError(null);
    requestAnimationFrame(() => {
      document.getElementById("login-sms-phone")?.focus();
    });
  }

  function handleEsiaProfileLogin(profile: EsiaDemoProfileOut) {
    run(async () => {
      const res = await esiaCallback({ code: profile.code, state: profile.state });
      setAuthSession(res.access_token, res.user);
      router.push(nextUrl);
    });
  }

  function handleCustomEsia(e: React.FormEvent) {
    e.preventDefault();
    if (!isCompleteRuPhone(customEsiaPhone)) return setError(t(lang, "loginPhoneIncomplete"));
    const raw = customOid.trim();
    run(async () => {
      const res = await esiaCallback({
        esia_oid: raw.startsWith(ESIA_OID_PREFIX) ? raw : `${ESIA_OID_PREFIX}${raw}`,
        phone: normalizeRuPhone(customEsiaPhone),
        full_name: customEsiaName.trim() || undefined,
      });
      setAuthSession(res.access_token, res.user);
      router.push(nextUrl);
    });
  }

  function handleModSubmit(u: string, p: string) {
    run(async () => {
      const res = await moderatorLogin(u, p);
      setAuthSession(res.access_token, res.user);
      router.push("/moderator");
    });
  }

  const tabs = [
    { id: "sms" as const, label: t(lang, "loginTabPhone"), icon: Phone },
    { id: "esia" as const, label: t(lang, "loginTabEsia"), icon: UserCheck },
    { id: "moderator" as const, label: t(lang, "navModerator"), icon: ShieldCheck },
  ];
  const label = "block space-y-1.5";
  const labelText = "text-base font-semibold text-yak-text";
  const smsStep2 = Boolean(demoCode);

  return (
    <div className="yak-card mx-auto max-w-xl space-y-6 p-5 shadow-yak-2 sm:p-8">
      <div className="flex items-start gap-3.5">
        <YakutskShieldLogo size={42} className="mt-0.5" />
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-bold leading-tight text-yak-text break-words sm:text-[1.75rem]">
            {t(lang, "loginTitle")}
          </h1>
          <p className="text-base text-yak-text-2 break-words">{t(lang, "loginSubtitle")}</p>
        </div>
      </div>

      {user && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-yak-success/40 bg-yak-success-bg p-3.5 text-base text-yak-success">
          <span className="flex items-center gap-2">
            <CheckCircle2 size={20} aria-hidden className="shrink-0" />
            <span className="break-words">
              {t(lang, "loginAlready")} <strong>{user.full_name}</strong> (
              <span className="tabular-nums">{user.masked_phone}</span>)
            </span>
          </span>
          <Link
            href={user.is_moderator ? "/moderator" : "/profile"}
            className="inline-flex min-h-12 items-center font-semibold text-yak-primary underline"
          >
            {t(lang, "loginGoCabinet")}
          </Link>
        </div>
      )}

      <div
        role="tablist"
        aria-label={t(lang, "loginTitle")}
        className="grid grid-cols-3 gap-1 rounded-xl border border-yak-border bg-yak-surface-soft p-1"
      >
        {tabs.map((item) => {
          const Icon = item.icon;
          const selected = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                setTab(item.id);
                setError(null);
              }}
              className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 py-2 text-xs font-semibold transition-colors sm:flex-row sm:gap-2 sm:text-sm ${
                selected
                  ? "bg-yak-surface text-yak-primary shadow-yak-1"
                  : "text-yak-text-2 hover:text-yak-text"
              }`}
            >
              <Icon size={18} aria-hidden className="shrink-0" />
              <span className="max-w-full text-center leading-tight break-words">{item.label}</span>
            </button>
          );
        })}
      </div>

      {(error || blockedNotice) && (
        <div
          role="alert"
          className="rounded-xl border border-yak-danger/40 bg-yak-danger-bg p-3.5 text-base font-medium text-yak-danger"
        >
          {error || blockedNotice}
        </div>
      )}

      {tab === "sms" && (
        <div className="space-y-4">
          <ol className="grid grid-cols-2 gap-2" aria-label={t(lang, "loginTabPhone")}>
            <li
              aria-current={!smsStep2 ? "step" : undefined}
              className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold sm:text-sm ${
                smsStep2
                  ? "border-yak-success/40 bg-yak-success-bg text-yak-success"
                  : "border-yak-primary bg-yak-primary text-white"
              }`}
            >
              {smsStep2 && <CheckCircle2 size={16} aria-hidden className="shrink-0" />}
              <span className="leading-tight break-words">{t(lang, "loginStep1Label")}</span>
            </li>
            <li
              aria-current={smsStep2 ? "step" : undefined}
              className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold sm:text-sm ${
                smsStep2
                  ? "border-yak-primary bg-yak-primary text-white"
                  : "border-yak-border bg-yak-surface-soft text-yak-text-2"
              }`}
            >
              <span className="leading-tight break-words">{t(lang, "loginStep2Label")}</span>
            </li>
          </ol>

          {!smsStep2 ? (
            <form onSubmit={handleSmsRequest} className="space-y-4">
              <label className={label}>
                <span className={labelText}>{t(lang, "loginName")}</span>
                <input
                  type="text"
                  autoComplete="name"
                  className="yak-field"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t(lang, "loginNamePlaceholder")}
                />
              </label>

              <label className={label}>
                <span className={labelText}>{t(lang, "loginPhone")}</span>
                <PhoneInput
                  id="login-sms-phone"
                  required
                  value={phone}
                  onValueChange={(nextPhone) => {
                    setPhone(nextPhone);
                    setDemoCode(null);
                    setSmsCode("");
                  }}
                />
              </label>

              <button type="submit" disabled={busy} className="yak-button yak-button--primary w-full text-lg">
                {busy ? t(lang, "loginChecking") : t(lang, "loginGetCode")}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSmsVerify} className="space-y-4">
              <div className="space-y-2.5 rounded-xl border border-yak-border bg-yak-surface-soft p-3.5">
                <p className="text-sm font-semibold tabular-nums text-yak-text sm:text-base">
                  {tf(lang, "loginSmsSentTo", { phone: maskedPhone || phone })}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleChangePhone}
                    className="yak-button yak-button--ghost min-h-12 px-3 text-sm"
                  >
                    {t(lang, "loginSmsChangePhone")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={requestSmsCode}
                    className="yak-button yak-button--secondary min-h-12 px-3 text-sm"
                  >
                    <RotateCcw size={15} aria-hidden />
                    <span>{t(lang, "loginSmsResendCode")}</span>
                  </button>
                </div>
              </div>

              <DemoNote>
                {tf(lang, "loginDemoCode", { phone: maskedPhone ?? "" })}{" "}
                <strong className="text-lg tracking-widest tabular-nums">{demoCode}</strong>
              </DemoNote>

              <label className={label}>
                <span className={labelText}>{t(lang, "loginSmsCode")}</span>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  className="yak-field tabular-nums"
                  value={smsCode}
                  onChange={(e) => setSmsCode(e.target.value)}
                  placeholder={t(lang, "loginSmsCodePlaceholder")}
                />
              </label>

              <button type="submit" disabled={busy} className="yak-button yak-button--primary w-full text-lg">
                {busy ? t(lang, "loginChecking") : t(lang, "loginVerify")}
              </button>
            </form>
          )}
        </div>
      )}

      {tab === "esia" && (
        <div className="space-y-4">
          <div className="yak-demo flex items-start gap-2.5 p-3.5 text-sm text-yak-text sm:text-base">
            <ShieldCheck size={20} aria-hidden className="mt-0.5 shrink-0 text-yak-primary" />
            <span>{t(lang, "loginEsiaInfo")}</span>
          </div>

          {esiaLoading ? (
            <div className="space-y-2.5">
              <div className="yak-skeleton h-[88px]" />
              <div className="yak-skeleton h-[88px]" />
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-base font-semibold text-yak-text">{t(lang, "loginEsiaChoose")}</p>
              {esiaProfiles.map((p) => (
                <button
                  key={p.esia_oid}
                  type="button"
                  disabled={busy}
                  onClick={() => handleEsiaProfileLogin(p)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-yak-border bg-yak-surface p-3.5 text-left transition hover:border-yak-primary hover:bg-yak-primary-50 sm:p-4"
                >
                  <span className="flex min-w-0 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-yak-border-blue bg-yak-primary-50 text-sm font-bold text-yak-primary"
                    >
                      {getInitials(p.full_name)}
                    </span>
                    <span className="min-w-0 space-y-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-yak-text break-words">{p.full_name}</span>
                        <span className="yak-badge bg-yak-success-bg text-yak-success text-xs">
                          <CheckCircle2 size={13} aria-hidden className="shrink-0" />
                          <span>{t(lang, "loginEsiaVerifiedLabel")}</span>
                        </span>
                      </span>
                      <span className="block text-sm tabular-nums text-yak-text-2">{p.masked_phone}</span>
                      <span className="block text-sm text-yak-text-2 break-words">{p.description}</span>
                    </span>
                  </span>
                  <span className="yak-button yak-button--secondary min-h-12 shrink-0 px-3.5 text-sm sm:px-4">
                    {t(lang, "loginEsiaSelectBtn")}
                  </span>
                </button>
              ))}
            </div>
          )}

          <details className="border-t border-yak-border pt-3">
            <summary className="flex min-h-12 cursor-pointer items-center gap-2 text-base font-semibold text-yak-primary">
              <span className="yak-badge border border-yak-border-blue bg-yak-primary-50 text-yak-primary-dark">
                {t(lang, "demoBadge")}
              </span>
              <span className="break-words">{t(lang, "loginEsiaManual")}</span>
            </summary>
            <form onSubmit={handleCustomEsia} className="yak-demo mt-3 space-y-3 p-3.5">
              <input
                type="text"
                required
                inputMode="numeric"
                className="yak-field tabular-nums"
                value={customOid}
                onChange={(e) => setCustomOid(e.target.value)}
                placeholder={t(lang, "loginEsiaNumber")}
                aria-label={t(lang, "loginEsiaNumber")}
              />
              <PhoneInput
                required
                className="yak-field"
                value={customEsiaPhone}
                onValueChange={setCustomEsiaPhone}
              />
              <input
                type="text"
                className="yak-field"
                value={customEsiaName}
                onChange={(e) => setCustomEsiaName(e.target.value)}
                placeholder={t(lang, "loginNameShort")}
                aria-label={t(lang, "loginNameShort")}
              />
              <button type="submit" disabled={busy} className="yak-button yak-button--secondary w-full">
                {t(lang, "loginEsiaEnter")}
              </button>
            </form>
          </details>
        </div>
      )}

      {tab === "moderator" && (
        <div className="space-y-4">
          <p className="text-sm text-yak-text-2 sm:text-base">{t(lang, "loginModSubtitle")}</p>

          <DemoNote>
            <p>{t(lang, "loginModDemo")}</p>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleModSubmit("admin", "yakutsk2026")}
              className="yak-button yak-button--secondary mt-2 w-full"
            >
              <Sparkles size={18} aria-hidden />
              <span>{t(lang, "loginModDemoButton")}</span>
            </button>
          </DemoNote>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleModSubmit(modUsername, modPassword);
            }}
            className="space-y-3 border-t border-yak-border pt-4"
          >
            <label className={label}>
              <span className={labelText}>{t(lang, "loginModUser")}</span>
              <input
                type="text"
                required
                autoComplete="username"
                className="yak-field"
                value={modUsername}
                onChange={(e) => setModUsername(e.target.value)}
              />
            </label>
            <label className={label}>
              <span className={labelText}>{t(lang, "loginModPassword")}</span>
              <div className="relative">
                <input
                  type={showModPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  className="yak-field pr-14"
                  value={modPassword}
                  onChange={(e) => setModPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowModPassword((v) => !v)}
                  aria-label={t(lang, showModPassword ? "loginPasswordHideAria" : "loginPasswordShowAria")}
                  aria-pressed={showModPassword}
                  className="absolute right-0 top-1/2 flex min-h-12 min-w-12 -translate-y-1/2 items-center justify-center rounded-lg text-yak-text-2 hover:text-yak-text"
                >
                  {showModPassword ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
                </button>
              </div>
            </label>
            <button type="submit" disabled={busy} className="yak-button yak-button--primary w-full">
              {t(lang, "loginModSubmit")}
            </button>
          </form>
        </div>
      )}

      <div className="flex items-center justify-center gap-2 border-t border-yak-border pt-4 text-center text-xs text-yak-text-2 sm:text-sm">
        <Lock size={15} aria-hidden className="shrink-0 text-yak-primary" />
        <span className="break-words">{t(lang, "loginTrustFooter")}</span>
      </div>
    </div>
  );
}

function LoginFallback() {
  return <div className="yak-skeleton mx-auto h-[480px] max-w-xl" />;
}

export default function LoginPage() {
  return (
    <PageShell>
      <div className="flex min-h-full flex-col justify-between">
        <div>
          <div aria-hidden="true" data-decorative-media="true" className="yak-wave-ornament" />
          <div className="relative z-10 mx-auto -mt-4 max-w-2xl px-4 pb-10 sm:-mt-5 sm:px-8">
            <Suspense fallback={<LoginFallback />}>
              <LoginContent />
            </Suspense>
          </div>
        </div>
        <div aria-hidden="true" data-decorative-media="true" className="yak-wave-ornament mt-4" />
      </div>
    </PageShell>
  );
}
