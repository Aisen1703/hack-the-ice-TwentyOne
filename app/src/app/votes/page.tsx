"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Lock, Search, ShieldAlert, Vote } from "lucide-react";
import { PageShell } from "@/components/PageShell";
import { IdeaVoteCard } from "@/components/IdeaVoteCard";
import { IdeaDetailDialog } from "@/components/IdeaDetailDialog";
import {
  ApiError,
  castVote,
  fetchDistricts,
  fetchIdeas,
  fetchSurveys,
  supportIdea,
  type DistrictOut,
  type IdeaOut,
  type SurveyOut,
} from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { CATEGORIES, categoryLabel, pickLang, t } from "@/lib/i18n";
import { formatUserError } from "@/lib/errors";
import { formatYakutskDate, remainingDaysFromIso } from "@/lib/voting-dates";

function VotesContent() {
  const searchParams = useSearchParams();
  const { lang, user, refreshUser } = useApp();

  const [districts, setDistricts] = useState<DistrictOut[]>([]);
  const [surveys, setSurveys] = useState<SurveyOut[]>([]);
  const [ideas, setIdeas] = useState<IdeaOut[]>([]);
  const [loading, setLoading] = useState(true);

  const [districtId, setDistrictId] = useState<string>("all");
  const [category, setCategory] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [mineOnly, setMineOnly] = useState<boolean>(false);

  const [selectedIdeaId, setSelectedIdeaId] = useState<number | null>(null);
  const [supportingId, setSupportingId] = useState<number | null>(null);
  const [votingSurveyId, setVotingSurveyId] = useState<number | null>(null);

  const [voteFeedback, setVoteFeedback] = useState<
    Record<number, { type: "ok" | "conflict" | "error"; text: string }>
  >({});
  const [supportError, setSupportError] = useState<string | null>(null);

  // Load districts once and apply query params
  useEffect(() => {
    fetchDistricts()
      .then((list) => {
        setDistricts(list);
        const qDist = searchParams.get("district");
        if (qDist) {
          const byId = list.find((d) => String(d.id) === qDist);
          const bySlug = list.find((d) => d.slug === qDist);
          const byLabel = list.find((d) => d.label === qDist);
          const match = byId || bySlug || byLabel;
          if (match) setDistrictId(String(match.id));
        }
      })
      .catch(() => {});

    if (searchParams.get("mine") === "true") {
      setMineOnly(true);
    }
    const qIdea = searchParams.get("idea");
    if (qIdea && Number.isFinite(Number(qIdea))) {
      setSelectedIdeaId(Number(qIdea));
    }
  }, [searchParams]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const distNum = districtId !== "all" ? Number(districtId) : undefined;
      const catVal = category !== "all" ? category : undefined;
      const stVal = statusFilter !== "all" ? statusFilter : undefined;

      const [surveyRows, ideaRows] = await Promise.all([
        fetchSurveys({ district_id: distNum, category: catVal }),
        fetchIdeas({
          district_id: distNum,
          category: catVal,
          status: stVal,
          q: searchQuery || undefined,
          mine: mineOnly && Boolean(user),
        }),
      ]);
      setSurveys(surveyRows);
      setIdeas(ideaRows);
    } catch {
      // keep previous list if transient error
    } finally {
      setLoading(false);
    }
  }, [districtId, category, statusFilter, searchQuery, mineOnly, user]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadData]);

  async function handleSurveyVote(surveyId: number, optionId: number) {
    if (!user) {
      setVoteFeedback((prev) => ({
        ...prev,
        [surveyId]: {
          type: "error",
          text: "Для голосования войдите по телефону (SMS) или через ЕСИА.",
        },
      }));
      return;
    }
    setVotingSurveyId(surveyId);
    try {
      const res = await castVote(surveyId, optionId);
      setSurveys((prev) => prev.map((s) => (s.id === surveyId ? res.survey : s)));
      setVoteFeedback((prev) => ({
        ...prev,
        [surveyId]: {
          type: "ok",
          text: `${res.message}${
            res.points_awarded > 0 ? ` Начислено +${res.points_awarded} балла.` : ""
          }`,
        },
      }));
      await refreshUser();
    } catch (err) {
      const isConflict = err instanceof ApiError && err.status === 409;
      setVoteFeedback((prev) => ({
        ...prev,
        [surveyId]: {
          type: isConflict ? "conflict" : "error",
          text: formatUserError(err, lang, "vote"),
        },
      }));
    } finally {
      setVotingSurveyId(null);
    }
  }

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
          i.id === ideaId
            ? { ...i, support_count: res.support_count, supported_by_me: res.supported_by_me }
            : i
        )
      );
    } catch (err) {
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

  const hasFilters =
    districtId !== "all" ||
    category !== "all" ||
    statusFilter !== "all" ||
    searchQuery.trim().length > 0 ||
    mineOnly;

  return (
    <div className="yak-container py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#111827]">
          {t(lang, "votesPageTitle")}
        </h1>
        <Link href="/propose" className="yak-button bg-[#0052CC] text-white hover:bg-[#0043A8]">
          {t(lang, "navPropose")}
        </Link>
      </div>

      {/* Filters bar */}
      <section className="yak-card space-y-3" aria-label="Фильтры">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B7280] pointer-events-none"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(lang, "searchPlaceholder")}
              aria-label={t(lang, "searchPlaceholder")}
              className="yak-field pl-10 text-sm"
            />
          </div>

          <select
            aria-label="Округ Якутска"
            className="yak-field text-sm"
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

          <select
            aria-label="Сфера"
            className="yak-field text-sm"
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
            aria-label="Статус"
            className="yak-field text-sm"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">{t(lang, "allStatuses")}</option>
            <option value="voting">Голосование</option>
            <option value="published">Опубликовано</option>
            <option value="planned">В плане работ</option>
            <option value="in_progress">В работе</option>
            <option value="completed">Реализовано</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <label className="inline-flex items-center gap-2 cursor-pointer text-[#0052CC] font-medium">
            <input
              type="checkbox"
              checked={mineOnly}
              onChange={(e) => setMineOnly(e.target.checked)}
              className="w-4 h-4 accent-[#0052CC]"
            />
            <span>{t(lang, "mineOnly")}</span>
          </label>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs text-[#0052CC] underline cursor-pointer"
            >
              {t(lang, "resetFilters")}
            </button>
          )}
        </div>
      </section>

      {/* Active & Pinned Official Surveys */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-[#111827] flex items-center gap-2">
            <Vote size={22} className="text-[#0052CC]" />
            <span>
              {t(lang, "surveysSectionTitle")} ({surveys.length})
            </span>
          </h2>
        </div>

        {surveys.length === 0 ? (
          <div className="yak-card text-sm text-[#6B7280]">{t(lang, "emptyList")}</div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {surveys.map((s) => {
              const fb = voteFeedback[s.id];
              const daysLeft = remainingDaysFromIso(s.ends_at);
              return (
                <article
                  key={s.id}
                  className={`yak-card space-y-3 ${
                    s.is_protected ? "border-2 border-[#0052CC] bg-[#F5F9FF]" : ""
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {s.is_protected && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#0052CC] text-white font-semibold">
                        <Lock size={12} />
                        {t(lang, "pinnedProtected")}
                      </span>
                    )}
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-semibold ${
                        s.status === "active"
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-slate-200 text-slate-800"
                      }`}
                    >
                      {s.status === "active"
                        ? `${t(lang, "activeVoting")} (${daysLeft} дн.)`
                        : t(lang, "closedVoting")}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#F3F4F6] text-[#374151]">
                      {categoryLabel(lang, s.category)}
                    </span>
                    {s.district_label && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#F3F4F6] text-[#4B5563]">
                        {pickLang(lang, s.district_label, s.district_label_sah)}
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-[#111827]">
                      {pickLang(lang, s.question, s.question_sah)}
                    </h3>
                    {s.description && (
                      <p className="text-sm text-[#4B5563] mt-1">
                        {pickLang(lang, s.description, s.description_sah)}
                      </p>
                    )}
                  </div>

                  {fb && (
                    <div
                      role="alert"
                      className={`p-3 rounded-xl text-xs font-semibold flex items-start gap-2 ${
                        fb.type === "ok"
                          ? "bg-emerald-50 border border-emerald-300 text-emerald-900"
                          : fb.type === "conflict"
                          ? "bg-red-50 border-2 border-red-400 text-red-900"
                          : "bg-amber-50 border border-amber-300 text-amber-900"
                      }`}
                    >
                      {fb.type === "conflict" ? (
                        <ShieldAlert size={16} className="shrink-0 mt-0.5" />
                      ) : fb.type === "ok" ? (
                        <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                      )}
                      <span>{fb.text}</span>
                    </div>
                  )}

                  <div className="space-y-2">
                    {s.options.map((opt) => {
                      const isChosen = s.user_voted_option_id === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={votingSurveyId === s.id || s.status !== "active"}
                          onClick={() => handleSurveyVote(s.id, opt.id)}
                          className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                            isChosen
                              ? "border-[#0052CC] bg-[#EBF3FF]"
                              : "border-[#D1D5DB] bg-white hover:border-[#0052CC]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-sm font-semibold">
                            <span>
                              {pickLang(lang, opt.text, opt.text_sah)}{" "}
                              {isChosen ? "✓" : ""}
                            </span>
                            <span className="text-[#0052CC]">
                              {opt.percent}% ({opt.votes_count})
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 rounded-full bg-[#E5E7EB] overflow-hidden">
                            <div
                              className="h-full bg-[#0052CC] rounded-full transition-all"
                              style={{ width: `${Math.min(100, opt.percent)}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB] text-xs text-[#6B7280]">
                    <span>
                      Голосов: <strong>{s.total_votes}</strong> · до{" "}
                      {formatYakutskDate(s.ends_at)} (ЯКТ)
                    </span>
                    <div className="flex items-center gap-3">
                      {s.already_voted && (
                        <span className="text-emerald-700 font-semibold">
                          ✓ {t(lang, "alreadyVoted")} (+2 балла)
                        </span>
                      )}
                      {s.idea_id && (
                        <button
                          type="button"
                          onClick={() => setSelectedIdeaId(s.idea_id)}
                          className="text-[#0052CC] font-semibold underline cursor-pointer"
                        >
                          Обсуждение идеи #{s.idea_id}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Citizen Initiatives Feed */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-[#111827]">
          {t(lang, "ideasSectionTitle")} ({ideas.length})
        </h2>

        {supportError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold flex items-center gap-2"
          >
            <AlertTriangle size={16} className="shrink-0" />
            <span>{supportError}</span>
          </div>
        )}

        {loading ? (
          <div className="yak-card text-sm text-[#6B7280]">{t(lang, "loading")}</div>
        ) : ideas.length === 0 ? (
          <div className="yak-card p-8 text-center space-y-3">
            <p className="text-sm text-[#4B5563]">{t(lang, "emptyList")}</p>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="yak-button bg-[#0052CC] text-white text-sm"
              >
                {t(lang, "resetFilters")}
              </button>
            )}
          </div>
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

      <IdeaDetailDialog
        ideaId={selectedIdeaId}
        open={selectedIdeaId !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSelectedIdeaId(null);
        }}
        onIdeaUpdated={loadData}
      />
    </div>
  );
}

export default function VotesPage() {
  return (
    <PageShell>
      <Suspense fallback={<div className="yak-container py-10">Загрузка...</div>}>
        <VotesContent />
      </Suspense>
    </PageShell>
  );
}
