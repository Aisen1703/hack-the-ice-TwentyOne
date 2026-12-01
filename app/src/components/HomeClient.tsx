"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bus,
  CheckCircle2,
  Construction,
  HeartHandshake,
  House,
  Leaf,
  Lightbulb,
  MapPin,
  Trees,
  Vote,
  type LucideIcon,
} from "lucide-react";
import { PageShell } from "./PageShell";
import { SurveyCard } from "./SurveyCard";
import { IdeaVoteCard } from "./IdeaVoteCard";
import { DistrictMap } from "./DistrictMap";
import { StatusBadge } from "./StatusBadge";
import { StateNotice } from "./StateNotice";
import {
  fetchDistricts,
  fetchIdeas,
  fetchIdeasMap,
  fetchResults,
  fetchSurveys,
  supportIdea,
  type DistrictOut,
  type IdeaMapPinOut,
  type IdeaOut,
  type SurveyOut,
} from "@/lib/api";
import { formatUserError } from "@/lib/errors";
import { CATEGORIES, pickLang, t, tf, type CategoryMeta } from "@/lib/i18n";
import { formatYakutskDate } from "@/lib/voting-dates";
import { useAccessibility } from "@/providers/AccessibilityProvider";
import { useApp } from "@/providers/AppProvider";

type Settled<T> = { ok: true; value: T } | { ok: false; reason: unknown };
interface HomeData {
  surveys: Settled<SurveyOut[]>;
  ideas: Settled<IdeaOut[]>;
  results: Settled<SurveyOut[]>;
  districts: Settled<DistrictOut[]>;
  pins: Settled<IdeaMapPinOut[]>;
}

const settle = <T,>(r: PromiseSettledResult<T>): Settled<T> =>
  r.status === "fulfilled" ? { ok: true, value: r.value } : { ok: false, reason: r.reason };

const SPHERE_ICONS: Record<CategoryMeta["code"], LucideIcon> = {
  roads: Construction,
  transport: Bus,
  improvement: Trees,
  housing: House,
  social: HeartHandshake,
  ecology: Leaf,
};
const HIDDEN_IDEA_STATUSES = new Set(["pending_moderation", "rejected", "merged"]);

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="yak-section-title">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-12 items-center gap-1.5 text-base font-semibold text-yak-primary hover:underline">
      {children}
      <ArrowRight size={18} aria-hidden />
    </Link>
  );
}

