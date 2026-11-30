"use client";

import React, { useEffect, useState } from "react";
import { Award, CheckCircle2, Info } from "lucide-react";
import { PageShell } from "@/components/PageShell";
import {
  fetchDistricts,
  fetchLeaderboard,
  type DistrictOut,
  type LeaderboardRowOut,
} from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { pickLang, t } from "@/lib/i18n";
import { formatUserError } from "@/lib/errors";

export default function RatingPage() {
  const { lang } = useApp();
  const [districts, setDistricts] = useState<DistrictOut[]>([]);
  const [districtId, setDistrictId] = useState<string>("all");
  const [rows, setRows] = useState<LeaderboardRowOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchDistricts()
      .then(setDistricts)
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetchLeaderboard(districtId === "all" ? undefined : Number(districtId))
      .then(setRows)
      .catch((err) => {
        setRows([]);
        setError(formatUserError(err, lang));
      })
      .finally(() => setLoading(false));
  }, [districtId, lang]);

  return (
    <PageShell>
      <div className="yak-container py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#111827] flex items-center gap-2">
            <Award className="text-[#0052CC]" size={28} />
            <span>{t(lang, "ratingTitle")}</span>
          </h1>

          <select
            aria-label="Фильтр рейтинга по округу"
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

        {/* Formula legend */}
        <section className="yak-card bg-[#EBF3FF] border-[#0052CC]/30 space-y-2">
          <div className="flex items-center gap-2 font-bold text-sm text-[#003D99]">
            <Info size={16} />
            <span>Формула начисления баллов «Якутск Решает» (лимит 50 баллов/сут)</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-2.5 rounded-lg bg-white border border-[#0052CC]/20">
              <strong className="text-[#0052CC] text-base">+10</strong>
              <div className="text-[#374151]">Инициатива одобрена модератором</div>
            </div>
            <div className="p-2.5 rounded-lg bg-white border border-[#0052CC]/20">
              <strong className="text-[#0052CC] text-base">+2</strong>
              <div className="text-[#374151]">Участие в городском голосовании</div>
            </div>
            <div className="p-2.5 rounded-lg bg-white border border-[#0052CC]/20">
              <strong className="text-[#0052CC] text-base">+25</strong>
              <div className="text-[#374151]">Идея включена в план работ</div>
            </div>
            <div className="p-2.5 rounded-lg bg-white border border-[#0052CC]/20">
              <strong className="text-emerald-700 text-base">+50</strong>
              <div className="text-[#374151]">Инициатива реализована</div>
            </div>
          </div>
        </section>

        {error && (
          <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-300 text-red-900 text-sm">
            {error}
          </div>
        )}

        {/* Leaderboard table */}
        <section className="yak-card overflow-x-auto">
          {loading ? (
            <p className="text-sm text-[#4B5563] py-4">{t(lang, "loading")}</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-[#4B5563] py-4">{t(lang, "emptyList")}</p>
          ) : (
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-xs text-[#6B7280]">
                  <th className="py-2.5 pr-4">#</th>
                  <th className="py-2.5 pr-4">Житель Якутска</th>
                  <th className="py-2.5 pr-4">Подтверждение</th>
                  <th className="py-2.5 pr-4">Инициативы</th>
                  <th className="py-2.5 pr-4">Голоса</th>
                  <th className="py-2.5 text-right">Баллы</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.user_id} className="border-b border-[#F3F4F6]">
                    <td className="py-3 pr-4 font-bold text-[#0052CC]">{row.rank}</td>
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-[#111827]">{row.full_name}</div>
                      <div className="text-xs text-[#6B7280]">{row.masked_phone}</div>
                    </td>
                    <td className="py-3 pr-4">
                      {row.is_esia_verified ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-xs font-semibold">
                          <CheckCircle2 size={13} /> ЕСИА
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[#4B5563] text-xs">
                          SMS
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4">{row.ideas_count}</td>
                    <td className="py-3 pr-4">{row.votes_count}</td>
                    <td className="py-3 text-right font-extrabold text-[#0052CC] text-base">
                      {row.points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </PageShell>
  );
}
