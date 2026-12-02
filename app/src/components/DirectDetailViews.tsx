"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { IdeaDetailPanel } from "@/components/IdeaDetailDialog";
import { PageShell } from "@/components/PageShell";
import { StateNotice } from "@/components/StateNotice";
import { SurveyCard } from "@/components/SurveyCard";
import { ApiError, fetchSurvey, type SurveyOut } from "@/lib/api";
import { formatUserError } from "@/lib/errors";
import { t } from "@/lib/i18n";
import { useApp } from "@/providers/AppProvider";

function BackToVotesLink() {
  const { lang } = useApp();
  return (
    <div>
      <Link href="/votes" className="yak-button yak-button--ghost min-h-12 gap-2 text-base">
        <ArrowLeft size={18} aria-hidden className="shrink-0" />
        <span>{t(lang, "directBackToVotes")}</span>
      </Link>
    </div>
  );
}

export function DirectIdeaView({ ideaId }: { ideaId: number | null }) {
  const router = useRouter();
  const { lang } = useApp();

  return (
    <PageShell>
      <div className="yak-container max-w-4xl space-y-6 py-8">
        <BackToVotesLink />
        {!ideaId ? (
          <StateNotice
            variant="empty"
            title={t(lang, "directIdeaUnavailableTitle")}
            text={t(lang, "directIdeaUnavailableText")}
            action={
              <Link href="/votes" className="yak-button yak-button--primary">
                {t(lang, "directBackToVotes")}
              </Link>
            }
          />
        ) : (
          <article className="yak-card p-5 sm:p-8">
            <IdeaDetailPanel
              ideaId={ideaId}
              active={true}
              variant="page"
              onSelectIdea={(nextId) => router.push(`/ideas/${nextId}`)}
            />
          </article>
        )}
      </div>
    </PageShell>
  );
}

export function DirectVoteView({ surveyId }: { surveyId: number | null }) {
  const router = useRouter();
  const { lang, user, authReady } = useApp();
  const [survey, setSurvey] = useState<SurveyOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!authReady) return;
    if (!surveyId) {
      setLoading(false);
      setSurvey(null);
      return;
    }
    let mounted = true;
    setLoading(true);
    setError(null);
    fetchSurvey(surveyId)
      .then((data) => {
        if (mounted) setSurvey(data);
      })
      .catch((err) => {
        if (mounted) setError(err);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [surveyId, authReady, user?.id, reloadKey]);

  const isNotFound = !surveyId || (error instanceof ApiError && error.status === 404);

  return (
    <PageShell>
      <div className="yak-container max-w-3xl space-y-6 py-8">
        <BackToVotesLink />
        {loading ? (
          <div className="yak-skeleton h-[380px]" />
        ) : isNotFound ? (
          <StateNotice
            variant="empty"
            title={t(lang, "directVoteUnavailableTitle")}
            text={t(lang, "directVoteUnavailableText")}
            action={
              <Link href="/votes" className="yak-button yak-button--primary">
                {t(lang, "directBackToVotes")}
              </Link>
            }
          />
        ) : error ? (
          <StateNotice
            variant="error"
            title={t(lang, "stateErrorTitle")}
            text={formatUserError(error, lang)}
            action={
              <button
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                className="yak-button yak-button--primary"
              >
                {t(lang, "stateRetry")}
              </button>
            }
          />
        ) : survey ? (
          <SurveyCard
            survey={survey}
            onUpdated={setSurvey}
            onOpenIdea={(id) => router.push(`/ideas/${id}`)}
          />
        ) : null}
      </div>
    </PageShell>
  );
}