export function HomeClient() {
  const router = useRouter();
  const { lang, user, authReady } = useApp();
  const a11y = useAccessibility();
  const bigFont = a11y.enabled && a11y.fontSize > 100;
  const [data, setData] = useState<HomeData | null>(null);
  const [supportingId, setSupportingId] = useState<number | null>(null);
  const [supportError, setSupportError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setData(null);
    const [surveys, ideas, results, districts, pins] = await Promise.allSettled([
      fetchSurveys(),
      fetchIdeas(),
      fetchResults(),
      fetchDistricts(),
      fetchIdeasMap(),
    ]);
    setData({
      surveys: settle(surveys),
      ideas: settle(ideas),
      results: settle(results),
      districts: settle(districts),
      pins: settle(pins),
    });
  }, []);

  // Reload when auth is known / changes: already_voted and supported_by_me depend on the session.
  useEffect(() => {
    if (authReady) load();
  }, [authReady, user?.id, load]);

  function updateSurvey(next: SurveyOut) {
    setData((d) =>
      d && d.surveys.ok
        ? { ...d, surveys: { ok: true, value: d.surveys.value.map((s) => (s.id === next.id ? next : s)) } }
        : d
    );
  }

  async function handleSupport(ideaId: number) {
    if (!user) {
      router.push("/login?next=/");
      return;
    }
    setSupportError(null);
    setSupportingId(ideaId);
    try {
      const res = await supportIdea(ideaId);
      setData((d) =>
        d && d.ideas.ok
          ? {
              ...d,
              ideas: {
                ok: true,
                value: d.ideas.value.map((i) =>
                  i.id === ideaId ? { ...i, support_count: res.support_count, supported_by_me: res.supported_by_me } : i
                ),
              },
            }
          : d
      );
    } catch (err) {
      setSupportError(formatUserError(err, lang, "support"));
    } finally {
      setSupportingId(null);
    }
  }

  const errorNotice = (reason: unknown) => (
    <StateNotice
      variant="error"
      title={t(lang, "stateErrorTitle")}
      text={formatUserError(reason, lang)}
      action={
        <button type="button" onClick={load} className="yak-button yak-button--primary">
          {t(lang, "stateRetry")}
        </button>
      }
    />
  );

  const surveys = data?.surveys.ok ? data.surveys.value : [];
  const mainSurvey =
    surveys.find((s) => s.is_protected) ?? surveys.find((s) => s.id === 1) ?? surveys.find((s) => s.status === "active");
  const ideas = data?.ideas.ok ? data.ideas.value.filter((i) => !HIDDEN_IDEA_STATUSES.has(i.status)) : [];
  const topIdeas = [...ideas].sort((a, b) => b.support_count - a.support_count).slice(0, 4);
  const results = data?.results.ok ? data.results.value.filter((r) => r.id !== mainSurvey?.id).slice(0, 3) : [];
  const pins = data?.pins.ok ? data.pins.value : [];
  const stats = [
    { Icon: Lightbulb, value: ideas.length, label: t(lang, "homeStatIdeas") },
    { Icon: Vote, value: surveys.reduce((sum, s) => sum + s.total_votes, 0), label: t(lang, "homeStatVotes") },
    {
      Icon: CheckCircle2,
      value: data?.results.ok ? data.results.value.filter((r) => r.implementation_status === "completed").length : 0,
      label: t(lang, "homeStatDone"),
    },
    // Owner decision: districts instead of "active residents" so the showcase never shows a bare 0.
    { Icon: MapPin, value: (data?.districts.ok && data.districts.value.length) || 15, label: t(lang, "homeStatDistricts") },
  ];
  const steps = [
    { n: "01", title: t(lang, "homeStep1Title"), text: t(lang, "homeStep1Text"), href: "/propose", cta: t(lang, "navProposeShort") },
    { n: "02", title: t(lang, "homeStep2Title"), text: t(lang, "homeStep2Text"), href: "/votes", cta: t(lang, "heroCtaVotes") },
    { n: "03", title: t(lang, "homeStep3Title"), text: t(lang, "homeStep3Text"), href: "/results", cta: t(lang, "homeResultsAll") },
  ];

  return (
    <PageShell>
      <div className="yak-container space-y-14 py-6 sm:py-8">
        {/* Hero */}
        <section className="yak-hero px-6 py-10 sm:px-10 sm:py-14 lg:px-14">
          <div
            aria-hidden
            data-decorative-media="true"
            className="yak-ornament absolute inset-y-0 right-0 hidden w-1/2 md:block"
          />
          <div aria-hidden data-decorative-media="true" className="yak-ornament absolute inset-x-0 bottom-0 h-12 md:hidden" />
          <div className="relative max-w-3xl space-y-5">
            <p className="text-base font-semibold text-white/85">{t(lang, "heroEyebrow")}</p>
            <h1 className="text-[1.625rem] font-extrabold leading-8 break-words sm:text-[2.75rem] sm:leading-[3.25rem]">
              {t(lang, "heroTitle")}
            </h1>
            <p className="max-w-2xl text-lg text-white/90">{t(lang, "heroDesc")}</p>
            <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap">
              <Link href="/propose" className="yak-button yak-button--white px-6 text-lg">
                <Lightbulb size={20} aria-hidden />
                {t(lang, "heroCtaPropose")}
              </Link>
              <Link href="/votes" className="yak-button yak-button--on-dark px-6 text-lg">
                {t(lang, "heroCtaVotes")}
              </Link>
            </div>
          </div>
        </section>

        {/* Voting: protected survey #1 + results and decisions */}
        <Section title={t(lang, "homeVotingTitle")} action={<MoreLink href="/votes">{t(lang, "surveysSectionTitle")}</MoreLink>}>
          {!data ? (
            <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
              <div className="yak-skeleton h-[440px]" />
              <div className="yak-skeleton h-[440px]" />
            </div>
          ) : (
            <div className="grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
              {!data.surveys.ok ? (
                errorNotice(data.surveys.reason)
              ) : mainSurvey ? (
                <SurveyCard key={mainSurvey.id} survey={mainSurvey} onUpdated={updateSurvey} />
              ) : (
                <StateNotice variant="empty" title={t(lang, "stateEmptyTitle")} text={t(lang, "homeVotingEmpty")} />
              )}

              <aside className="yak-card flex flex-col gap-4 p-5 sm:p-6">
                <h3 className="text-xl font-bold text-yak-text">{t(lang, "homeResultsTitle")}</h3>
                {!data.results.ok ? (
                  <p role="alert" className="text-base text-yak-danger">{formatUserError(data.results.reason, lang)}</p>
                ) : results.length === 0 ? (
                  <p className="text-base text-yak-text-2">{t(lang, "homeResultsEmpty")}</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-yak-border">
                    {results.map((r) => {
                      const top = [...r.options].sort((a, b) => b.percent - a.percent)[0];
                      return (
                        <li key={r.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                          {r.implementation_status && <StatusBadge status={r.implementation_status} />}
                          <p className="line-clamp-2 text-base font-semibold text-yak-text break-words">
                            {pickLang(lang, r.question, r.question_sah)}
                          </p>
                          {top && (
                            <div className="space-y-1">
                              <div className="flex items-start justify-between gap-2 text-sm">
                                <span className="min-w-0 text-yak-text-2 break-words">{pickLang(lang, top.text, top.text_sah)}</span>
                                <span className="shrink-0 font-bold text-yak-primary">{top.percent}%</span>
                              </div>
                              <div className="yak-bar" aria-hidden>
                                <div className="yak-bar-fill" style={{ width: `${Math.min(100, top.percent)}%` }} />
                              </div>
                            </div>
                          )}
                          <p className="text-sm text-yak-text-2">
                            {tf(lang, "surveyTotalVotes", { n: r.total_votes })} · {formatYakutskDate(r.ends_at)}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="mt-auto">
                  <MoreLink href="/results">{t(lang, "homeResultsAll")}</MoreLink>
                </div>
              </aside>
            </div>
          )}
        </Section>

        {/* Citizen initiatives 2x2 */}
        <Section title={t(lang, "homeIdeasTitle")} action={<MoreLink href="/votes">{t(lang, "homeIdeasAll")}</MoreLink>}>
          {supportError && (
            <p role="alert" className="rounded-lg border border-yak-warning/40 bg-yak-warning-bg p-3 text-base font-semibold text-yak-warning">
              {supportError}
            </p>
          )}
          {!data ? (
            <div className="grid gap-5 md:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="yak-skeleton h-[280px]" />
              ))}
            </div>
          ) : !data.ideas.ok ? (
            errorNotice(data.ideas.reason)
          ) : topIdeas.length === 0 ? (
            <StateNotice
              variant="empty"
              title={t(lang, "homeIdeasEmptyTitle")}
              text={t(lang, "homeIdeasEmptyText")}
              action={
                <Link href="/propose" className="yak-button yak-button--primary">
                  {t(lang, "navProposeShort")}
                </Link>
              }
            />
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {topIdeas.map((idea) => (
                <IdeaVoteCard
                  key={idea.id}
                  idea={idea}
                  supporting={supportingId === idea.id}
                  onSupport={handleSupport}
                  onOpenDetail={(id) => router.push(`/votes?idea=${id}`)}
                />
              ))}
            </div>
          )}
        </Section>

        {/* Together we change Yakutsk: 4 counters */}
        <Section title={t(lang, "homeStatsTitle")}>
          <div className={`grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 ${bigFont ? "lg:grid-cols-2" : "lg:grid-cols-4"}`}>
            {stats.map(({ Icon, value, label }) =>
              !data ? (
                <div key={label} className="yak-skeleton h-[136px]" />
              ) : (
                <div key={label} className="yak-card flex items-center gap-4 p-5">
                  <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-yak-primary-50 text-yak-primary">
                    <Icon size={24} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[2rem] font-extrabold leading-10 text-yak-text">{value.toLocaleString("ru-RU")}</p>
                    <p className="text-base text-yak-text-2 break-words">{label}</p>
                  </div>
                </div>
              )
            )}
          </div>
        </Section>

        {/* Spheres 3x2 */}
        <Section title={t(lang, "homeSpheresTitle")}>
          <p className="-mt-2 text-lg text-yak-text-2">{t(lang, "homeSpheresDesc")}</p>
          <div className={`grid gap-4 sm:grid-cols-2 ${bigFont ? "lg:grid-cols-2" : "lg:grid-cols-3"}`}>
            {CATEGORIES.map((c) => {
              const Icon = SPHERE_ICONS[c.code];
              return (
                <Link
                  key={c.code}
                  href={`/votes?category=${c.code}`}
                  className="yak-card yak-card--interactive group relative flex flex-col items-start gap-3 p-5 no-underline sm:flex-row sm:gap-4"
                >
                  <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-yak-primary-50 text-yak-primary">
                    <Icon size={24} />
                  </span>
                  <span className="min-w-0 flex-1 space-y-1 self-stretch">
                    <span className="block pr-8 text-lg font-bold text-yak-text break-words group-hover:text-yak-primary sm:pr-0">
                      {lang === "sah" ? c.sah : c.ru}
                    </span>
                    <span className="block text-base text-yak-text-2">{lang === "sah" ? c.descSah : c.descRu}</span>
                  </span>
                  <ArrowRight size={20} aria-hidden className="absolute right-5 top-5 shrink-0 text-yak-primary sm:static sm:mt-1" />
                </Link>
              );
            })}
          </div>
        </Section>

        {/* Map preview */}
        <Section title={t(lang, "homeMapTitle")} action={<MoreLink href="/map">{t(lang, "homeMapOpen")}</MoreLink>}>
          <p className="-mt-2 text-lg text-yak-text-2">{t(lang, "homeMapDesc")}</p>
          {!data ? (
            <div className="yak-skeleton h-[380px]" />
          ) : !data.pins.ok ? (
            errorNotice(data.pins.reason)
          ) : (
            <div className="grid items-start gap-5 lg:grid-cols-[2fr_1fr]">
              <DistrictMap
                pins={pins}
                districts={data.districts.ok ? data.districts.value : []}
                onSelect={(pin) => router.push(`/votes?idea=${pin.id}`)}
                className="h-[260px] sm:h-[380px]"
              />
              <aside className="yak-card flex flex-col gap-3 p-5">
                <h3 className="text-lg font-bold text-yak-text">{t(lang, "homeMapListTitle")}</h3>
                {pins.length === 0 ? (
                  <p className="text-base text-yak-text-2">{t(lang, "homeIdeasEmptyText")}</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-yak-border">
                    {[...pins]
                      .sort((a, b) => b.id - a.id)
                      .slice(0, 4)
                      .map((p) => (
                        <li key={p.id} className="py-2.5 first:pt-0">
                          <Link href={`/votes?idea=${p.id}`} className="group block space-y-1">
                            <StatusBadge status={p.status} />
                            <span className="line-clamp-2 block text-base font-semibold text-yak-text break-words group-hover:text-yak-primary">
                              {pickLang(lang, p.title, p.title_sah)}
                            </span>
                            <span className="flex items-center gap-1 text-sm text-yak-text-2">
                              <MapPin size={14} aria-hidden className="shrink-0" />
                              {pickLang(lang, p.district_label, p.district_label_sah)}
                            </span>
                          </Link>
                        </li>
                      ))}
                  </ul>
                )}
                <Link href="/map" className="yak-button yak-button--secondary mt-auto w-full">
                  {t(lang, "homeMapOpen")}
                </Link>
              </aside>
            </div>
          )}
        </Section>

        {/* Steps 01 / 02 / 03 */}
        <Section title={t(lang, "homeStepsTitle")}>
          <ol className="grid gap-4 md:grid-cols-3">
            {steps.map((s) => (
              <li key={s.n} className="yak-card flex flex-col gap-3 p-6">
                <span aria-hidden className="text-[2.5rem] font-extrabold leading-none text-yak-primary">
                  {s.n}
                </span>
                <h3 className="text-xl font-bold text-yak-text">{s.title}</h3>
                <p className="flex-1 text-base text-yak-text-2">{s.text}</p>
                <MoreLink href={s.href}>{s.cta}</MoreLink>
              </li>
            ))}
          </ol>
        </Section>
      </div>
    </PageShell>
  );
}
