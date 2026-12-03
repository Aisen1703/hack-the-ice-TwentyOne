"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronDown, Search } from "lucide-react";
import { PageShell, useOpenProposeModal } from "@/components/PageShell";
import { StateNotice } from "@/components/StateNotice";
import { fetchDistricts, fetchLeaderboard, type DistrictOut, type LeaderboardRowOut } from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { pickLang, t, tf, type DictKey } from "@/lib/i18n";
import { formatUserError } from "@/lib/errors";

// Point rules are enforced on the server; this is only the plain-language legend.
const FORMULA: { points: number; key: DictKey }[] = [
  { points: 10, key: "ratingPts10" },
  { points: 2, key: "ratingPts2Daily" },
  { points: 25, key: "ratingPts25" },
  { points: 50, key: "ratingPts50" },
];
type RatingSort = "points" | "ideas" | "votes";

export default function RatingPage() {
  const { lang, user } = useApp();
  const openPropose = useOpenProposeModal();
  const [districts, setDistricts] = useState<DistrictOut[]>([]);
  const [districtId, setDistrictId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortBy, setSortBy] = useState<RatingSort>("points");
  const [formulaOpen, setFormulaOpen] = useState<boolean>(false);
  const [rows, setRows] = useState<LeaderboardRowOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    fetchDistricts().then(setDistricts).catch(() => {});
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchLeaderboard(districtId === "all" ? undefined : Number(districtId))
      .then(setRows)
      .catch((err) => {
        setRows([]);
        setError(err);
      })
      .finally(() => setLoading(false));
  }, [districtId]);

  useEffect(() => {
    load();
  }, [load]);

  const query = searchQuery.trim().toLowerCase();
  const visibleRows = [...rows]
    .filter((r) => !query || r.full_name.toLowerCase().includes(query) || r.masked_phone.toLowerCase().includes(query))
    .sort((a, b) => {
      if (sortBy === "ideas") return b.ideas_count - a.ideas_count || b.points - a.points;
      if (sortBy === "votes") return b.votes_count - a.votes_count || b.points - a.points;
      return b.points - a.points || a.rank - b.rank;
    });

  const totalIdeas = rows.reduce((sum, r) => sum + r.ideas_count, 0);
  const totalVotes = rows.reduce((sum, r) => sum + r.votes_count, 0);

  const authBadge = (row: LeaderboardRowOut) =>
    row.is_esia_verified ? (
      <span className="yak-badge bg-yak-success-bg text-yak-success">
        <CheckCircle2 size={14} aria-hidden /> {t(lang, "authEsia")}
      </span>
    ) : (
      <span className="yak-chip">{t(lang, "authPhone")}</span>
    );
  const youBadge = <span className="yak-badge bg-yak-primary text-white">{t(lang, "ratingYou")}</span>;

  return (
    <PageShell>
      <div className="flex min-h-full flex-col justify-between">
        <div>
          {/* Top Yakut wave ornament */}
          <div aria-hidden="true" data-decorative-media="true" className="yak-wave-ornament" />

          <div className="relative z-10 mx-auto -mt-4 max-w-5xl space-y-6 px-4 pb-10 sm:-mt-5 sm:px-8">
            <h1 className="text-2xl font-bold text-yak-text sm:text-[1.75rem]">
              {t(lang, "navRating")}
            </h1>

            {/* 3 compact white summary cards */}
            <section className="grid grid-cols-3 gap-2.5 sm:gap-5" aria-label={t(lang, "ratingTitle")}>
              {[
                { value: rows.length, label: t(lang, "ratingSummaryResidentsShort") },
                { value: totalIdeas, label: t(lang, "ratingSummaryIdeasShort") },
                { value: totalVotes, label: t(lang, "ratingSummaryVotesShort") },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="space-y-1 rounded-xl border border-yak-border bg-yak-surface p-3.5 shadow-yak-1 sm:p-5"
                >
                  <p className="text-xl font-extrabold leading-none tabular-nums text-yak-primary sm:text-2xl">
                    {loading ? "…" : stat.value.toLocaleString("ru-RU")}
                  </p>
                  <p className="text-xs text-yak-text-2 break-words sm:text-sm">{stat.label}</p>
                </div>
              ))}
            </section>

            {/* Search, District & Sort filters */}
            <section className="grid grid-cols-1 gap-3 md:grid-cols-3" aria-label={t(lang, "filtersLabel")}>
              <div className="space-y-1.5">
                <label htmlFor="rating-search" className="block text-sm font-medium text-yak-text-2">
                  {t(lang, "ratingSearchLabel")}
                </label>
                <div className="relative">
                  <Search
                    size={18}
                    aria-hidden
                    className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-yak-muted-ink"
                  />
                  <input
                    id="rating-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t(lang, "ratingSearchPlaceholder")}
                    className="yak-field pl-11 text-base"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="rating-district" className="block text-sm font-medium text-yak-text-2">
                  {t(lang, "proposeDistrict")}
                </label>
                <select
                  id="rating-district"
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
                <label htmlFor="rating-sort" className="block text-sm font-medium text-yak-text-2">
                  {t(lang, "ratingSortLabel")}
                </label>
                <select
                  id="rating-sort"
                  className="yak-field text-base"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as RatingSort)}
                >
                  <option value="points">{t(lang, "ratingSortPoints")}</option>
                  <option value="ideas">{t(lang, "ratingSortIdeas")}</option>
                  <option value="votes">{t(lang, "ratingSortVotes")}</option>
                </select>
              </div>
            </section>

            {/* Top-50 heading */}
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-yak-text sm:text-2xl">
                {t(lang, "ratingTopHeading")}
              </h2>
              {!loading && !error && (
                <p className="text-sm text-yak-text-2">
                  {tf(lang, "ratingTopSubheading", { n: visibleRows.length })}
                </p>
              )}
            </div>

            {loading ? (
              <div className="space-y-2.5">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="yak-skeleton h-20" />
                ))}
              </div>
            ) : error ? (
              <StateNotice
                variant="error"
                title={t(lang, "stateErrorTitle")}
                text={formatUserError(error, lang)}
                action={
                  <button type="button" onClick={load} className="yak-button yak-button--primary rounded-xl">
                    {t(lang, "stateRetry")}
                  </button>
                }
              />
            ) : visibleRows.length === 0 ? (
              <StateNotice
                variant="empty"
                title={rows.length === 0 ? t(lang, "ratingEmptyTitle") : t(lang, "votesEmptyTitle")}
                text={rows.length === 0 ? t(lang, "ratingEmptyText") : t(lang, "emptyList")}
                action={
                  rows.length === 0 ? (
                    <>
                      {openPropose ? (
                        <button type="button" onClick={openPropose} className="yak-button yak-button--primary rounded-xl">
                          {t(lang, "navProposeShort")}
                        </button>
                      ) : (
                        <Link href="/propose" className="yak-button yak-button--primary rounded-xl">
                          {t(lang, "navProposeShort")}
                        </Link>
                      )}
                      <Link href="/votes" className="yak-button yak-button--secondary rounded-xl">
                        {t(lang, "profileGoVotes")}
                      </Link>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setDistrictId("all");
                      }}
                      className="yak-button yak-button--secondary rounded-xl"
                    >
                      {t(lang, "resetFilters")}
                    </button>
                  )
                }
              />
            ) : (
              <ol className="space-y-3">
                {visibleRows.map((row, idx) => {
                  const me = user?.id === row.user_id;
                  const displayRank = sortBy === "points" && !query ? row.rank : idx + 1;
                  return (
                    <li
                      key={row.user_id}
                      aria-current={me ? "true" : undefined}
                      className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-3.5 shadow-yak-1 sm:px-5 sm:py-4 ${
                        me ? "border-yak-primary bg-yak-primary-50" : "border-yak-border bg-yak-surface"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
                        {/* Rounded square light-blue rank badge */}
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-yak-primary-50 text-base font-bold tabular-nums text-yak-primary">
                          {displayRank}
                        </span>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-yak-text break-words">{row.full_name}</span>
                            {me && youBadge}
                            {authBadge(row)}
                          </div>
                          <p className="text-xs tabular-nums text-yak-text-2 sm:text-sm">
                            {tf(lang, "ratingRowStats", { ideas: row.ideas_count, votes: row.votes_count })}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <span className="block text-xl font-extrabold leading-none tabular-nums text-yak-primary sm:text-2xl">
                          {row.points.toLocaleString("ru-RU")}
                        </span>
                        <span className="text-xs text-yak-text-2 sm:text-sm">{t(lang, "pointsUnit")}</span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            {/* Expandable accordion: How points are awarded */}
            <section className="pt-2">
              <button
                type="button"
                aria-expanded={formulaOpen}
                onClick={() => setFormulaOpen((v) => !v)}
                className="inline-flex min-h-12 cursor-pointer items-center gap-2 text-sm font-semibold text-yak-text-2 hover:text-yak-primary sm:text-base"
              >
                <span>{t(lang, "ratingPointsAccordionTitle")}</span>
                <ChevronDown
                  size={18}
                  aria-hidden
                  className={`transition-transform ${formulaOpen ? "rotate-180" : ""}`}
                />
              </button>

              {formulaOpen && (
                <div className="mt-3 space-y-3 rounded-xl border border-yak-border bg-yak-surface p-5 shadow-yak-1">
                  <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {FORMULA.map((f) => (
                      <li
                        key={f.key}
                        className="flex items-center gap-3 rounded-xl border border-yak-border bg-yak-workspace-bg p-3.5"
                      >
                        <strong className="shrink-0 text-2xl font-extrabold tabular-nums text-yak-primary">
                          +{f.points}
                        </strong>
                        <span className="min-w-0 text-sm text-yak-text break-words">{t(lang, f.key)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-sm font-medium text-yak-text-2">{t(lang, "ratingFormulaLimit")}</p>
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Bottom Yakut wave ornament */}
        <div aria-hidden="true" data-decorative-media="true" className="yak-wave-ornament mt-4" />
      </div>
    </PageShell>
  );
}
