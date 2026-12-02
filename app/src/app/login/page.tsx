"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Phone, ShieldCheck, Sparkles, UserCheck } from "lucide-react";
import { PageShell } from "@/components/PageShell";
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

function DemoNote({ children }: { children: React.ReactNode }) {
  const { lang } = useApp();
  return (
    <div className="yak-demo space-y-2 p-3 text-base">
      <span className="yak-badge bg-yak-warning text-white">{t(lang, "demoBadge")}</span>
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

  function handleSmsRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!isCompleteRuPhone(phone)) return setError(t(lang, "loginPhoneIncomplete"));
    run(async () => {
      const res = await smsRequest(normalizeRuPhone(phone));
      setDemoCode(res.demo_code);
      setMaskedPhone(res.masked_phone);
      setSmsCode(res.demo_code);
    });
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

  return (
    <div className="yak-container py-8 sm:py-12">
      <div className="yak-card mx-auto max-w-xl space-y-6 p-5 sm:p-8">
        <div className="space-y-2">
          <h1 className="text-[1.75rem] font-bold leading-9 text-yak-text break-words">{t(lang, "loginTitle")}</h1>
          <p className="text-lg text-yak-text-2">{t(lang, "loginSubtitle")}</p>
        </div>

        {user && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-yak-success/40 bg-yak-success-bg p-3 text-base text-yak-success">
            <span className="flex items-center gap-2">
              <CheckCircle2 size={20} aria-hidden className="shrink-0" />
              <span>
                {t(lang, "loginAlready")} <strong>{user.full_name}</strong> ({user.masked_phone})
              </span>
            </span>
            <Link href={user.is_moderator ? "/moderator" : "/profile"} className="font-semibold text-yak-primary underline">
              {t(lang, "loginGoCabinet")}
            </Link>
          </div>
        )}

        <div role="tablist" aria-label={t(lang, "loginTitle")} className="grid grid-cols-3 gap-1 rounded-xl bg-yak-bg p-1">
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
                className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-sm font-semibold transition-colors sm:flex-row sm:gap-2 sm:text-base ${
                  selected ? "bg-yak-surface text-yak-primary shadow-yak-1" : "text-yak-text-2 hover:text-yak-text"
                }`}
              >
                <Icon size={18} aria-hidden className="shrink-0" />
                <span className="max-w-full text-center leading-tight break-words">{item.label}</span>
              </button>
            );
          })}
        </div>

        {(error || blockedNotice) && (
          <div role="alert" className="rounded-lg border border-yak-danger/40 bg-yak-danger-bg p-3 text-base font-medium text-yak-danger">
            {error || blockedNotice}
          </div>
        )}

        {tab === "sms" && (
          <form onSubmit={demoCode ? handleSmsVerify : handleSmsRequest} className="space-y-4">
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
                <DemoNote>
                  {tf(lang, "loginDemoCode", { phone: maskedPhone ?? "" })}{" "}
                  <strong className="text-lg tracking-widest">{demoCode}</strong>
                </DemoNote>
                <label className={label}>
                  <span className={labelText}>{t(lang, "loginSmsCode")}</span>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    className="yak-field"
                    value={smsCode}
                    onChange={(e) => setSmsCode(e.target.value)}
                    placeholder={t(lang, "loginSmsCodePlaceholder")}
                  />
                </label>
              </div>
            )}

            <button type="submit" disabled={busy} className="yak-button yak-button--primary w-full text-lg">
              {busy ? t(lang, "loginChecking") : demoCode ? t(lang, "loginVerify") : t(lang, "loginGetCode")}
            </button>
          </form>
        )}

        {tab === "esia" && (
          <div className="space-y-4">
            <p className="flex items-start gap-2 rounded-lg bg-yak-primary-50 p-3 text-base text-yak-primary-dark">
              <ShieldCheck size={20} aria-hidden className="mt-0.5 shrink-0" />
              <span>{t(lang, "loginEsiaInfo")}</span>
            </p>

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
                    className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 rounded-xl border border-yak-border bg-yak-surface p-4 text-left transition hover:border-yak-primary hover:bg-yak-primary-50"
                  >
                    <span className="min-w-0 space-y-0.5">
                      <span className="flex items-center gap-1.5 font-bold text-yak-text">
                        <CheckCircle2 size={18} aria-hidden className="shrink-0 text-yak-success" />
                        <span className="break-words">{p.full_name}</span>
                      </span>
                      <span className="block text-sm text-yak-text-2">{p.masked_phone}</span>
                      <span className="block text-sm text-yak-text-2">{p.description}</span>
                    </span>
                    <span className="yak-button yak-button--primary min-h-10 px-4 text-base">{t(lang, "loginEsiaEnter")}</span>
                  </button>
                ))}
              </div>
            )}

            <details className="border-t border-yak-border pt-3">
              <summary className="flex min-h-12 cursor-pointer items-center gap-2 text-base font-semibold text-yak-primary">
                <span className="yak-badge bg-yak-warning text-white">{t(lang, "demoBadge")}</span>
                <span>{t(lang, "loginEsiaManual")}</span>
              </summary>
              <form onSubmit={handleCustomEsia} className="yak-demo mt-3 space-y-3 p-3">
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  className="yak-field"
                  value={customOid}
                  onChange={(e) => setCustomOid(e.target.value)}
                  placeholder={t(lang, "loginEsiaNumber")}
                  aria-label={t(lang, "loginEsiaNumber")}
                />
                <PhoneInput required className="yak-field" value={customEsiaPhone} onValueChange={setCustomEsiaPhone} />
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
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  className="yak-field"
                  value={modPassword}
                  onChange={(e) => setModPassword(e.target.value)}
                />
              </label>
              <button type="submit" disabled={busy} className="yak-button yak-button--primary w-full">
                {t(lang, "loginModSubmit")}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

function LoginFallback() {
  return (
    <div className="yak-container py-12">
      <div className="yak-skeleton mx-auto h-[480px] max-w-xl" />
    </div>
  );
}

export default function LoginPage() {
  return (
    <PageShell>
      <Suspense fallback={<LoginFallback />}>
        <LoginContent />
      </Suspense>
    </PageShell>
  );
}
