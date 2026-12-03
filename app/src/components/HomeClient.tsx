"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Briefcase,
  Bus,
  CheckCircle2,
  Dumbbell,
  Leaf,
  Lightbulb,
  MapPin,
  Route,
  Trash2,
  Trees,
  Users,
  Vote,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { PageShell } from "./PageShell";
import { SurveyCard } from "./SurveyCard";
import { IdeaVoteCard } from "./IdeaVoteCard";
import { DistrictMap } from "./DistrictMap";
import { StatusBadge } from "./StatusBadge";
import { StateNotice } from "./StateNotice";
import { YakutskCrystalWatermark } from "./YakutskShieldLogo";
import {
  fetchDistricts,
  fetchIdeas,
  fetchIdeasMap,
  fetchResults,
  fetchSurveys,
  mediaUrl,
  supportIdea,
  type DistrictOut,
  type IdeaMapPinOut,
  type IdeaOut,
  type IdeaVoteType,
  type SurveyOut,
} from "@/lib/api";
import { formatUserError, isBlockedError } from "@/lib/errors";
import { CATEGORIES, categoryLabel, pickLang, t, tf, type CategoryMeta } from "@/lib/i18n";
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
  housing: Zap,
  transport: Bus,
  roads: Route,
  improvement: Trees,
  social: Users,
  business: Briefcase,
  ecology: Leaf,
  sport: Dumbbell,
};
const HIDDEN_IDEA_STATUSES = new Set(["pending_moderation", "rejected", "merged"]);
const FIGMA_RESULT_FALLBACKS = [
  "/images/result-park-figma.jpg",
  "/images/result-sidewalk-figma.jpg",
  "/images/result-busstop-figma.jpg",
];

