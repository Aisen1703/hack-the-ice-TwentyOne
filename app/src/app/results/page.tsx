"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ImageOff } from "lucide-react";
import { PageShell } from "@/components/PageShell";
import { StateNotice } from "@/components/StateNotice";
import { StatusBadge } from "@/components/StatusBadge";
import { fetchDistricts, fetchResults, mediaUrl, type DistrictOut, type SurveyOut } from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { CATEGORIES, categoryLabel, pickLang, t, tf } from "@/lib/i18n";
import { formatUserError } from "@/lib/errors";
import { formatYakutskDate } from "@/lib/voting-dates";

const FIGMA_RESULT_FALLBACKS = [
  "/images/result-park-figma.jpg",
  "/images/result-sidewalk-figma.jpg",
  "/images/result-busstop-figma.jpg",
  "/images/result-sport-figma.jpg",
];

function BeforeAfterPhoto({
  url,
  label,
  alt,
  after,
}: {
  url: string | null;
  label: string;
  alt: string;
  after?: boolean;
}) {
  const { lang } = useApp();
  return (
    <figure
      className={`relative h-36 overflow-hidden rounded-xl border ${
        after ? "border-yak-success/40 bg-yak-success-bg" : "border-yak-border bg-yak-bg"
      }`}
    >
      {url ? (
        <img src={mediaUrl(url)} alt={alt} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-1 px-3 pt-6 text-center text-xs text-yak-text-2">
          <ImageOff size={18} aria-hidden />
          <span>{t(lang, "resultsPhotoPending")}</span>
        </div>
      )}
      <figcaption
        className={`absolute left-2 top-2 rounded px-2 py-0.5 text-xs font-bold text-white ${
          after ? "bg-yak-success" : "bg-yak-navy"
        }`}
      >
        {label}
      </figcaption>
    </figure>
  );
}

