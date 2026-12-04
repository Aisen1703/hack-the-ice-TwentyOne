"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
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
import {
  fetchDistricts,
  fetchIdeas,
  fetchSurveys,
  type DistrictOut,
  type IdeaOut,
  type SurveyOut,
} from "@/lib/api";
import { CATEGORIES, t, type CategoryMeta } from "@/lib/i18n";
import { useAccessibility } from "@/providers/AccessibilityProvider";
import { useApp } from "@/providers/AppProvider";

interface HomeData {
  surveys: SurveyOut[];
  ideas: IdeaOut[];
  districts: DistrictOut[];
}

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
  const { lang } = useApp();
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
      surveys: surveys.status === "fulfilled" ? surveys.value : [],
      ideas: ideas.status === "fulfilled" ? ideas.value : [],
      districts: districts.status === "fulfilled" ? districts.value : [],
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const surveys = data?.surveys ?? [];
  const ideas = data
    ? data.ideas.filter((i) => !HIDDEN_IDEA_STATUSES.has(i.status))
    : [];
  const districts = data?.districts ?? [];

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
          </div>
        </div>

        {/* Bottom carved blue Yakut wave ornament */}
        <div aria-hidden="true" data-decorative-media="true" className="yak-wave-ornament mt-4" />
      </div>
    </PageShell>
  );
}
