"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Award, CheckCircle2, LogOut, ShieldCheck, Vote } from "lucide-react";
import { PageShell } from "@/components/PageShell";
import { ApiError, fetchCabinet, type CabinetOut } from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { categoryLabel, implLabel, pickLang, statusLabel, t } from "@/lib/i18n";
import { formatYakutskDate } from "@/lib/voting-dates";

const EVENT_LABELS: Record<string, string> = {
  idea_approved: "Одобрена инициатива",
  vote_cast: "Участие в голосовании",
  idea_planned: "Инициатива включена в план работ",
  idea_completed: "Инициатива реализована",
};

export default function ProfilePage() {
  const { lang, user, authReady, logout } = useApp();
  const [cabinet, setCabinet] = useState<CabinetOut | null>(null);
  const [tab, setTab] = useState<"ideas" | "votes" | "points">("ideas");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady || !user) return;
    setLoading(true);
    setError(null);
    fetchCabinet()
      .then((res) => setCabinet(res))
      .catch((err) =>
        setError(err instanceof ApiError ? err.detail : "Ошибка загрузки личного кабинета")
      )
      .finally(() => setLoading(false));
  }, [authReady, user]);

  return (
    <PageShell>
      <div className="yak-container py-8 space-y-6">
        {!authReady ? (
          <div className="yak-card">{t(lang, "loading")}</div>
        ) : !user ? (
          <div className="yak-card max-w-xl mx-auto p-8 text-center space-y-4">
            <h1 className="text-2xl font-bold text-[#111827]">{t(lang, "profileTitle")}</h1>
            <p className="text-sm text-[#4B5563]">
              Войдите по номеру телефона (SMS) или через Госуслуги (ЕСИА), чтобы отслеживать свои
              инициативы, голоса и баллы активности.
            </p>
            <Link href="/login?next=/profile" className="yak-button bg-[#0052CC] text-white">
              {t(lang, "navLogin")}
            </Link>
          </div>
        ) : (
          <>
            {/* Profile summary card */}
            <section className="yak-card p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold text-[#111827]">
                    {cabinet?.user.full_name || user.full_name}
                  </h1>
                  {(cabinet?.user.is_esia_verified ?? user.is_esia_verified) ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 text-xs font-bold">
                      <CheckCircle2 size={14} />
                      Подтверждён ЕСИА
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full bg-[#F3F4F6] text-[#374151] text-xs font-semibold">
                      Вход по SMS
                    </span>
                  )}
                </div>
                <div className="text-xs text-[#4B5563] flex flex-wrap gap-3">
                  <span>Телефон: {cabinet?.user.masked_phone || user.masked_phone}</span>
                  {(cabinet?.user.masked_esia_oid || user.masked_esia_oid) && (
                    <span>
                      ЕСИА OID:{" "}
                      <code className="font-mono">
                        {cabinet?.user.masked_esia_oid || user.masked_esia_oid}
                      </code>
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="px-4 py-2 rounded-xl bg-[#EBF3FF] border border-[#0052CC]/30 text-center">
                  <div className="text-2xl font-extrabold text-[#0052CC]">
                    {cabinet?.user.points ?? user.points}
                  </div>
                  <div className="text-[11px] font-semibold text-[#003D99]">
                    {t(lang, "pointsUnit")}
                  </div>
                </div>
                <Link
                  href="/rating"
                  className="yak-button border border-[#0052CC] text-[#0052CC] text-sm gap-1.5"
                >
                  <Award size={16} />
                  <span>{t(lang, "navRating")}</span>
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="yak-button border border-[#D1D5DB] bg-white text-sm gap-1.5"
                >
                  <LogOut size={16} />
                  <span>{t(lang, "navLogout")}</span>
                </button>
              </div>
            </section>

            {error && (
              <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-300 text-red-900 text-sm">
                {error}
              </div>
            )}

            {/* Tabs */}
            <div className="flex flex-wrap gap-2">
              {[
                { id: "ideas" as const, label: `Мои инициативы (${cabinet?.my_ideas.length ?? 0})` },
                { id: "votes" as const, label: `Мои голоса (${cabinet?.my_votes.length ?? 0})` },
                { id: "points" as const, label: `Начисления баллов (${cabinet?.point_events.length ?? 0})` },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`yak-button text-sm border ${
                    tab === item.id
                      ? "bg-[#0052CC] text-white border-[#0052CC]"
                      : "bg-white text-[#1F2937] border-[#D1D5DB]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="yak-card text-sm text-[#4B5563]">{t(lang, "loading")}</div>
            ) : (
              <>
                {tab === "ideas" && (
                  <section className="space-y-3">
                    {!cabinet || cabinet.my_ideas.length === 0 ? (
                      <div className="yak-card p-6 text-center space-y-3">
                        <p className="text-sm text-[#4B5563]">Вы пока не подавали инициативы.</p>
                        <Link href="/propose" className="yak-button bg-[#0052CC] text-white text-sm">
                          {t(lang, "navPropose")}
                        </Link>
                      </div>
                    ) : (
                      cabinet.my_ideas.map((idea) => (
                        <article key={idea.id} className="yak-card space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="px-2.5 py-0.5 rounded-full bg-[#EBF3FF] text-[#0052CC] font-semibold">
                                {statusLabel(lang, idea.status)}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[#374151]">
                                {categoryLabel(lang, idea.category)}
                              </span>
                              <span className="text-[#6B7280]">
                                {pickLang(lang, idea.district_label, idea.district_label_sah)}
                              </span>
                            </div>
                            <span className="text-xs text-[#6B7280]">
                              {formatYakutskDate(idea.created_at)}
                            </span>
                          </div>
                          <h2 className="font-bold text-base text-[#111827]">
                            #{idea.id} · {pickLang(lang, idea.title, idea.title_sah)}
                          </h2>
                          <p className="text-sm text-[#4B5563]">
                            {pickLang(lang, idea.description, idea.description_sah)}
                          </p>
                          {idea.rejection_reason && (
                            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
                              <strong>Причина:</strong> {idea.rejection_reason}
                            </div>
                          )}
                          {idea.official_reply && (
                            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-start gap-1.5">
                              <ShieldCheck size={15} className="shrink-0 mt-0.5" />
                              <span>
                                <strong>{t(lang, "officialReply")}:</strong>{" "}
                                {pickLang(lang, idea.official_reply, idea.official_reply_sah)}
                              </span>
                            </div>
                          )}
                        </article>
                      ))
                    )}
                  </section>
                )}

                {tab === "votes" && (
                  <section className="space-y-3">
                    {!cabinet || cabinet.my_votes.length === 0 ? (
                      <div className="yak-card p-6 text-center space-y-3">
                        <p className="text-sm text-[#4B5563]">Вы пока не голосовали в опросах.</p>
                        <Link href="/votes" className="yak-button bg-[#0052CC] text-white text-sm">
                          Перейти к опросам
                        </Link>
                      </div>
                    ) : (
                      cabinet.my_votes.map((v) => (
                        <article key={`${v.survey_id}-${v.voted_at}`} className="yak-card space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B7280]">
                            <span className="inline-flex items-center gap-1 font-semibold text-[#0052CC]">
                              <Vote size={14} /> Опрос #{v.survey_id}
                            </span>
                            <span>{formatYakutskDate(v.voted_at)}</span>
                          </div>
                          <h3 className="font-bold text-sm text-[#111827]">
                            {pickLang(lang, v.question, v.question_sah)}
                          </h3>
                          <div className="flex flex-wrap items-center gap-3 text-xs">
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-900 font-semibold">
                              Ваш выбор: {pickLang(lang, v.chosen_option, v.chosen_option_sah)}
                            </span>
                            {v.implementation_status && (
                              <span className="px-2.5 py-1 rounded-lg bg-[#F3F4F6] text-[#374151]">
                                Статус: {implLabel(lang, v.implementation_status)}
                              </span>
                            )}
                          </div>
                        </article>
                      ))
                    )}
                  </section>
                )}

                {tab === "points" && (
                  <section className="yak-card overflow-x-auto">
                    {!cabinet || cabinet.point_events.length === 0 ? (
                      <p className="text-sm text-[#6B7280]">История начислений пока пуста.</p>
                    ) : (
                      <table className="w-full text-sm text-left">
                        <thead>
                          <tr className="border-b border-[#E5E7EB] text-xs text-[#6B7280]">
                            <th className="py-2 pr-4">Событие</th>
                            <th className="py-2 pr-4">Объект</th>
                            <th className="py-2 pr-4">Баллы</th>
                            <th className="py-2">Дата (ЯКТ)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {cabinet.point_events.map((ev) => (
                            <tr key={ev.id} className="border-b border-[#F3F4F6]">
                              <td className="py-2.5 pr-4 font-medium">
                                {EVENT_LABELS[ev.event_type] || ev.event_type}
                              </td>
                              <td className="py-2.5 pr-4 text-[#4B5563]">#{ev.entity_id}</td>
                              <td className="py-2.5 pr-4 font-bold text-emerald-700">
                                +{ev.points}
                              </td>
                              <td className="py-2.5 text-xs text-[#6B7280]">
                                {formatYakutskDate(ev.created_at)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </section>
                )}
              </>
            )}
          </>
        )}
      </div>
    </PageShell>
  );
}
