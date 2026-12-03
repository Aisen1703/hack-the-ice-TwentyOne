"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Bus,
  Dumbbell,
  GraduationCap,
  HeartPulse,
  Leaf,
  Route,
  ShieldCheck,
  Trees,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { PageShell } from "./PageShell";
import { SurveyCard } from "./SurveyCard";
import { StateNotice } from "./StateNotice";
import {
  fetchDistricts,
  fetchIdeas,
  fetchSurveys,
  type DistrictOut,
  type IdeaOut,
  type SurveyOut,
} from "@/lib/api";
import { formatUserError } from "@/lib/errors";
import { CATEGORIES, t, type CategoryMeta } from "@/lib/i18n";
import { useAccessibility } from "@/providers/AccessibilityProvider";
import { useApp } from "@/providers/AppProvider";

type Settled<T> = { ok: true; value: T } | { ok: false; reason: unknown };
interface HomeData {
  surveys: Settled<SurveyOut[]>;
  ideas: Settled<IdeaOut[]>;
  districts: Settled<DistrictOut[]>;
}

const settle = <T,>(r: PromiseSettledResult<T>): Settled<T> =>
  r.status === "fulfilled" ? { ok: true, value: r.value } : { ok: false, reason: r.reason };

const SPHERE_ICONS: Record<CategoryMeta["code"], LucideIcon> = {
  roads: Route,
  transport: Bus,
  housing: Zap,
  improvement: Trees,
  ecology: Leaf,
  accessibility: Users,
  education: GraduationCap,
  social: HeartPulse,
  culture: BookOpen,
  sport: Dumbbell,
  business: Briefcase,
  safety: ShieldCheck,
};

const HIDDEN_IDEA_STATUSES = new Set(["pending_moderation", "rejected", "merged"]);

