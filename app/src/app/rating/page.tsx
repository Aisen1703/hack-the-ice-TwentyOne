"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Award, CheckCircle2, Info } from "lucide-react";
import { PageShell } from "@/components/PageShell";
import { StateNotice } from "@/components/StateNotice";
import { fetchDistricts, fetchLeaderboard, type DistrictOut, type LeaderboardRowOut } from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { pickLang, t, type DictKey } from "@/lib/i18n";
import { formatUserError } from "@/lib/errors";

// Point rules are enforced on the server; this is only the plain-language legend.
const FORMULA: { points: number; key: DictKey }[] = [
  { points: 10, key: "ratingPts10" },
  { points: 2, key: "ratingPts2" },
  { points: 25, key: "ratingPts25" },
  { points: 50, key: "ratingPts50" },
];

export default function RatingPage() {
  const { lang, user } = useApp();
  const [districts, setDistricts] = useState<DistrictOut[]>([]);
  const [districtId, setDistrictId] = useState<string>("all");
  const [rows, setRows] = useState<LeaderboardRowOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    // The district filter falls back to "all 15 districts" if the list is unavailable.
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

  const authBadge = (row: LeaderboardRowOut) =>
    row.is_esia_verified ? (
      <span className="yak-badge bg-yak-success-bg text-yak-success">
        <CheckCircle2 size={14} aria-hidden /> {t(lang, "authEsia")}
      </span>
    ) : (
      <span className="yak-chip">{t(lang, "authPhone")}</span>
    );
  const youBadge = <span className="yak-badge ml-2 bg-yak-primary text-white">{t(lang, "ratingYou")}</span>;

  return (
    <PageShell>
      <div className="yak-container space-y-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="flex min-w-0 items-center gap-2 text-2xl font-bold text-yak-text sm:text-3xl">
            <Award aria-hidden className="shrink-0 text-yak-primary" size={28} />
            <span className="min-w-0 break-words">{t(lang, "ratingTitle")}</span>
          </h1>

          <select
            aria-label={t(lang, "proposeDistrict")}
            className="yak-field w-full text-base sm:max-w-xs"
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

        {/* How points are earned */}
        <section className="yak-card space-y-3 border-yak-primary/30 bg-yak-primary-50 p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold text-yak-primary-dark">
            <Info size={20} aria-hidden className="shrink-0" />
            <span>{t(lang, "ratingFormulaTitle")}</span>
          </h2>
          <ul className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 lg:grid-cols-4">
            {FORMULA.map((f) => (
              <li key={f.key} className="flex items-center gap-3 rounded-lg border border-yak-primary/20 bg-yak-surface p-3">
                <strong className="shrink-0 text-2xl font-extrabold text-yak-primary">+{f.points}</strong>
                <span className="min-w-0 text-base text-yak-text break-words">{t(lang, f.key)}</span>
              </li>
            ))}
          </ul>
          <p className="text-base text-yak-primary-dark">{t(lang, "ratingFormulaLimit")}</p>
        </section>

        {loading ? (
          <div className="space-y-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="yak-skeleton h-16" />
            ))}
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
        ) : rows.length === 0 ? (
          <StateNotice
            variant="empty"
            title={t(lang, "ratingEmptyTitle")}
            text={t(lang, "ratingEmptyText")}
            action={
              <>
                <Link href="/propose" className="yak-button yak-button--primary">
                  {t(lang, "navProposeShort")}
                </Link>
                <Link href="/votes" className="yak-button yak-button--secondary">
                  {t(lang, "profileGoVotes")}
                </Link>
              </>
            }
          />
        ) : (
          <>
            {/* >= 768 px: table */}
            <section className="yak-card hidden overflow-x-auto md:block">
              <table className="w-full text-left text-base">
                <thead>
                  <tr className="border-b border-yak-border text-sm text-yak-text-2">
                    <th scope="col" className="py-2.5 pr-4">#</th>
                    <th scope="col" className="py-2.5 pr-4">{t(lang, "ratingColResident")}</th>
                    <th scope="col" className="py-2.5 pr-4">{t(lang, "ratingColAuth")}</th>
                    <th scope="col" className="py-2.5 pr-4">{t(lang, "ratingColIdeas")}</th>
                    <th scope="col" className="py-2.5 pr-4">{t(lang, "ratingColVotes")}</th>
                    <th scope="col" className="py-2.5 text-right">{t(lang, "ratingColPoints")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const me = user?.id === row.user_id;
                    return (
                      <tr
                        key={row.user_id}
                        aria-current={me ? "true" : undefined}
                        className={`border-b border-yak-border last:border-0 ${me ? "bg-yak-primary-50" : ""}`}
                      >
                        <td className="py-3 pl-2 pr-4 font-bold text-yak-primary">{row.rank}</td>
                        <td className="py-3 pr-4">
                          <div className="font-semibold text-yak-text">
                            {row.full_name}
                            {me && youBadge}
                          </div>
                          <div className="text-sm text-yak-text-2">{row.masked_phone}</div>
                        </td>
                        <td className="py-3 pr-4">{authBadge(row)}</td>
                        <td className="py-3 pr-4">{row.ideas_count}</td>
                        <td className="py-3 pr-4">{row.votes_count}</td>
                        <td className="py-3 pr-2 text-right text-lg font-extrabold text-yak-primary">{row.points}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>

            {/* < 768 px: cards */}
            <ol className="space-y-3 md:hidden">
              {rows.map((row) => {
                const me = user?.id === row.user_id;
                return (
                  <li
                    key={row.user_id}
                    aria-current={me ? "true" : undefined}
                    className={`yak-card flex items-start gap-3 ${me ? "border-yak-primary bg-yak-primary-50" : ""}`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-yak-primary-50 font-bold text-yak-primary">
                      {row.rank}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-semibold text-yak-text break-words">
                        {row.full_name}
                        {me && youBadge}
                      </p>
                      <p className="text-sm text-yak-text-2">{row.masked_phone}</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-yak-text-2">
                        {authBadge(row)}
                        <span>
                          {t(lang, "ratingColIdeas")}: {row.ideas_count}
                        </span>
                        <span>
                          {t(lang, "ratingColVotes")}: {row.votes_count}
                        </span>
                      </div>
                    </div>
                    <span className="shrink-0 text-right">
                      <span className="block text-xl font-extrabold text-yak-primary">{row.points}</span>
                      <span className="text-sm text-yak-text-2">{t(lang, "pointsUnit")}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </div>
    </PageShell>
  );
}
