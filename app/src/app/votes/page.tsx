"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, MapPin, Search, Vote } from "lucide-react";
import { PageShell } from "@/components/PageShell";
import { SectionHero } from "@/components/SectionHero";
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
  type IdeaVoteType,
  type SurveyOut,
} from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { CATEGORIES, pickLang, statusLabel, t, tf } from "@/lib/i18n";
import { formatUserError, isBlockedError } from "@/lib/errors";

const PUBLIC_FILTER_STATUSES = ["voting", "published", "planned", "in_progress", "completed"];
const AUTHOR_EXTRA_STATUSES = ["pending_moderation", "merged", "rejected"];
type ParticipationTab = "all" | "unvoted" | "my_votes";
type SortOrder = "popular" | "newest";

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
  const [sortOrder, setSortOrder] = useState<SortOrder>("popular");
  const [participationTab, setParticipationTab] = useState<ParticipationTab>("all");

  const [selectedIdeaId, setSelectedIdeaId] = useState<number | null>(null);
  const [supportingId, setSupportingId] = useState<number | null>(null);
  const [supportError, setSupportError] = useState<string | null>(null);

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

  async function handleVote(ideaId: number, voteType: IdeaVoteType) {
    if (!user) {
      window.location.href = "/login?next=/votes";
      return;
    }
    setSupportError(null);
    setSupportingId(ideaId);
    try {
      const res = await supportIdea(ideaId, voteType);
      setIdeas((prev) =>
        prev.map((i) =>
          i.id === ideaId
            ? {
                ...i,
                support_count: res.support_count,
                against_count: res.against_count,
                supported_by_me: res.supported_by_me,
                my_vote: res.my_vote,
              }
            : i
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
    setParticipationTab("all");
    setSortOrder("popular");
  }

  const availableStatuses =
    mineOnly && user ? [...PUBLIC_FILTER_STATUSES, ...AUTHOR_EXTRA_STATUSES] : PUBLIC_FILTER_STATUSES;

  const getMyVote = (idea: IdeaOut): IdeaVoteType | null =>
    idea.my_vote ?? (idea.supported_by_me ? "for" : null);
  const isClosedOrPending = (idea: IdeaOut) =>
    idea.status === "rejected" || idea.status === "merged" || idea.status === "pending_moderation";

  const unvotedIdeas = ideas.filter((i) => !isClosedOrPending(i) && !getMyVote(i));
  const myVotedIdeas = ideas.filter((i) => Boolean(getMyVote(i)));
  const tabIdeas =
    participationTab === "unvoted"
      ? unvotedIdeas
      : participationTab === "my_votes"
        ? myVotedIdeas
        : ideas;

  const displayedIdeas = [...tabIdeas].sort((a, b) => {
    if (sortOrder === "newest") {
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    }
    return b.support_count + (b.against_count ?? 0) - (a.support_count + (a.against_count ?? 0));
  });

  const totalVotesSum = ideas.reduce((sum, i) => sum + i.support_count + (i.against_count ?? 0), 0);
  const myDistrict = districts.find((d) => d.id === myDistrictId) || null;
  const hasFilters =
    districtId !== "all" ||
    category !== "all" ||
    statusFilter !== "all" ||
    searchQuery.trim().length > 0 ||
    mineOnly ||
    participationTab !== "all";

  const emptyActions = (
    <>
      {hasFilters && (
        <button type="button" onClick={resetFilters} className="yak-button yak-button--secondary rounded-md">
          {t(lang, "resetFilters")}
        </button>
      )}
      <Link href="/propose" className="yak-button yak-button--primary rounded-md">
        {t(lang, "navProposeShort")}
      </Link>
    </>
  );

  return (
    <>
      <SectionHero
        homeLabel={t(lang, "navHome")}
        currentLabel={t(lang, "navVotes")}
        kicker={t(lang, "sectionKicker")}
        title={t(lang, "navVotes")}
        subtitle={t(lang, "votesHeroSubtitle")}
        ctaHref="/propose"
        ctaLabel={t(lang, "navProposeShort")}
      />

      <div className="yak-container space-y-7 py-8">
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

        {/* 3 white summary stat cards */}
        <section className="grid gap-4 sm:grid-cols-3 sm:gap-5" aria-label={t(lang, "ideasSectionTitle")}>
          {[
            { value: ideas.length, label: t(lang, "votesSummaryIdeas") },
            { value: totalVotesSum, label: t(lang, "votesSummaryVotes") },
            { value: surveys.length, label: t(lang, "votesSummaryTopics") },
          ].map((stat) => (
            <div key={stat.label} className="space-y-1 rounded-xl border border-yak-border bg-yak-surface p-6">
              <p className="text-2xl font-bold leading-none tabular-nums text-yak-primary">
                {loading ? "…" : stat.value.toLocaleString("ru-RU")}
              </p>
              <p className="text-sm text-yak-text-2">{stat.label}</p>
            </div>
          ))}
        </section>

        {/* Search & Filters bar with labels above fields */}
        <section className="space-y-4" aria-label={t(lang, "filtersLabel")}>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="space-y-1.5 md:col-span-2">
              <label htmlFor="votes-search" className="block text-sm font-medium text-yak-text-2">
                {t(lang, "votesFilterFindLabel")}
              </label>
              <div className="relative">
                <Search
                  size={18}
                  aria-hidden
                  className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-yak-muted-ink"
                />
                <input
                  id="votes-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t(lang, "searchPlaceholder")}
                  className="yak-field pl-11 text-base"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="votes-category" className="block text-sm font-medium text-yak-text-2">
                {t(lang, "votesFilterTopicLabel")}
              </label>
              <select
                id="votes-category"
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
            </div>

            <div className="space-y-1.5">
              <label htmlFor="votes-sort" className="block text-sm font-medium text-yak-text-2">
                {t(lang, "votesFilterOrderLabel")}
              </label>
              <select
                id="votes-sort"
                className="yak-field text-base"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as SortOrder)}
              >
                <option value="popular">{t(lang, "votesSortPopular")}</option>
                <option value="newest">{t(lang, "votesSortNewest")}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="votes-district" className="block text-sm font-medium text-yak-text-2">
                {t(lang, "proposeDistrict")}
              </label>
              <select
                id="votes-district"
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
            </div>

            <div className="space-y-1.5">
              <label htmlFor="votes-status" className="block text-sm font-medium text-yak-text-2">
                {t(lang, "filterStatus")}
              </label>
              <select
                id="votes-status"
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
                  className={`yak-button rounded-md text-sm ${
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

        {/* Participation tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label={t(lang, "ideasSectionTitle")} className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: tf(lang, "votesTabAll", { n: ideas.length }) },
                { id: "unvoted", label: tf(lang, "votesTabUnvoted", { n: unvotedIdeas.length }) },
                { id: "my_votes", label: tf(lang, "votesTabMyVotes", { n: myVotedIdeas.length }) },
              ] as const
            ).map((tab) => {
              const active = participationTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setParticipationTab(tab.id)}
                  className={`yak-button rounded-md text-sm tabular-nums ${
                    active
                      ? "bg-yak-primary text-white border-yak-primary"
                      : "border-yak-border bg-yak-surface text-yak-text hover:bg-yak-primary-50"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <p className="text-sm tabular-nums text-yak-text-2">{tf(lang, "votesFoundCount", { n: displayedIdeas.length })}</p>
        </div>

        {loadError ? (
          <StateNotice
            variant="error"
            title={t(lang, "stateErrorTitle")}
            text={formatUserError(loadError, lang)}
            action={
              <button type="button" onClick={loadData} className="yak-button yak-button--primary rounded-md">
                {t(lang, "stateRetry")}
              </button>
            }
          />
        ) : (
          <>
            {/* Citizen initiatives feed (single column like Figma) */}
            <section className="space-y-4">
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
                    <Link href="/login?next=/votes?mine=true" className="yak-button yak-button--primary rounded-md">
                      {t(lang, "navLogin")}
                    </Link>
                  }
                />
              ) : loading ? (
                <div className="space-y-4">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="yak-skeleton h-[180px]" />
                  ))}
                </div>
              ) : displayedIdeas.length === 0 ? (
                <StateNotice
                  variant="empty"
                  title={t(lang, "votesEmptyTitle")}
                  text={t(lang, "votesEmptyText")}
                  action={emptyActions}
                />
              ) : (
                <>
                  <div className="space-y-4">
                    {displayedIdeas.map((idea) => (
                      <IdeaVoteCard
                        key={idea.id}
                        idea={idea}
                        supporting={supportingId === idea.id}
                        onVote={handleVote}
                        onOpenDetail={(id) => setSelectedIdeaId(id)}
                      />
                    ))}
                  </div>
                  <p className="pt-1 text-sm text-yak-text-2">{t(lang, "voteSwitchHint")}</p>
                </>
              )}
            </section>

            {/* Official surveys, protected #1 first */}
            <section className="space-y-4 border-t border-yak-border pt-6">
              <h2 className="yak-section-title flex items-center gap-2">
                <Vote size={24} aria-hidden className="shrink-0 text-yak-primary" />
                <span className="tabular-nums">
                  {t(lang, "surveysSectionTitle")} {!loading && `(${surveys.length})`}
                </span>
              </h2>

              {loading ? (
                <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
                  <div className="yak-skeleton h-[380px]" />
                  <div className="yak-skeleton h-[380px]" />
                </div>
              ) : surveys.length === 0 ? (
                <StateNotice variant="empty" title={t(lang, "stateEmptyTitle")} text={t(lang, "votesSurveysEmpty")} />
              ) : (
                <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-2">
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
    </>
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