export default function ResultsPage() {
  const { lang } = useApp();
  const [districts, setDistricts] = useState<DistrictOut[]>([]);
  const [districtId, setDistrictId] = useState<string>("all");
  const [category, setCategory] = useState<string>("all");
  const [results, setResults] = useState<SurveyOut[]>([]);
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    fetchDistricts().then(setDistricts).catch(() => {});
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchResults(districtId === "all" ? undefined : Number(districtId))
      .then(setResults)
      .catch((err) => {
        setResults([]);
        setError(err);
      })
      .finally(() => setLoading(false));
  }, [districtId]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredResults = results.filter((r) => category === "all" || r.category === category);

  function toggleExpanded(id: number) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <PageShell>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 max-w-2xl space-y-1">
            <h1 className="text-2xl font-bold text-yak-text sm:text-[1.75rem]">
              {t(lang, "navResults")}
            </h1>
            <p className="text-sm text-yak-text-2 sm:text-base">{t(lang, "resultsDesc")}</p>
          </div>

          <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row">
            <select
              aria-label={t(lang, "proposeCategory")}
              className="yak-field text-sm sm:w-56 sm:text-base"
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
              aria-label={t(lang, "proposeDistrict")}
              className="yak-field text-sm sm:w-56 sm:text-base"
              value={districtId}
              onChange={(e) => setDistrictId(e.target.value)}
            >
              <option value="all">{t(lang, "resultsAllDistricts")}</option>
              {districts.map((d) => (
                <option key={d.id} value={d.id}>
                  {pickLang(lang, d.label, d.label_sah)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="grid gap-6 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="yak-skeleton h-[420px]" />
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
        ) : filteredResults.length === 0 ? (
          <StateNotice
            variant="empty"
            title={t(lang, "resultsEmptyTitle")}
            text={t(lang, "homeResultsEmpty")}
            action={
              <Link href="/votes" className="yak-button yak-button--primary">
                {t(lang, "resultsGoVotes")}
              </Link>
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
              {filteredResults.map((item, idx) => {
                const question = pickLang(lang, item.question, item.question_sah);
                const summary = pickLang(
                  lang,
                  item.decision_text || item.description,
                  item.decision_text_sah || item.description_sah
                );
                const coverUrl =
                  mediaUrl(item.after_photo_url || item.before_photo_url) ||
                  FIGMA_RESULT_FALLBACKS[idx % FIGMA_RESULT_FALLBACKS.length];
                const isOpen = Boolean(expandedIds[item.id]);

                return (
                  <article
                    key={item.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-yak-border bg-yak-surface shadow-yak-1 transition-shadow hover:shadow-yak-2"
                  >
                    <div className="h-[240px] w-full overflow-hidden bg-yak-primary-50">
                      <img src={coverUrl} alt={question} className="h-full w-full object-cover" />
                    </div>

                    <div className="flex flex-1 flex-col gap-3 p-5 sm:p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="font-semibold text-yak-primary">
                          {categoryLabel(lang, item.category)}
                        </span>
                        <span className="tabular-nums text-yak-text-2">
                          {formatYakutskDate(item.ends_at)}
                        </span>
                      </div>

                      <h2 className="text-lg font-bold leading-snug text-yak-text break-words sm:text-xl">
                        {question}
                      </h2>

                      <p
                        className={`text-sm leading-relaxed text-yak-text-2 break-words sm:text-base ${
                          isOpen ? "" : "line-clamp-3"
                        }`}
                      >
                        {summary}
                      </p>

                      {isOpen && (
                        <div className="space-y-4 border-t border-yak-border pt-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge status={item.implementation_status || "completed"} />
                            {item.district_label && (
                              <span className="yak-chip">
                                {pickLang(lang, item.district_label, item.district_label_sah)}
                              </span>
                            )}
                            <span className="yak-chip tabular-nums">
                              {tf(lang, "surveyTotalVotes", { n: item.total_votes })}
                            </span>
                          </div>

                          {(item.before_photo_url || item.after_photo_url) && (
                            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
                              <BeforeAfterPhoto
                                url={item.before_photo_url}
                                label={t(lang, "beforeLabel")}
                                alt={`${t(lang, "beforeLabel")} — ${question}`}
                              />
                              <BeforeAfterPhoto
                                url={item.after_photo_url}
                                label={t(lang, "afterLabel")}
                                alt={`${t(lang, "afterLabel")} — ${question}`}
                                after
                              />
                            </div>
                          )}

                          <div className="space-y-2">
                            <h3 className="text-sm font-bold text-yak-text sm:text-base">
                              {t(lang, "resultsDistribution")}
                            </h3>
                            {item.options.map((opt) => (
                              <div key={opt.id} className="space-y-1">
                                <div className="flex items-start justify-between gap-3 text-sm sm:text-base">
                                  <span className="min-w-0 text-yak-text break-words">
                                    {pickLang(lang, opt.text, opt.text_sah)}
                                  </span>
                                  <span className="shrink-0 font-bold tabular-nums text-yak-primary">
                                    {opt.percent}%
                                    <span className="ml-1 text-xs font-medium text-yak-text-2">
                                      ({opt.votes_count})
                                    </span>
                                  </span>
                                </div>
                                <div className="yak-bar" aria-hidden>
                                  <div
                                    className="yak-bar-fill"
                                    style={{ width: `${Math.min(100, opt.percent)}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>

                          {item.decision_text && (
                            <div className="space-y-1 rounded-xl border border-yak-primary/30 bg-yak-primary-50 p-4">
                              <p className="flex items-center gap-2 text-sm font-bold text-yak-primary-dark sm:text-base">
                                <img
                                  src="/images/yakutsk-logo.png"
                                  alt=""
                                  aria-hidden
                                  data-keep-visible="true"
                                  className="h-6 w-5 shrink-0 object-contain"
                                />
                                <span>{t(lang, "officialDecision")}</span>
                              </p>
                              <p className="text-sm leading-relaxed text-yak-text break-words sm:text-base">
                                {pickLang(lang, item.decision_text, item.decision_text_sah)}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="mt-auto pt-1">
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => toggleExpanded(item.id)}
                          className="inline-flex min-h-12 cursor-pointer items-center text-sm font-semibold text-yak-primary underline underline-offset-4 hover:text-yak-primary-hover sm:text-base"
                        >
                          {isOpen ? t(lang, "resultsToggleDetails") : t(lang, "homeRealizedReadMore")}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                className="yak-button yak-button--ghost rounded-xl bg-yak-surface px-5 text-sm shadow-yak-1"
              >
                {t(lang, "resultsBackToTop")}
              </button>
            </div>
          </>
        )}
      </div>
    </PageShell>
  );
}
