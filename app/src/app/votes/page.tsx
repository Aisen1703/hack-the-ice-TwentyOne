"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, MapPin, Search, Vote } from "lucide-react";
import { PageShell } from "@/components/PageShell";
import { DecisionNoticeBanner } from "@/components/DecisionNoticeBanner";
import { IdeaVoteCard } from "@/components/IdeaVoteCard";
import { IdeaDetailDialog } from "@/components/IdeaDetailDialog";
import { SurveyCard } from "@/components/SurveyCard";
import { StateNotice } from "@/components/StateNotice";
import {
  fetchDistricts,
  fetchIdeas,
  fetchSurveys,
  supportIdea,
  type DistrictOut,
  type IdeaOut,
  type SurveyOut,
} from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { CATEGORIES, pickLang, statusLabel, t, tf } from "@/lib/i18n";
import { formatUserError, isBlockedError } from "@/lib/errors";

const PUBLIC_FILTER_STATUSES = ["voting", "published", "planned", "in_progress", "completed"];
const AUTHOR_EXTRA_STATUSES = ["pending_moderation", "merged", "rejected"];

function VotesContent() {
  const searchParams = useSearchParams();
  const { lang, user, myDistrictId, refreshUser, notifyBlockedSession } = useApp();

  const [districts, setDistricts] = useState<DistrictOut[]>([]);
  const [surveys, setSurveys] = useState<SurveyOut[]>([]);
  const [ideas, setIdeas] = useState<IdeaOut[]>([]);
  const [myBannerIdeas, setMyBannerIdeas] = useState<IdeaOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);

  const [districtId, setDistrictId] = useState<string>("all");
  const [category, setCategory] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [mineOnly, setMineOnly] = useState<boolean>(false);

  const [selectedIdeaId, setSelectedIdeaId] = useState<number | null>(null);
  const [supportingId, setSupportingId] = useState<number | null>(null);
  const [supportError, setSupportError] = useState<string | null>(null);

  // Load districts once and apply query params
  useEffect(() => {
    fetchDistricts()
      .then((list) => {
        setDistricts(list);
        const qDist = searchParams.get("district");
        if (qDist) {
          const match = list.find((d) => String(d.id) === qDist || d.slug === qDist || d.label === qDist);
          if (match) setDistrictId(String(match.id));
        }
      })
      // The district filter falls back to "all 15 districts"; the main list shows its own error state.
      .catch(() => {});

    if (searchParams.get("mine") === "true") {
      setMineOnly(true);
    }
    const qCat = searchParams.get("category");
    if (qCat && CATEGORIES.some((c) => c.code === qCat)) {
      setCategory(qCat);
    }
    const qIdea = searchParams.get("idea");
    if (qIdea && Number.isFinite(Number(qIdea))) {
      setSelectedIdeaId(Number(qIdea));
    }
  }, [searchParams]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const distNum = districtId !== "all" ? Number(districtId) : undefined;
      const catVal = category !== "all" ? category : undefined;
      const stVal = statusFilter !== "all" ? statusFilter : undefined;
      const shouldFetchBanner = Boolean(
        user && !user.is_moderator && (user.unread_decisions_count ?? 0) > 0
      );

      if (mineOnly && !user) {
        const surveyRows = await fetchSurveys({ district_id: distNum, category: catVal });
        setSurveys([...surveyRows].sort((a, b) => Number(b.is_protected) - Number(a.is_protected)));
        setIdeas([]);
        setMyBannerIdeas([]);
        return;
      }

      const [surveyRows, ideaRows, bannerRows] = await Promise.all([
        fetchSurveys({ district_id: distNum, category: catVal }),
        fetchIdeas({
          district_id: distNum,
          category: catVal,
          status: stVal,
          q: searchQuery || undefined,
          mine: mineOnly && Boolean(user),
        }),
        shouldFetchBanner ? fetchIdeas({ mine: true }) : Promise.resolve<IdeaOut[]>([]),
      ]);
      // Protected survey #1 is always pinned first.
      setSurveys([...surveyRows].sort((a, b) => Number(b.is_protected) - Number(a.is_protected)));
      setIdeas(ideaRows);
      setMyBannerIdeas(bannerRows);
    } catch (err) {
      if (isBlockedError(err)) {
        notifyBlockedSession(err);
        return;
      }
      setLoadError(err);
    } finally {
      setLoading(false);
    }
  }, [districtId, category, statusFilter, searchQuery, mineOnly, user, notifyBlockedSession]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadData]);

  async function handleSupport(ideaId: number) {
    if (!user) {
      window.location.href = "/login?next=/votes";
      return;
    }
    setSupportError(null);
    setSupportingId(ideaId);
    try {
      const res = await supportIdea(ideaId);
      setIdeas((prev) =>
        prev.map((i) =>
          i.id === ideaId ? { ...i, support_count: res.support_count, supported_by_me: res.supported_by_me } : i
        )
      );
    } catch (err) {
      if (isBlockedError(err)) {
        notifyBlockedSession(err);
        return;
      }
      setSupportError(formatUserError(err, lang, "support"));
    } finally {
      setSupportingId(null);
    }
  }

  function resetFilters() {
    setDistrictId("all");
    setCategory("all");
    setStatusFilter("all");
    setSearchQuery("");
    setMineOnly(false);
  }

  const availableStatuses =
    mineOnly && user ? [...PUBLIC_FILTER_STATUSES, ...AUTHOR_EXTRA_STATUSES] : PUBLIC_FILTER_STATUSES;

  const myDistrict = districts.find((d) => d.id === myDistrictId) || null;
  const hasFilters =
    districtId !== "all" || category !== "all" || statusFilter !== "all" || searchQuery.trim().length > 0 || mineOnly;

  const emptyActions = (
    <>
      {hasFilters && (
        <button type="button" onClick={resetFilters} className="yak-button yak-button--secondary">
          {t(lang, "resetFilters")}
        </button>
      )}
      <Link href="/propose" className="yak-button yak-button--primary">
        {t(lang, "navProposeShort")}
      </Link>
    </>
  );

  return (
    <div className="yak-container space-y-8 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="min-w-0 text-2xl font-bold text-yak-text break-words sm:text-3xl">{t(lang, "votesPageTitle")}</h1>
        <Link href="/propose" className="yak-button yak-button--primary">
          {t(lang, "navPropose")}
        </Link>
      </div>

      {user && !user.is_moderator && (
        <DecisionNoticeBanner
          ideas={myBannerIdeas}
          onOpenIdea={setSelectedIdeaId}
          onMarkedSeen={() => {
            void loadData();
            void refreshUser();
          }}
        />
      )}

      {/* Filters bar */}
      <section className="yak-card space-y-3 p-4 sm:p-5" aria-label={t(lang, "filtersLabel")}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search
              size={18}
              aria-hidden
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-yak-text-2"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(lang, "searchPlaceholder")}
              aria-label={t(lang, "searchPlaceholder")}
              className="yak-field pl-11 text-base"
            />
          </div>

          <select
            aria-label={t(lang, "proposeDistrict")}
            className="yak-field text-base"
            value={districtId}
            onChange={(e) => setDistrictId(e.target.value)}
          >
            <option value="all">{t(lang, "allDistricts")}</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {pickLang(lang, d.label, d.label_sah)}
              </option>
            ))}
          </select>

          <select
            aria-label={t(lang, "proposeCategory")}
            className="yak-field text-base"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="all">{t(lang, "allCategories")}</option>
            {CATEGORIES.map((c) => (
              <option key={c.code} value={c.code}>
                {lang === "sah" ? c.sah : c.ru}
              </option>
            ))}
          </select>

          <select
            aria-label={t(lang, "filterStatus")}
            className="yak-field text-base"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">{t(lang, "allStatuses")}</option>
            {availableStatuses.map((s) => (
              <option key={s} value={s}>
                {statusLabel(lang, s)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-12 cursor-pointer items-center gap-2 text-base font-medium text-yak-primary">
              <input
                type="checkbox"
                checked={mineOnly}
                onChange={(e) => {
                  const nextMine = e.target.checked;
                  setMineOnly(nextMine);
                  if (!nextMine && AUTHOR_EXTRA_STATUSES.includes(statusFilter)) {
                    setStatusFilter("all");
                  }
                }}
                className="h-5 w-5 accent-[var(--yak-primary)]"
              />
              <span>{t(lang, "mineOnly")}</span>
            </label>

            {myDistrict && (
              <button
                type="button"
                aria-pressed={districtId === String(myDistrict.id)}
                onClick={() =>
                  setDistrictId((prev) => (prev === String(myDistrict.id) ? "all" : String(myDistrict.id)))
                }
                className={`yak-button text-sm ${
                  districtId === String(myDistrict.id) ? "yak-button--primary" : "yak-button--secondary"
                }`}
              >
                <MapPin size={16} aria-hidden />
                <span>{tf(lang, "myDistrictFilterBtn", { name: pickLang(lang, myDistrict.label, myDistrict.label_sah) })}</span>
              </button>
            )}
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-12 items-center text-base font-semibold text-yak-primary underline"
            >
              {t(lang, "resetFilters")}
            </button>
          )}
        </div>
      </section>

      {loadError ? (
        <StateNotice
          variant="error"
          title={t(lang, "stateErrorTitle")}
          text={formatUserError(loadError, lang)}
          action={
            <button type="button" onClick={loadData} className="yak-button yak-button--primary">
              {t(lang, "stateRetry")}
            </button>
          }
        />
      ) : (
        <>
          {/* Official surveys, protected #1 first */}
          <section className="space-y-4">
            <h2 className="yak-section-title flex items-center gap-2">
              <Vote size={24} aria-hidden className="shrink-0 text-yak-primary" />
              <span>
                {t(lang, "surveysSectionTitle")} {!loading && `(${surveys.length})`}
              </span>
            </h2>

            {loading ? (
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="yak-skeleton h-[380px]" />
                <div className="yak-skeleton h-[380px]" />
              </div>
            ) : surveys.length === 0 ? (
              <StateNotice variant="empty" title={t(lang, "stateEmptyTitle")} text={t(lang, "votesSurveysEmpty")} />
            ) : (
              <div className="grid items-start gap-4 lg:grid-cols-2">
                {surveys.map((s) => (
                  <SurveyCard
                    key={s.id}
                    survey={s}
                    onUpdated={(next) => setSurveys((prev) => prev.map((x) => (x.id === next.id ? next : x)))}
                    onOpenIdea={setSelectedIdeaId}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Citizen initiatives feed */}
          <section className="space-y-4">
            <h2 className="yak-section-title">
              {t(lang, "ideasSectionTitle")} {!loading && !(mineOnly && !user) && `(${ideas.length})`}
            </h2>

            {mineOnly && user && (
              <p className="text-sm text-yak-text-2 break-words">{t(lang, "votesMineHint")}</p>
            )}

            {supportError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-yak-warning/40 bg-yak-warning-bg p-3 text-base font-semibold text-yak-warning"
              >
                <AlertTriangle size={18} aria-hidden className="shrink-0" />
                <span>{supportError}</span>
              </div>
            )}

            {mineOnly && !user ? (
              <StateNotice
                variant="empty"
                title={t(lang, "votesMineGuestTitle")}
                text={t(lang, "votesMineGuestText")}
                action={
                  <Link href="/login?next=/votes?mine=true" className="yak-button yak-button--primary">
                    {t(lang, "navLogin")}
                  </Link>
                }
              />
            ) : loading ? (
              <div className="grid gap-4 md:grid-cols-2">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="yak-skeleton h-[280px]" />
                ))}
              </div>
            ) : ideas.length === 0 ? (
              <StateNotice
                variant="empty"
                title={t(lang, "votesEmptyTitle")}
                text={t(lang, "votesEmptyText")}
                action={emptyActions}
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {ideas.map((idea) => (
                  <IdeaVoteCard
                    key={idea.id}
                    idea={idea}
                    supporting={supportingId === idea.id}
                    onSupport={handleSupport}
                    onOpenDetail={(id) => setSelectedIdeaId(id)}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <IdeaDetailDialog
        ideaId={selectedIdeaId}
        open={selectedIdeaId !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSelectedIdeaId(null);
        }}
        onIdeaUpdated={() => {
          void loadData();
          void refreshUser();
        }}
        onSelectIdea={setSelectedIdeaId}
      />
    </div>
  );
}

export default function VotesPage() {
  return (
    <PageShell>
      <Suspense fallback={<div className="yak-container py-8"><div className="yak-skeleton h-[480px]" /></div>}>
        <VotesContent />
      </Suspense>
    </PageShell>
  );
}