function Section({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="yak-section-title">{title}</h2>
          {subtitle && <p className="text-base leading-relaxed text-yak-text-2">{subtitle}</p>}
        </div>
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
  const { lang, user, authReady, notifyBlockedSession } = useApp();
  const a11y = useAccessibility();
  const bigFont = a11y.enabled && a11y.fontSize > 100;

  const [data, setData] = useState<HomeData | null>(null);
  const [supportingId, setSupportingId] = useState<number | null>(null);
  const [supportError, setSupportError] = useState<string | null>(null);

  const [mapCategory, setMapCategory] = useState<string>("all");
  const [mapDistrictId, setMapDistrictId] = useState<string>("all");
  const [selectedPinId, setSelectedPinId] = useState<number | null>(null);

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

  // Reload when auth is known / changes: already_voted and my_vote depend on the session.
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

  async function handleVote(ideaId: number, voteType: IdeaVoteType) {
    if (!user) {
      router.push("/login?next=/");
      return;
    }
    setSupportError(null);
    setSupportingId(ideaId);
    try {
      const res = await supportIdea(ideaId, voteType);
      setData((d) =>
        d && d.ideas.ok
          ? {
              ...d,
              ideas: {
                ok: true,
                value: d.ideas.value.map((i) =>
                  i.id === ideaId
                    ? {
                        ...i,
                        support_count: res.support_count,
                        against_count: res.against_count,
                        supported_by_me: res.supported_by_me,
                        my_vote: res.my_vote,
                      }
                    : i
                ),
              },
            }
          : d
      );
    } catch (err) {
      if (isBlockedError(err)) {
        notifyBlockedSession(err);
        return;
      }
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
  const topIdeas = [...ideas]
    .sort((a, b) => b.support_count + (b.against_count ?? 0) - (a.support_count + (a.against_count ?? 0)))
    .slice(0, 3);

  const rawResults = data?.results.ok ? data.results.value : [];
  const realizedCards = [...rawResults]
    .sort((a, b) => Number(b.implementation_status === "completed") - Number(a.implementation_status === "completed"))
    .slice(0, 3);

  const districts = data?.districts.ok ? data.districts.value : [];
  const allPins = data?.pins.ok ? data.pins.value : [];
  const filteredPins = allPins.filter((p) => {
    if (mapCategory !== "all" && p.category !== mapCategory) return false;
    if (mapDistrictId !== "all" && String(p.district_id) !== mapDistrictId) return false;
    return true;
  });
  const activePin =
    filteredPins.find((p) => p.id === selectedPinId) ?? filteredPins[0] ?? null;

  const stats = [
    { Icon: Lightbulb, value: ideas.length, label: t(lang, "homeStatIdeas") },
    { Icon: Vote, value: surveys.reduce((sum, s) => sum + s.total_votes, 0), label: t(lang, "homeStatVotes") },
    {
      Icon: CheckCircle2,
      value: rawResults.filter((r) => r.implementation_status === "completed").length,
      label: t(lang, "homeStatDone"),
    },
    // Owner decision: districts instead of "active residents" so the showcase never shows a bare 0.
    { Icon: MapPin, value: districts.length || 15, label: t(lang, "homeStatDistricts") },
  ];

  return (
    <PageShell>
      {/* 1. Panoramic Hero */}
      <div className="yak-container pb-4 pt-6">
        <section className="yak-hero-card flex min-h-[460px] items-center rounded-xl lg:min-h-[540px]">
          <img
            src="/images/hero-yakutsk-figma.jpg"
            alt=""
            aria-hidden="true"
            data-decorative-media="true"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div aria-hidden="true" data-decorative-media="true" className="yak-hero-overlay absolute inset-0" />
          <div className="relative z-10 max-w-3xl space-y-5 px-6 py-12 sm:px-12 lg:px-14">
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-white/90 sm:text-sm">
              {t(lang, "heroKicker")}
            </p>
            <h1 className="max-w-3xl text-3xl font-bold leading-[1.12] text-white break-words sm:text-4xl lg:text-[48px]">
              {t(lang, "heroTitle")}
            </h1>
            <p className="text-base font-medium text-white/90 sm:text-lg">{t(lang, "heroTrustLine")}</p>
            <div className="pt-2">
              <Link
                href="/propose"
                className="yak-button yak-button--primary min-w-[260px] rounded-md px-7 text-base sm:text-lg"
              >
                {t(lang, "heroCtaPropose")}
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* 2. 4 Large Blue Statistics (no card borders, pure white background) */}
      <section className="yak-container pt-10 pb-12 lg:py-14" aria-label={t(lang, "homeStatsTitle")}>
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <p className="text-lg leading-snug text-yak-text lg:col-span-4">{t(lang, "homeStatsIntro")}</p>
          <div className={`grid grid-cols-2 gap-6 lg:col-span-8 ${bigFont ? "sm:grid-cols-2" : "sm:grid-cols-4"}`}>
            {stats.map(({ Icon, value, label }) =>
              !data ? (
                <div key={label} className="yak-skeleton h-[104px]" />
              ) : (
                <div key={label} className="flex flex-col items-center gap-2 text-center">
                  <Icon size={20} aria-hidden className="text-yak-text" />
                  <p className="text-4xl font-extrabold leading-none tabular-nums text-yak-primary lg:text-[46px]">
                    {value.toLocaleString("ru-RU")}
                  </p>
                  <p className="text-sm text-yak-text-2 break-words">{label}</p>
                </div>
              )
            )}
          </div>
        </div>
      </section>

      {/* 3. Pinned Protected Survey #1 (Q2=B: directly under 4 stats, above 8 spheres) */}
      <section className="yak-container py-12 lg:py-16">
        <Section title={t(lang, "homeVotingTitle")} action={<MoreLink href="/votes">{t(lang, "surveysSectionTitle")}</MoreLink>}>
          {!data ? (
            <div className="yak-skeleton h-[340px]" />
          ) : !data.surveys.ok ? (
            errorNotice(data.surveys.reason)
          ) : mainSurvey ? (
            <SurveyCard key={mainSurvey.id} survey={mainSurvey} onUpdated={updateSurvey} />
          ) : (
            <StateNotice variant="empty" title={t(lang, "stateEmptyTitle")} text={t(lang, "homeVotingEmpty")} />
          )}
        </Section>
      </section>

      {/* 4. 8 Urban Spheres 4x2 */}
      <section className="relative overflow-hidden bg-yak-band-bg py-12 lg:py-16">
        <YakutskCrystalWatermark className="absolute -bottom-16 -left-16 h-[380px] w-auto" />
        <div className="yak-container relative">
          <h2 className="yak-section-title mb-8">{t(lang, "homeSpheresHeading")}</h2>
          <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 ${bigFont ? "lg:grid-cols-2" : "lg:grid-cols-4"}`}>
            {CATEGORIES.map((c) => {
              const Icon = SPHERE_ICONS[c.code];
              return (
                <Link
                  key={c.code}
                  href={`/votes?category=${c.code}`}
                  className="group flex flex-col gap-3 rounded-xl border border-yak-border bg-yak-surface p-6 no-underline transition-all hover:border-yak-primary/50 hover:shadow-yak-2"
                >
                  <Icon size={24} aria-hidden className="shrink-0 text-yak-primary" />
                  <span className="text-lg font-semibold leading-snug text-yak-text break-words group-hover:text-yak-primary sm:text-[20px]">
                    {lang === "sah" ? c.sah : c.ru}
                  </span>
                  <span className="text-base leading-relaxed text-yak-text-2">
                    {lang === "sah" ? c.descSah : c.descRu}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Citizen Ideas Assessment (up to 3 wide cards with За / Против) */}
      <section className="yak-container py-12 lg:py-16">
        <Section
          title={t(lang, "homeIdeasHeading")}
          action={
            <Link
              href="/votes"
              className="yak-button rounded-md border-yak-border bg-yak-surface text-yak-text hover:border-yak-primary hover:text-yak-primary"
            >
              {t(lang, "homeIdeasViewAll")}
            </Link>
          }
        >
          {supportError && (
            <p role="alert" className="rounded-lg border border-yak-warning/40 bg-yak-warning-bg p-3 text-base font-semibold text-yak-warning">
              {supportError}
            </p>
          )}
          {!data ? (
            <div className="space-y-4">
              {[0, 1, 2].map((i) => (
                <div key={i} className="yak-skeleton h-[180px]" />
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
                <Link href="/propose" className="yak-button yak-button--primary rounded-md">
                  {t(lang, "navProposeShort")}
                </Link>
              }
            />
          ) : (
            <div className="space-y-4">
              {topIdeas.map((idea) => (
                <IdeaVoteCard
                  key={idea.id}
                  idea={idea}
                  supporting={supportingId === idea.id}
                  onVote={handleVote}
                  onOpenDetail={(id) => router.push(`/votes?idea=${id}`)}
                />
              ))}
            </div>
          )}
        </Section>
      </section>

      {/* 6. Yakutsk Project Map with filters, list, and selected card */}
      <section className="bg-yak-band-bg py-12 lg:py-16">
        <div className="yak-container space-y-6">
          <Section
            title={t(lang, "homeMapTitle")}
            subtitle={t(lang, "homeMapSubtitle")}
            action={
              <Link
                href="/results"
                className="yak-button rounded-md border-yak-border bg-yak-surface text-yak-text hover:border-yak-primary hover:text-yak-primary"
              >
                {t(lang, "homeMapAllResults")}
              </Link>
            }
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <select
                aria-label={t(lang, "proposeCategory")}
                value={mapCategory}
                onChange={(e) => setMapCategory(e.target.value)}
                className="yak-field text-base"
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
                value={mapDistrictId}
                onChange={(e) => setMapDistrictId(e.target.value)}
                className="yak-field text-base"
              >
                <option value="all">{t(lang, "allDistricts")}</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {pickLang(lang, d.label, d.label_sah)}
                  </option>
                ))}
              </select>

              <button
                type="button"
                aria-label={t(lang, "resetFilters")}
                title={t(lang, "resetFilters")}
                onClick={() => {
                  setMapCategory("all");
                  setMapDistrictId("all");
                  setSelectedPinId(null);
                }}
                className="yak-button yak-button--ghost w-full rounded-md sm:w-12 sm:px-0"
              >
                <Trash2 size={18} aria-hidden />
              </button>
            </div>

            {data?.pins.ok && (
              <p className="text-sm tabular-nums text-yak-text-2">
                {tf(lang, "homeMapProjectsCount", { n: filteredPins.length })}
              </p>
            )}

            {!data ? (
              <div className="yak-skeleton h-[460px]" />
            ) : !data.pins.ok ? (
              errorNotice(data.pins.reason)
            ) : (
              <div className="grid items-start gap-6 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-8">
                  <div className="overflow-hidden rounded-xl border border-yak-border bg-yak-surface">
                    <DistrictMap
                      pins={filteredPins}
                      selectedId={activePin?.id ?? null}
                      onSelect={(pin) => setSelectedPinId(pin.id)}
                      districts={districts}
                      className="h-[300px] sm:h-[440px]"
                    />
                  </div>
                  <p className="text-sm text-yak-text-2">{t(lang, "homeMapHint")}</p>

                  {activePin && (
                    <div className="flex flex-col justify-between gap-3 rounded-xl border border-yak-border bg-yak-surface p-5 sm:flex-row sm:items-center">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-yak-primary">
                            {categoryLabel(lang, activePin.category)}
                          </span>
                          <StatusBadge status={activePin.status} />
                        </div>
                        <p className="text-base font-bold text-yak-text break-words">
                          {pickLang(lang, activePin.title, activePin.title_sah)}
                        </p>
                        <p className="flex items-center gap-1 text-sm text-yak-text-2">
                          <MapPin size={14} aria-hidden className="shrink-0" />
                          <span>{pickLang(lang, activePin.district_label, activePin.district_label_sah)}</span>
                        </p>
                      </div>
                      <Link
                        href={`/votes?idea=${activePin.id}`}
                        className="yak-button shrink-0 rounded-md border-yak-border bg-yak-surface text-sm text-yak-text hover:border-yak-primary hover:text-yak-primary"
                      >
                        {t(lang, "openDetails")}
                      </Link>
                    </div>
                  )}
                </div>

                <aside className="flex flex-col gap-3 lg:col-span-4">
                  <h3 className="text-lg font-bold text-yak-text">{t(lang, "homeMapPanelTitle")}</h3>
                  {filteredPins.length === 0 ? (
                    <p className="rounded-xl border border-yak-border bg-yak-surface p-4 text-base text-yak-text-2">
                      {t(lang, "emptyList")}
                    </p>
                  ) : (
                    <ul className="max-h-[440px] space-y-2.5 overflow-y-auto pr-1">
                      {filteredPins.slice(0, 12).map((p) => {
                        const selected = activePin?.id === p.id;
                        return (
                          <li key={p.id}>
                            <button
                              type="button"
                              onClick={() => setSelectedPinId(p.id)}
                              className={`w-full cursor-pointer rounded-xl bg-yak-surface p-4 text-left transition-colors ${
                                selected
                                  ? "border-2 border-yak-primary"
                                  : "border border-yak-border hover:border-yak-primary/50"
                              }`}
                            >
                              <span className="block text-sm font-bold text-yak-text break-words">
                                {pickLang(lang, p.title, p.title_sah)}
                              </span>
                              <span className="mt-1 block text-sm text-yak-text-2">
                                {categoryLabel(lang, p.category)} ·{" "}
                                {pickLang(lang, p.district_label, p.district_label_sah)}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <Link
                    href="/map"
                    className="yak-button mt-auto w-full rounded-md border-yak-border bg-yak-surface text-yak-text hover:border-yak-primary hover:text-yak-primary"
                  >
                    {t(lang, "homeMapAllBtn")}
                  </Link>
                </aside>
              </div>
            )}
          </Section>
        </div>
      </section>

      {/* 7. Realized in Yakutsk (up to 3 real cards from /api/results) */}
      <section className="yak-container py-12 lg:py-16">
        <Section
          title={t(lang, "homeRealizedTitle")}
          subtitle={t(lang, "homeRealizedDesc")}
          action={
            <Link
              href="/results"
              className="yak-button rounded-md border-yak-border bg-yak-surface text-yak-text hover:border-yak-primary hover:text-yak-primary"
            >
              {t(lang, "homeResultsAll")}
            </Link>
          }
        >
          {!data ? (
            <div className="grid gap-4 sm:gap-5 md:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="yak-skeleton h-[380px]" />
              ))}
            </div>
          ) : !data.results.ok ? (
            errorNotice(data.results.reason)
          ) : realizedCards.length === 0 ? (
            <StateNotice
              variant="empty"
              title={t(lang, "resultsEmptyTitle")}
              text={t(lang, "homeResultsEmpty")}
              action={
                <Link href="/votes" className="yak-button yak-button--primary rounded-md">
                  {t(lang, "resultsGoVotes")}
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-3">
              {realizedCards.map((r, idx) => {
                const photoUrl =
                  mediaUrl(r.after_photo_url || r.before_photo_url) ||
                  FIGMA_RESULT_FALLBACKS[idx % FIGMA_RESULT_FALLBACKS.length];
                const cardTitle = pickLang(lang, r.question, r.question_sah);
                const cardDesc = pickLang(
                  lang,
                  r.decision_text || r.description,
                  r.decision_text_sah || r.description_sah
                );
                return (
                  <article
                    key={r.id}
                    className="flex flex-col overflow-hidden rounded-xl border border-yak-border bg-yak-surface transition-all hover:shadow-yak-2"
                  >
                    <div className="h-[220px] w-full overflow-hidden bg-yak-primary-50">
                      <img src={photoUrl} alt={cardTitle} className="h-full w-full object-cover" />
                    </div>
                    <div className="flex flex-1 flex-col gap-2.5 p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="font-semibold text-yak-primary">{categoryLabel(lang, r.category)}</span>
                        <span className="text-yak-text-2">{formatYakutskDate(r.ends_at)}</span>
                      </div>
                      <h3 className="line-clamp-2 text-lg font-semibold leading-snug text-yak-text break-words sm:text-[20px]">
                        {cardTitle}
                      </h3>
                      <p className="line-clamp-3 flex-1 text-base leading-relaxed text-yak-text-2 break-words">
                        {cardDesc}
                      </p>
                      <Link
                        href="/results"
                        className="mt-1 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-yak-primary hover:underline"
                      >
                        <span>{t(lang, "homeRealizedReadMore")}</span>
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </Section>
      </section>
    </PageShell>
  );
}
