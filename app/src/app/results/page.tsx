"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { PageShell } from "@/components/PageShell";
import {
  fetchDistricts,
  fetchResults,
  mediaUrl,
  type DistrictOut,
  type SurveyOut,
} from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { categoryLabel, implLabel, pickLang, t } from "@/lib/i18n";
import { formatUserError } from "@/lib/errors";
import { formatYakutskDate } from "@/lib/voting-dates";

export default function ResultsPage() {
  const { lang } = useApp();
  const [districts, setDistricts] = useState<DistrictOut[]>([]);
  const [districtId, setDistrictId] = useState<string>("all");
  const [results, setResults] = useState<SurveyOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchDistricts().then(setDistricts).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetchResults(districtId === "all" ? undefined : Number(districtId))
      .then(setResults)
      .catch((err) => {
        setResults([]);
        setError(formatUserError(err, lang));
      })
      .finally(() => setLoading(false));
  }, [districtId, lang]);

  return (
    <PageShell>
      <div className="yak-container py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#111827] flex items-center gap-2">
              <CheckCircle2 className="text-emerald-600" size={28} />
              <span>{t(lang, "resultsTitle")}</span>
            </h1>
            <p className="text-sm text-[#4B5563] mt-1">
              Завершённые голосования, официальные решения ОА г. Якутска и фотоотчёты «Было / Стало».
            </p>
          </div>

          <select
            aria-label="Фильтр итогов по округу"
            className="yak-field max-w-xs text-sm"
            value={districtId}
            onChange={(e) => setDistrictId(e.target.value)}
          >
            <option value="all">{t(lang, "allDistricts")}</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.id}. {pickLang(lang, d.label, d.label_sah)}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-300 text-red-900 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="yak-card text-sm text-[#4B5563]">{t(lang, "loading")}</div>
        ) : results.length === 0 ? (
          <div className="yak-card p-8 text-center space-y-3">
            <p className="text-sm text-[#4B5563]">{t(lang, "emptyList")}</p>
            <Link href="/votes" className="yak-button bg-[#0052CC] text-white text-sm">
              Перейти к активным голосованиям
            </Link>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {results.map((item) => (
              <article key={item.id} className="yak-card p-6 space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold">
                    {implLabel(lang, item.implementation_status || "completed")}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F3F4F6] text-[#374151]">
                    {categoryLabel(lang, item.category)}
                  </span>
                  {item.district_label && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#EBF3FF] text-[#0052CC] font-semibold">
                      {pickLang(lang, item.district_label, item.district_label_sah)}
                    </span>
                  )}
                </div>

                <div>
                  <h2 className="text-lg font-bold text-[#111827]">
                    {pickLang(lang, item.question, item.question_sah)}
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-1">
                    Итоги от {formatYakutskDate(item.ends_at)} (ЯКТ) · Всего голосов:{" "}
                    <strong>{item.total_votes}</strong>
                  </p>
                </div>

                {/* Before / After photo comparison */}
                <div className="grid grid-cols-2 gap-3">
                  <figure className="space-y-1">
                    <div className="relative h-40 rounded-xl overflow-hidden border border-[#E5E7EB] bg-[#F3F4F6]">
                      {item.before_photo_url ? (
                        <img
                          src={mediaUrl(item.before_photo_url)}
                          alt={`${t(lang, "beforeLabel")} — ${item.question}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="h-full flex items-center justify-center text-xs text-[#6B7280]">
                          Фото «Было» ожидается
                        </div>
                      )}
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-white text-xs font-bold">
                        {t(lang, "beforeLabel")}
                      </span>
                    </div>
                  </figure>

                  <figure className="space-y-1">
                    <div className="relative h-40 rounded-xl overflow-hidden border border-emerald-300 bg-emerald-50">
                      {item.after_photo_url ? (
                        <img
                          src={mediaUrl(item.after_photo_url)}
                          alt={`${t(lang, "afterLabel")} — ${item.question}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="h-full flex items-center justify-center text-xs text-emerald-800">
                          Фото «Стало» ожидается
                        </div>
                      )}
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-emerald-700 text-white text-xs font-bold">
                        {t(lang, "afterLabel")}
                      </span>
                    </div>
                  </figure>
                </div>

                {/* Vote distribution chart */}
                <div className="space-y-2 pt-1">
                  <div className="text-xs font-bold text-[#374151]">Распределение голосов:</div>
                  {item.options.map((opt) => (
                    <div key={opt.id} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span>{pickLang(lang, opt.text, opt.text_sah)}</span>
                        <span className="text-[#0052CC]">
                          {opt.percent}% ({opt.votes_count})
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-[#E5E7EB] overflow-hidden">
                        <div
                          className="h-full bg-[#0052CC] rounded-full"
                          style={{ width: `${Math.min(100, opt.percent)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Official Administration Decision */}
                {item.decision_text && (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                      <ShieldCheck size={16} />
                      <span>{t(lang, "officialDecision")}</span>
                    </div>
                    <p className="text-sm text-emerald-950 leading-relaxed">
                      {pickLang(lang, item.decision_text, item.decision_text_sah)}
                    </p>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </PageShell>
  );
}
