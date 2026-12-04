"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Copy,
  GitMerge,
  Lightbulb,
  LogOut,
  MapPin,
  Phone,
  ReceiptText,
  Sparkles,
  Vote,
} from "lucide-react";
import { DecisionNoticeBanner } from "@/components/DecisionNoticeBanner";
import { IdeaDetailDialog } from "@/components/IdeaDetailDialog";
import { PageShell, useOpenProposeModal } from "@/components/PageShell";
import { StateNotice } from "@/components/StateNotice";
import { StatusBadge } from "@/components/StatusBadge";
import { fetchCabinet, fetchDistricts, type CabinetOut, type DistrictOut } from "@/lib/api";
import { formatUserError, isBlockedError } from "@/lib/errors";
import { useApp } from "@/providers/AppProvider";
import { categoryLabel, pickLang, t, tf, type DictKey } from "@/lib/i18n";
import { copyTextToClipboard } from "@/lib/utils";
import { formatYakutskDate } from "@/lib/voting-dates";

// Same wording as the /rating legend: +10 / +2 / +25 / +50.
const EVENT_LABELS: Record<string, DictKey> = {
  idea_approved: "ratingPts10",
  vote_cast: "ratingPts2",
  idea_planned: "ratingPts25",
  idea_completed: "ratingPts50",
};