export function HomeClient() {
  const { lang, user, authReady } = useApp();
  const a11y = useAccessibility();
  const bigFont = a11y.enabled && a11y.fontSize > 100;

  const [data, setData] = useState<HomeData | null>(null);

  const load = useCallback(async () => {
    setData(null);
    const [surveys, ideas, districts] = await Promise.allSettled([
      fetchSurveys(),
      fetchIdeas(),
      fetchDistricts(),
    ]);
    setData({
      surveys: settle(surveys),
      ideas: settle(ideas),
      districts: settle(districts),
    });
  }, []);

  // Reload when auth is known / changes: already_voted depends on the session.
  useEffect(() => {
    if (authReady) load();
  }, [authReady, user?.id, load]);

  function updateSurvey(next: SurveyOut) {
    setData((d) =>
      d && d.surveys.ok
        ? {
            ...d,
            surveys: {
              ok: true,
              value: d.surveys.value.map((s) => (s.id === next.id ? next : s)),
            },
          }
        : d
    );
  }

  const surveys = data?.surveys.ok ? data.surveys.value : [];
  const mainSurvey =
    surveys.find((s) => s.is_protected) ??
    surveys.find((s) => s.id === 1) ??
    surveys.find((s) => s.status === "active");
  const ideas = data?.ideas.ok
    ? data.ideas.value.filter((i) => !HIDDEN_IDEA_STATUSES.has(i.status))
    : [];
  const districts = data?.districts.ok ? data.districts.value : [];

  const stats = [
    { value: ideas.length, label: t(lang, "homeStatIdeas") },
    { value: CATEGORIES.length, label: t(lang, "homeStatSpheres") },
    { value: surveys.reduce((sum, s) => sum + s.total_votes, 0), label: t(lang, "homeStatVotes") },
    // Owner decision: districts instead of "active residents" so the showcase never shows a bare 0.
    { value: districts.length || 15, label: t(lang, "homeStatDistricts") },
  ];

  return (
    <PageShell>
      <div className="flex min-h-full flex-col justify-between">
        <div>
          {/* Top carved blue Yakut wave ornament */}
          <div aria-hidden="true" data-decorative-media="true" className="yak-wave-ornament" />

          <div className="relative z-10 mx-auto -mt-5 max-w-5xl space-y-8 px-4 pb-10 sm:-mt-7 sm:px-8">
            {/* White rounded welcome card with 4 live metrics */}
            <section
              aria-label={t(lang, "homeCardTitle")}
              className="rounded-2xl border border-yak-border bg-yak-surface p-5 shadow-yak-1 sm:p-8"
            >
              <div className="space-y-2">
                <h1 className="text-2xl font-bold leading-tight text-yak-text sm:text-[1.75rem]">
                  {t(lang, "homeCardTitle")}
                </h1>
                <p className="text-sm leading-relaxed text-yak-text-2 sm:text-base">
                  {t(lang, "homeCardSubtitle")}
                </p>
              </div>

              <div
                className={`mt-5 grid grid-cols-2 gap-4 border-t border-yak-border pt-5 ${
                  bigFont ? "sm:grid-cols-2" : "sm:grid-cols-4"
                }`}
              >
                {stats.map((stat) =>
                  !data ? (
                    <div key={stat.label} className="yak-skeleton h-16" />
                  ) : (
                    <div key={stat.label} className="text-center">
                      <p className="text-2xl font-extrabold leading-none tabular-nums text-yak-primary sm:text-[1.75rem]">
                        {stat.value.toLocaleString("ru-RU")}
                      </p>
                      <p className="mt-1.5 text-xs font-medium text-yak-text-2 break-words sm:text-sm">
                        {stat.label}
                      </p>
                    </div>
                  )
                )}
              </div>
            </section>

            {/* 12 canonical directions grid (3x4 on desktop, 2 columns on mobile) */}
            <section aria-labelledby="home-directions-heading" className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="home-directions-heading" className="text-xl font-bold text-yak-text sm:text-2xl">
                  {t(lang, "homeWhereStart")}
                </h2>
                <span className="text-sm font-medium text-yak-text-2">
                  {t(lang, "homeDirectionsCount")}
                </span>
              </div>

              <div
                className={`grid grid-cols-2 gap-3 sm:gap-4 ${
                  bigFont ? "lg:grid-cols-2" : "lg:grid-cols-3"
                }`}
              >
                {CATEGORIES.map((c) => {
                  const Icon = SPHERE_ICONS[c.code];
                  return (
                    <Link
                      key={c.code}
                      href={`/votes?category=${c.code}`}
                      className="group flex min-h-[84px] items-start gap-3 rounded-xl border border-yak-border bg-yak-surface p-4 text-left no-underline shadow-yak-1 transition-all hover:border-yak-primary/50 hover:shadow-yak-2 sm:p-5"
                    >
                      <Icon size={22} aria-hidden className="mt-0.5 shrink-0 text-yak-primary" />
                      <span className="min-w-0 text-sm font-semibold leading-snug text-yak-text break-words group-hover:text-yak-primary sm:text-base">
                        {lang === "sah" ? c.sah : c.ru}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>

            {/* Solution 2A: Pinned Protected Survey #1 directly below the 12 directions */}
            <section aria-labelledby="home-survey-heading" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="home-survey-heading" className="text-xl font-bold text-yak-text sm:text-2xl">
                  {t(lang, "homeVotingTitle")}
                </h2>
                <Link
                  href="/votes"
                  className="inline-flex min-h-12 items-center gap-1.5 text-sm font-semibold text-yak-primary hover:underline sm:text-base"
                >
                  <span>{t(lang, "surveysSectionTitle")}</span>
                  <ArrowRight size={18} aria-hidden />
                </Link>
              </div>

              {!data ? (
                <div className="yak-skeleton h-[320px]" />
              ) : !data.surveys.ok ? (
                <StateNotice
                  variant="error"
                  title={t(lang, "stateErrorTitle")}
                  text={formatUserError(data.surveys.reason, lang)}
                  action={
                    <button type="button" onClick={load} className="yak-button yak-button--primary">
                      {t(lang, "stateRetry")}
                    </button>
                  }
                />
              ) : mainSurvey ? (
                <SurveyCard key={mainSurvey.id} survey={mainSurvey} onUpdated={updateSurvey} />
              ) : (
                <StateNotice
                  variant="empty"
                  title={t(lang, "stateEmptyTitle")}
                  text={t(lang, "homeVotingEmpty")}
                />
              )}
            </section>
          </div>
        </div>

        {/* Bottom carved blue Yakut wave ornament */}
        <div aria-hidden="true" data-decorative-media="true" className="yak-wave-ornament mt-4" />
      </div>
    </PageShell>
  );
}
