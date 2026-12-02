"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Award, Check, CheckCircle2, Copy, LogOut, MapPin, Phone, Receipt, Vote } from "lucide-react";
import { DecisionNoticeBanner } from "@/components/DecisionNoticeBanner";
import { IdeaDetailDialog } from "@/components/IdeaDetailDialog";
import { PageShell } from "@/components/PageShell";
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

export default function ProfilePage() {
  const {
    lang,
    user,
    authReady,
    myDistrictId,
    setMyDistrictId,
    logout,
    refreshUser,
    blockedNotice,
    notifyBlockedSession,
  } = useApp();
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

  const tabs: { id: Tab; label: string }[] = [
    { id: "ideas", label: tf(lang, "profileTabIdeas", { n: cabinet?.my_ideas.length ?? 0 }) },
    { id: "votes", label: tf(lang, "profileTabVotes", { n: cabinet?.my_votes.length ?? 0 }) },
    { id: "points", label: tf(lang, "profileTabPoints", { n: cabinet?.point_events.length ?? 0 }) },
  ];
  const esia = cabinet?.user.is_esia_verified ?? user?.is_esia_verified;

  return (
    <PageShell>
      <div className="yak-container space-y-6 py-8">
        {!authReady ? (
          <div className="yak-skeleton h-[160px]" />
        ) : !user ? (
          <div className="yak-card mx-auto max-w-xl space-y-4 p-8 text-center">
            <h1 className="text-2xl font-bold text-yak-text">{t(lang, "profileTitle")}</h1>
            {blockedNotice && (
              <div
                role="alert"
                className="rounded-lg border border-yak-danger/40 bg-yak-danger-bg p-3 text-base font-medium text-yak-danger"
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
            {/* Profile summary */}
            <section className="yak-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
              <div className="min-w-0 space-y-2">
                <p className="text-sm font-semibold text-yak-text-2">{t(lang, "profileTitle")}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="min-w-0 text-2xl font-bold text-yak-text break-words">
                    {cabinet?.user.full_name || user.full_name}
                  </h1>
                  {esia ? (
                    <span className="yak-badge bg-yak-success-bg text-yak-success">
                      <CheckCircle2 size={14} aria-hidden />
                      {t(lang, "esiaVerified")}
                    </span>
                  ) : (
                    <span className="yak-chip gap-1">
                      <Phone size={14} aria-hidden />
                      {t(lang, "profilePhoneLogin")}
                    </span>
                  )}
                </div>
                <p className="text-base text-yak-text-2">
                  {tf(lang, "profilePhone", { phone: cabinet?.user.masked_phone || user.masked_phone })}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="rounded-xl border border-yak-primary/30 bg-yak-primary-50 px-4 py-2 text-center">
                  <div className="text-2xl font-extrabold text-yak-primary">{cabinet?.user.points ?? user.points}</div>
                  <div className="text-sm font-semibold text-yak-primary-dark">{t(lang, "pointsUnit")}</div>
                </div>
                <Link href="/rating" className="yak-button yak-button--secondary">
                  <Award size={18} aria-hidden />
                  <span>{t(lang, "navRating")}</span>
                </Link>
                <button type="button" onClick={logout} className="yak-button yak-button--ghost">
                  <LogOut size={18} aria-hidden />
                  <span>{t(lang, "navLogout")}</span>
                </button>
              </div>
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
                <select
                  id="profile-my-district"
                  className="yak-field text-base"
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
                  <p role="status" aria-live="polite" className="inline-flex items-center gap-1.5 text-sm font-semibold text-yak-success">
                    <CheckCircle2 size={15} aria-hidden />
                    <span>{t(lang, "myDistrictSaved")}</span>
                  </p>
                )}
                {districtError && (
                  <p role="alert" className="text-sm font-semibold text-yak-danger">
                    {districtError}
                  </p>
                )}
              </div>
            </section>

            {/* Tabs */}
            <div className="flex flex-wrap gap-2" role="group" aria-label={t(lang, "profileTitle")}>
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={`yak-button ${tab === item.id ? "yak-button--primary" : "yak-button--ghost"}`}
                >
                  {item.label}
                </button>
              ))}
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
                          <Link href="/propose" className="yak-button yak-button--primary">
                            {t(lang, "navProposeShort")}
                          </Link>
                        }
                      />
                    ) : (
                      cabinet.my_ideas.map((idea) => {
                        const dupTitle = pickLang(lang, idea.duplicate_of_title, idea.duplicate_of_title_sah);
                        return (
                          <article key={idea.id} className="yak-card space-y-2.5 p-5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <StatusBadge status={idea.status} />
                                <span className="yak-chip">{categoryLabel(lang, idea.category)}</span>
                                <span className="yak-chip">{pickLang(lang, idea.district_label, idea.district_label_sah)}</span>
                              </div>
                              <span className="text-sm text-yak-text-2">{formatYakutskDate(idea.created_at)}</span>
                            </div>
                            <h2 className="text-lg font-bold text-yak-text break-words">
                              {pickLang(lang, idea.title, idea.title_sah)}
                            </h2>
                            <p className="text-base text-yak-text-2 break-words">
                              {pickLang(lang, idea.description, idea.description_sah)}
                            </p>
                            {idea.status === "merged" ? (
                              <div className="space-y-1.5 rounded-lg border border-yak-primary/30 bg-yak-primary-50 p-3 text-base text-yak-text break-words">
                                <p className="font-semibold text-yak-primary-dark">{t(lang, "ideaMergedTitle")}</p>
                                {dupTitle && (
                                  <p className="text-sm text-yak-text-2">
                                    {tf(lang, "ideaMergedTarget", { title: dupTitle })}
                                  </p>
                                )}
                                {idea.duplicate_of_id && idea.duplicate_of_accessible ? (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedIdeaId(idea.duplicate_of_id)}
                                    className="yak-button yak-button--secondary text-sm"
                                  >
                                    {t(lang, "ideaMergedOpenTarget")}
                                  </button>
                                ) : (
                                  <p className="text-sm text-yak-text-2">{t(lang, "ideaMergedTargetUnavailable")}</p>
                                )}
                              </div>
                            ) : idea.status === "rejected" && idea.rejection_reason ? (
                              <div className="rounded-lg border border-yak-danger/40 bg-yak-danger-bg p-3 text-base text-yak-danger break-words">
                                <strong>{t(lang, "profileReason")}:</strong> {idea.rejection_reason}
                              </div>
                            ) : null}
                            {idea.official_reply && (
                              <div className="rounded-lg border border-yak-primary/30 bg-yak-primary-50 p-3 text-base text-yak-text break-words">
                                <strong className="text-yak-primary-dark">{t(lang, "officialReply")}:</strong>{" "}
                                {pickLang(lang, idea.official_reply, idea.official_reply_sah)}
                              </div>
                            )}
                            <div className="pt-1">
                              <button
                                type="button"
                                onClick={() => setSelectedIdeaId(idea.id)}
                                className="yak-button yak-button--ghost text-sm"
                              >
                                {t(lang, "openDetails")}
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
                          <Link href="/votes" className="yak-button yak-button--primary">
                            {t(lang, "profileGoVotes")}
                          </Link>
                        }
                      />
                    ) : (
                      cabinet.my_votes.map((v) => (
                        <article key={`${v.survey_id}-${v.voted_at}`} className="yak-card space-y-2 p-5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-yak-text-2">
                            <span className="inline-flex items-center gap-1 font-semibold text-yak-primary">
                              <Vote size={16} aria-hidden /> {tf(lang, "profileSurvey", { n: v.survey_id })}
                            </span>
                            <span>{formatYakutskDate(v.voted_at)}</span>
                          </div>
                          <h3 className="text-base font-bold text-yak-text break-words">
                            {pickLang(lang, v.question, v.question_sah)}
                          </h3>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="yak-badge bg-yak-success-bg text-yak-success">
                              <CheckCircle2 size={14} aria-hidden />
                              {t(lang, "surveyYourChoice")}: {pickLang(lang, v.chosen_option, v.chosen_option_sah)}
                            </span>
                            {v.implementation_status && <StatusBadge status={v.implementation_status} />}
                          </div>
                          {v.receipt_code && (
                            <div className="mt-2 flex flex-col gap-2 rounded-xl border border-yak-primary/30 bg-yak-primary-50 p-3 sm:flex-row sm:items-center sm:justify-between">
                              <div className="min-w-0 space-y-0.5">
                                <p className="inline-flex items-center gap-1.5 text-sm font-bold text-yak-primary-dark">
                                  <Receipt size={16} aria-hidden className="shrink-0" />
                                  <span>{t(lang, "receiptTitle")}</span>
                                </p>
                                <p className="font-mono text-base font-extrabold text-yak-text break-all">
                                  {v.receipt_code}
                                </p>
                                <p className="text-sm text-yak-text-2">
                                  {t(lang, "receiptTimeLabel")}: {formatYakutskDate(v.voted_at)} ·{" "}
                                  {v.district_label
                                    ? pickLang(lang, v.district_label, v.district_label_sah)
                                    : t(lang, "receiptDistrictUnspecified")}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleCopyReceipt(v.receipt_code)}
                                className="yak-button yak-button--secondary min-h-12 shrink-0 text-sm"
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
                        </article>
                      ))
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
                          <Link href="/propose" className="yak-button yak-button--primary">
                            {t(lang, "navProposeShort")}
                          </Link>
                        }
                      />
                    ) : (
                      <ul className="yak-card divide-y divide-yak-border p-0">
                        {cabinet.point_events.map((ev) => (
                          <li key={ev.id} className="flex items-center justify-between gap-3 px-4 py-3">
                            <span className="min-w-0">
                              <span className="block font-medium text-yak-text break-words">
                                {t(lang, EVENT_LABELS[ev.event_type] ?? "profilePointsEvent")}
                              </span>
                              <span className="text-sm text-yak-text-2">{formatYakutskDate(ev.created_at)}</span>
                            </span>
                            <span className="shrink-0 text-lg font-bold text-yak-success">+{ev.points}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}
              </>
            )}
          </>
        )}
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