type Tab = "ideas" | "votes" | "points";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export default function ProfilePage() {
  const {
    lang,
    user,
    authReady,
    myDistrictId,
    setMyDistrictId,
    logout,
    blockedNotice,
    notifyBlockedSession,
  } = useApp();
  const openPropose = useOpenProposeModal();
  const [cabinet, setCabinet] = useState<CabinetOut | null>(null);
  const [districts, setDistricts] = useState<DistrictOut[]>([]);
  const [districtSaved, setDistrictSaved] = useState(false);
  const [districtError, setDistrictError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("ideas");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [selectedIdeaId, setSelectedIdeaId] = useState<number | null>(null);

  useEffect(() => {
    fetchDistricts().then(setDistricts).catch(() => {});
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchCabinet()
      .then((data) => {
        setCabinet(data);
      })
      .catch((err) => {
        if (isBlockedError(err)) {
          notifyBlockedSession(err);
          return;
        }
        setError(err);
      })
      .finally(() => setLoading(false));
  }, [notifyBlockedSession]);

  useEffect(() => {
    if (authReady && user) load();
  }, [authReady, user, load]);

  async function handleDistrictChange(val: string) {
    setDistrictSaved(false);
    setDistrictError(null);
    try {
      await setMyDistrictId(val === "all" ? null : Number(val));
      setDistrictSaved(true);
    } catch (err) {
      if (isBlockedError(err)) {
        notifyBlockedSession(err);
        return;
      }
      setDistrictError(formatUserError(err, lang));
    }
  }

  async function handleCopyReceipt(code: string) {
    const ok = await copyTextToClipboard(code);
    if (ok) {
      setCopiedCode(code);
      setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? null : prev));
      }, 2500);
    }
  }

  const ideasCount = cabinet?.my_ideas.length ?? 0;
  const votesCount = cabinet?.my_votes.length ?? 0;
  const pointsCount = cabinet?.user.points ?? user?.points ?? 0;
  const pointEventsCount = cabinet?.point_events.length ?? 0;

  const tabs: { id: Tab; label: string; count: number; icon: React.ComponentType<{ size?: number; className?: string }> }[] = [
    { id: "ideas", label: t(lang, "profileKpiIdeas"), count: ideasCount, icon: Lightbulb },
    { id: "votes", label: t(lang, "profileKpiReceipts"), count: votesCount, icon: ReceiptText },
    { id: "points", label: t(lang, "profileKpiPoints"), count: pointEventsCount, icon: Award },
  ];

  const activeUser = cabinet?.user ?? user;
  const esia = activeUser?.is_esia_verified;
  const currentDistrict = districts.find((d) => d.id === myDistrictId);
  const currentDistrictName = currentDistrict
    ? pickLang(lang, currentDistrict.label, currentDistrict.label_sah)
    : t(lang, "profileDistrictNotSet");

  return (
    <PageShell>
      <div className="flex min-h-full flex-col justify-between">
        <div>
          <div aria-hidden="true" data-decorative-media="true" className="yak-wave-ornament" />

          <div className="relative z-10 mx-auto -mt-4 max-w-5xl space-y-6 px-4 pb-10 sm:-mt-5 sm:px-8">
            {!authReady ? (
              <div className="space-y-4">
                <div className="yak-skeleton h-[150px]" />
                <div className="yak-skeleton h-[96px]" />
              </div>
            ) : !user ? (
              <div className="yak-card mx-auto max-w-xl space-y-4 p-6 text-center shadow-yak-2 sm:p-8">
                <h1 className="text-2xl font-bold text-yak-text">{t(lang, "profileTitle")}</h1>
                {blockedNotice && (
                  <div
                    role="alert"
                    className="rounded-xl border border-yak-danger/40 bg-yak-danger-bg p-3.5 text-base font-medium text-yak-danger"
                  >
                    {blockedNotice}
                  </div>
                )}
                <p className="text-base text-yak-text-2">{t(lang, "profileLoginText")}</p>
                <Link href="/login?next=/profile" className="yak-button yak-button--primary">
                  {t(lang, "navLogin")}
                </Link>
              </div>
            ) : (
              <>
                {/* Identity card */}
                <section className="yak-card flex flex-col gap-4 p-5 shadow-yak-1 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                  <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
                    <div
                      aria-hidden="true"
                      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-yak-border-blue bg-yak-primary-50 text-lg font-bold text-yak-primary"
                    >
                      {getInitials(activeUser?.full_name || user.full_name)}
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-yak-text-2">
                        {t(lang, "profileTitle")}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <h1 className="min-w-0 text-xl font-bold text-yak-text break-words sm:text-2xl">
                          {activeUser?.full_name || user.full_name}
                        </h1>
                        {esia ? (
                          <span className="yak-badge bg-yak-success-bg text-yak-success">
                            <CheckCircle2 size={14} aria-hidden />
                            <span>{t(lang, "esiaVerified")}</span>
                          </span>
                        ) : (
                          <span className="yak-chip gap-1">
                            <Phone size={14} aria-hidden />
                            <span>{t(lang, "profilePhoneLogin")}</span>
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-yak-text-2">
                        <span className="tabular-nums">
                          {tf(lang, "profilePhone", {
                            phone: activeUser?.masked_phone || user.masked_phone,
                          })}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={14} aria-hidden className="shrink-0 text-yak-primary" />
                          <span className="break-words">{currentDistrictName}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">
                    <Link href="/rating" className="yak-button yak-button--secondary min-h-12 text-sm">
                      <Award size={18} aria-hidden />
                      <span>{t(lang, "navRating")}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={logout}
                      className="yak-button yak-button--ghost min-h-12 text-sm"
                    >
                      <LogOut size={18} aria-hidden />
                      <span>{t(lang, "navLogout")}</span>
                    </button>
                  </div>
                </section>

                {/* 3 KPI summary cards */}
                <section
                  className="grid grid-cols-3 gap-2.5 sm:gap-5"
                  aria-label={t(lang, "profileTitle")}
                >
                  {[
                    { value: pointsCount, label: t(lang, "profileKpiPoints") },
                    { value: ideasCount, label: t(lang, "profileKpiIdeas") },
                    { value: votesCount, label: t(lang, "profileKpiReceipts") },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="space-y-1 rounded-xl border border-yak-border bg-yak-surface p-3.5 shadow-yak-1 sm:p-5"
                    >
                      <p className="text-2xl font-bold leading-none tabular-nums text-yak-primary sm:text-3xl">
                        {loading ? "…" : stat.value.toLocaleString("ru-RU")}
                      </p>
                      <p className="text-xs font-medium text-yak-text-2 break-words sm:text-sm">
                        {stat.label}
                      </p>
                    </div>
                  ))}
                </section>

                {/* Decisions notice banner */}
                {cabinet && (
                  <DecisionNoticeBanner
                    ideas={cabinet.my_ideas}
                    onOpenIdea={setSelectedIdeaId}
                    onMarkedSeen={load}
                  />
                )}

                {/* Primary Yakutsk district preference */}
                <section className="yak-card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <label
                      htmlFor="profile-my-district"
                      className="inline-flex items-center gap-2 text-base font-bold text-yak-text"
                    >
                      <MapPin size={18} aria-hidden className="shrink-0 text-yak-primary" />
                      <span>{t(lang, "myDistrictLabel")}</span>
                    </label>
                    <p className="text-sm text-yak-text-2 break-words">{t(lang, "myDistrictHint")}</p>
                  </div>
                  <div className="flex w-full flex-col gap-2 sm:w-80 sm:shrink-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        id="profile-my-district"
                        className="yak-field min-h-12 flex-1 text-base"
                        value={myDistrictId === null ? "all" : String(myDistrictId)}
                        onChange={(e) => {
                          void handleDistrictChange(e.target.value);
                        }}
                      >
                        <option value="all">{t(lang, "myDistrictAllOption")}</option>
                        {districts.map((d) => (
                          <option key={d.id} value={d.id}>
                            {pickLang(lang, d.label, d.label_sah)}
                          </option>
                        ))}
                      </select>
                      {districtSaved && (
                        <span
                          role="status"
                          aria-live="polite"
                          className="yak-badge bg-yak-success-bg px-3 py-1.5 text-sm text-yak-success"
                        >
                          <CheckCircle2 size={15} aria-hidden />
                          <span>{t(lang, "profileDistrictSavedPill")}</span>
                        </span>
                      )}
                    </div>
                    {districtError && (
                      <p role="alert" className="text-sm font-semibold text-yak-danger">
                        {districtError}
                      </p>
                    )}
                  </div>
                </section>

                {/* Segmented Tabs */}
                <div
                  role="tablist"
                  aria-label={t(lang, "profileTitle")}
                  className="yak-tabs-scroll rounded-xl border border-yak-border bg-yak-surface-soft p-1.5"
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
                        onClick={() => setTab(item.id)}
                        className={`flex min-h-12 flex-1 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3.5 text-sm font-semibold transition-colors ${
                          selected
                            ? "bg-yak-surface text-yak-primary shadow-yak-1"
                            : "text-yak-text-2 hover:text-yak-text"
                        }`}
                      >
                        <Icon size={17} aria-hidden className="shrink-0" />
                        <span>{item.label}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                            selected
                              ? "border border-yak-border-blue bg-yak-primary-50 text-yak-primary"
                              : "bg-yak-surface text-yak-text-2"
                          }`}
                        >
                          {item.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {loading ? (
                  <div className="space-y-3">
                    <div className="yak-skeleton h-[140px]" />
                    <div className="yak-skeleton h-[140px]" />
                  </div>
                ) : error ? (
                  <StateNotice
                    variant="error"
                    title={t(lang, "stateErrorTitle")}
                    text={formatUserError(error, lang)}
                    action={
                      <button type="button" onClick={load} className="yak-button yak-button--primary">
                        {t(lang, "stateRetry")}
                      </button>
                    }
                  />
                ) : (
                  <>
                    {tab === "ideas" && (
                      <section className="space-y-3">
                        {!cabinet || cabinet.my_ideas.length === 0 ? (
                          <StateNotice
                            variant="empty"
                            title={t(lang, "stateEmptyTitle")}
                            text={t(lang, "profileIdeasEmpty")}
                            action={
                              openPropose ? (
                                <button
                                  type="button"
                                  onClick={openPropose}
                                  className="yak-button yak-button--primary min-h-12"
                                >
                                  <Sparkles size={18} aria-hidden />
                                  <span>{t(lang, "profileIdeasEmptyCta")}</span>
                                </button>
                              ) : (
                                <Link href="/propose" className="yak-button yak-button--primary min-h-12">
                                  {t(lang, "profileIdeasEmptyCta")}
                                </Link>
                              )
                            }
                          />
                        ) : (
                          cabinet.my_ideas.map((idea) => {
                            const dupTitle = pickLang(
                              lang,
                              idea.duplicate_of_title,
                              idea.duplicate_of_title_sah
                            );
                            return (
                              <article key={idea.id} className="yak-card yak-card--interactive space-y-3 p-5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <StatusBadge status={idea.status} />
                                    <span className="yak-chip">{categoryLabel(lang, idea.category)}</span>
                                    <span className="yak-chip">
                                      {pickLang(lang, idea.district_label, idea.district_label_sah)}
                                    </span>
                                  </div>
                                  <span className="text-sm tabular-nums text-yak-text-2">
                                    {formatYakutskDate(idea.created_at)}
                                  </span>
                                </div>
                                <h2 className="text-lg font-bold text-yak-text break-words">
                                  {pickLang(lang, idea.title, idea.title_sah)}
                                </h2>
                                <p className="text-base text-yak-text-2 break-words">
                                  {pickLang(lang, idea.description, idea.description_sah)}
                                </p>
                                {idea.status === "merged" ? (
                                  <div className="space-y-2 rounded-xl border border-yak-border-blue bg-yak-primary-50 p-3.5 text-base text-yak-text break-words">
                                    <p className="inline-flex items-center gap-1.5 font-semibold text-yak-primary-dark">
                                      <GitMerge size={16} aria-hidden className="shrink-0" />
                                      <span>{t(lang, "ideaMergedTitle")}</span>
                                    </p>
                                    {dupTitle && (
                                      <p className="text-sm text-yak-text-2">
                                        {tf(lang, "ideaMergedTarget", { title: dupTitle })}
                                      </p>
                                    )}
                                    {idea.duplicate_of_id && idea.duplicate_of_accessible ? (
                                      <button
                                        type="button"
                                        onClick={() => setSelectedIdeaId(idea.duplicate_of_id)}
                                        className="yak-button yak-button--secondary min-h-12 text-sm"
                                      >
                                        {t(lang, "ideaMergedOpenTarget")}
                                      </button>
                                    ) : (
                                      <p className="text-sm text-yak-text-2">
                                        {t(lang, "ideaMergedTargetUnavailable")}
                                      </p>
                                    )}
                                  </div>
                                ) : idea.status === "rejected" && idea.rejection_reason ? (
                                  <div className="flex items-start gap-2 rounded-xl border border-yak-danger/40 bg-yak-danger-bg p-3.5 text-base text-yak-danger break-words">
                                    <AlertCircle size={18} aria-hidden className="mt-0.5 shrink-0" />
                                    <div>
                                      <strong>{t(lang, "profileReason")}:</strong> {idea.rejection_reason}
                                    </div>
                                  </div>
                                ) : null}
                                {idea.official_reply && (
                                  <div className="rounded-xl border border-yak-border-blue bg-yak-primary-50 p-3.5 text-base text-yak-text break-words">
                                    <strong className="text-yak-primary-dark">{t(lang, "officialReply")}:</strong>{" "}
                                    {pickLang(lang, idea.official_reply, idea.official_reply_sah)}
                                  </div>
                                )}
                                <div className="border-t border-yak-border pt-3">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedIdeaId(idea.id)}
                                    className="yak-button yak-button--ghost min-h-12 text-sm"
                                  >
                                    <span>{t(lang, "openDetails")}</span>
                                    <ArrowRight size={16} aria-hidden />
                                  </button>
                                </div>
                              </article>
                            );
                          })
                        )}
                      </section>
                    )}

                    {tab === "votes" && (
                      <section className="space-y-3">
                        {!cabinet || cabinet.my_votes.length === 0 ? (
                          <StateNotice
                            variant="empty"
                            title={t(lang, "stateEmptyTitle")}
                            text={t(lang, "profileVotesEmpty")}
                            action={
                              <Link href="/votes" className="yak-button yak-button--primary min-h-12">
                                {t(lang, "profileGoVotes")}
                              </Link>
                            }
                          />
                        ) : (
                          <>
                            <p className="text-sm text-yak-text-2">{t(lang, "profileReceiptsHint")}</p>
                            {cabinet.my_votes.map((v) => (
                              <article
                                key={`${v.survey_id}-${v.voted_at}`}
                                className="yak-receipt-ticket"
                              >
                                <div className="space-y-2.5 p-4 sm:p-5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="yak-badge border border-yak-border-blue bg-yak-primary-50 text-yak-primary-dark">
                                        <ReceiptText size={14} aria-hidden />
                                        <span>{t(lang, "receiptTitle")}</span>
                                      </span>
                                      <span className="inline-flex items-center gap-1 text-sm font-semibold tabular-nums text-yak-primary">
                                        <Vote size={15} aria-hidden />
                                        <span>{tf(lang, "profileSurvey", { n: v.survey_id })}</span>
                                      </span>
                                    </div>
                                    {v.implementation_status && (
                                      <StatusBadge status={v.implementation_status} />
                                    )}
                                  </div>

                                  <h3 className="text-base font-bold text-yak-text break-words sm:text-lg">
                                    {pickLang(lang, v.question, v.question_sah)}
                                  </h3>

                                  <div>
                                    <span className="yak-badge bg-yak-success-bg text-yak-success">
                                      <CheckCircle2 size={14} aria-hidden />
                                      <span>
                                        {t(lang, "surveyYourChoice")}:{" "}
                                        {pickLang(lang, v.chosen_option, v.chosen_option_sah)}
                                      </span>
                                    </span>
                                  </div>
                                </div>

                                <div className="yak-receipt-ticket__divider" />

                                <div className="space-y-3 bg-yak-surface-soft p-4 sm:p-5">
                                  {v.receipt_code && (
                                    <div className="flex flex-col gap-2.5 rounded-xl border border-yak-border-blue bg-yak-primary-50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                                      <div className="min-w-0 space-y-0.5">
                                        <p className="text-xs font-semibold uppercase tracking-wide text-yak-primary-dark">
                                          {t(lang, "receiptCodeLabel")}
                                        </p>
                                        <p className="font-mono text-base font-extrabold tracking-wide tabular-nums text-yak-text break-all sm:text-lg">
                                          {v.receipt_code}
                                        </p>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => void handleCopyReceipt(v.receipt_code)}
                                        className={`yak-button min-h-12 shrink-0 text-sm ${
                                          copiedCode === v.receipt_code
                                            ? "border-yak-success bg-yak-success-bg text-yak-success"
                                            : "yak-button--secondary"
                                        }`}
                                      >
                                        {copiedCode === v.receipt_code ? (
                                          <Check size={16} aria-hidden />
                                        ) : (
                                          <Copy size={16} aria-hidden />
                                        )}
                                        <span>
                                          {copiedCode === v.receipt_code
                                            ? t(lang, "receiptCopied")
                                            : t(lang, "receiptCopyBtn")}
                                        </span>
                                      </button>
                                    </div>
                                  )}

                                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-yak-text-2">
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                                      <span className="inline-flex items-center gap-1">
                                        <MapPin size={14} aria-hidden className="shrink-0 text-yak-primary" />
                                        <span>
                                          {v.district_label
                                            ? pickLang(lang, v.district_label, v.district_label_sah)
                                            : t(lang, "receiptDistrictUnspecified")}
                                        </span>
                                      </span>
                                      <span className="tabular-nums">
                                        {t(lang, "profileReceiptIssuedAt")}: {formatYakutskDate(v.voted_at)}
                                      </span>
                                    </div>
                                    <Link
                                      href={`/votes/${v.survey_id}`}
                                      className="inline-flex min-h-12 items-center gap-1 font-semibold text-yak-primary hover:underline"
                                    >
                                      <span>{t(lang, "profileReceiptOpenSurvey")}</span>
                                      <ArrowRight size={16} aria-hidden />
                                    </Link>
                                  </div>
                                </div>
                              </article>
                            ))}
                          </>
                        )}
                      </section>
                    )}

                    {tab === "points" && (
                      <section className="space-y-3">
                        {!cabinet || cabinet.point_events.length === 0 ? (
                          <StateNotice
                            variant="empty"
                            title={t(lang, "stateEmptyTitle")}
                            text={t(lang, "profilePointsEmpty")}
                            action={
                              openPropose ? (
                                <button
                                  type="button"
                                  onClick={openPropose}
                                  className="yak-button yak-button--primary min-h-12"
                                >
                                  {t(lang, "navProposeShort")}
                                </button>
                              ) : (
                                <Link href="/propose" className="yak-button yak-button--primary min-h-12">
                                  {t(lang, "navProposeShort")}
                                </Link>
                              )
                            }
                          />
                        ) : (
                          <>
                            <ul className="yak-card divide-y divide-yak-border p-0">
                              {cabinet.point_events.map((ev) => (
                                <li
                                  key={ev.id}
                                  className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
                                >
                                  <span className="flex min-w-0 items-center gap-3">
                                    <span
                                      aria-hidden="true"
                                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-yak-primary-50 text-yak-primary"
                                    >
                                      <Award size={17} />
                                    </span>
                                    <span className="min-w-0">
                                      <span className="block font-medium text-yak-text break-words">
                                        {t(lang, EVENT_LABELS[ev.event_type] ?? "profilePointsEvent")}
                                      </span>
                                      <span className="text-sm tabular-nums text-yak-text-2">
                                        {formatYakutskDate(ev.created_at)}
                                      </span>
                                    </span>
                                  </span>
                                  <span className="yak-badge shrink-0 bg-yak-success-bg px-3 py-1 text-base font-extrabold tabular-nums text-yak-success">
                                    +{ev.points}
                                  </span>
                                </li>
                              ))}
                            </ul>
                            <div>
                              <Link href="/rating" className="yak-button yak-button--ghost min-h-12 text-sm">
                                <Award size={17} aria-hidden />
                                <span>{t(lang, "profilePointsToRating")}</span>
                                <ArrowRight size={16} aria-hidden />
                              </Link>
                            </div>
                          </>
                        )}
                      </section>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </div>

        <div aria-hidden="true" data-decorative-media="true" className="yak-wave-ornament mt-4" />
      </div>

      <IdeaDetailDialog
        ideaId={selectedIdeaId}
        open={selectedIdeaId !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSelectedIdeaId(null);
        }}
        onIdeaUpdated={load}
        onSelectIdea={setSelectedIdeaId}
      />
    </PageShell>
  );
}
