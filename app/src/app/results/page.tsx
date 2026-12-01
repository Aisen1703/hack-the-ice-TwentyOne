"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ImageOff } from "lucide-react";
import { PageShell } from "@/components/PageShell";
import { StateNotice } from "@/components/StateNotice";
import { StatusBadge } from "@/components/StatusBadge";
import { fetchDistricts, fetchResults, mediaUrl, type DistrictOut, type SurveyOut } from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { categoryLabel, pickLang, t, tf } from "@/lib/i18n";
import { formatUserError } from "@/lib/errors";
import { formatYakutskDate } from "@/lib/voting-dates";

function BeforeAfterPhoto({ url, label, alt, after }: { url: string | null; label: string; alt: string; after?: boolean }) {
  const { lang } = useApp();
  return (
    <figure
      className={`relative h-40 overflow-hidden rounded-xl border ${
        after ? "border-yak-success/40 bg-yak-success-bg" : "border-yak-border bg-yak-bg"
      }`}
    >
      {url ? (
        <img src={mediaUrl(url)} alt={alt} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-1 px-3 pt-6 text-center text-sm text-yak-text-2">
          <ImageOff size={20} aria-hidden />
          {t(lang, "resultsPhotoPending")}
        </div>
      )}
      <figcaption
        className={`absolute left-2 top-2 rounded px-2 py-0.5 text-sm font-bold text-white ${after ? "bg-yak-success" : "bg-yak-navy"}`}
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
  const [results, setResults] = useState<SurveyOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    // The district filter falls back to "all 15 districts" if the list is unavailable.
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

  return (
    <PageShell>
      <div className="yak-container space-y-6 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <h1 className="flex items-center gap-2 text-2xl font-bold text-yak-text sm:text-3xl">
              <CheckCircle2 aria-hidden className="shrink-0 text-yak-success" size={28} />
              <span className="min-w-0 break-words">{t(lang, "resultsTitle")}</span>
            </h1>
            <p className="mt-1 text-base text-yak-text-2">{t(lang, "resultsDesc")}</p>
          </div>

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

        {loading ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="yak-skeleton h-[520px]" />
            <div className="yak-skeleton h-[520px]" />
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
        ) : results.length === 0 ? (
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
          <div className="grid items-start gap-6 lg:grid-cols-2">
            {results.map((item) => {
              const question = pickLang(lang, item.question, item.question_sah);
              return (
                <article key={item.id} className="yak-card space-y-4 p-5 sm:p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={item.implementation_status || "completed"} />
                    <span className="yak-chip">{categoryLabel(lang, item.category)}</span>
                    {item.district_label && (
                      <span className="yak-chip">{pickLang(lang, item.district_label, item.district_label_sah)}</span>
                    )}
                  </div>

                  <div>
                    <h2 className="text-lg font-bold leading-snug text-yak-text break-words sm:text-xl">{question}</h2>
                    <p className="mt-1 text-sm text-yak-text-2">
                      {tf(lang, "resultsEndedAt", { date: formatYakutskDate(item.ends_at) })} ·{" "}
                      {tf(lang, "surveyTotalVotes", { n: item.total_votes })}
                    </p>
                  </div>

                  {/* Before / After */}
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

                  {/* Vote distribution: server percentages sum to 100, or 0 without votes */}
                  <div className="space-y-2 pt-1">
                    <h3 className="text-base font-bold text-yak-text">{t(lang, "resultsDistribution")}</h3>
                    {item.options.map((opt) => (
                      <div key={opt.id} className="space-y-1">
                        <div className="flex items-start justify-between gap-3 text-base">
                          <span className="min-w-0 text-yak-text break-words">{pickLang(lang, opt.text, opt.text_sah)}</span>
                          <span className="shrink-0 font-bold text-yak-primary">
                            {opt.percent}%<span className="ml-1 text-sm font-medium text-yak-text-2">({opt.votes_count})</span>
                          </span>
                        </div>
                        <div className="yak-bar" aria-hidden>
                          <div className="yak-bar-fill" style={{ width: `${Math.min(100, opt.percent)}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Official decision of the city administration */}
                  {item.decision_text && (
                    <div className="space-y-1 rounded-xl border border-yak-primary/30 bg-yak-primary-50 p-4">
                      <p className="flex items-center gap-2 text-base font-bold text-yak-primary-dark">
                        <img
                          src="/images/yakutsk-logo.png"
                          alt=""
                          aria-hidden
                          data-keep-visible="true"
                          className="h-7 w-6 shrink-0 object-contain"
                        />
                        <span>{t(lang, "officialDecision")}</span>
                      </p>
                      <p className="text-base leading-relaxed text-yak-text break-words">
                        {pickLang(lang, item.decision_text, item.decision_text_sah)}
                      </p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </PageShell>
  );
}
