"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, MapPin, MessageSquare, Send, ThumbsDown, ThumbsUp, Vote } from "lucide-react";
import {
  ApiError,
  createComment,
  fetchIdeaDetail,
  fetchSurvey,
  mediaUrl,
  supportIdea,
  type IdeaDetailOut,
  type IdeaVoteType,
  type SurveyOut,
} from "@/lib/api";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ShareButton } from "@/components/ShareButton";
import { StatusBadge } from "@/components/StatusBadge";
import { StateNotice } from "@/components/StateNotice";
import { useApp } from "@/providers/AppProvider";
import { categoryLabel, pickLang, statusLabel, t, tf } from "@/lib/i18n";
import { formatUserError, isBlockedError } from "@/lib/errors";
import { formatYakutskDate } from "@/lib/voting-dates";

const LIFECYCLE_STEPS = ["pending_moderation", "published", "voting", "planned", "in_progress", "completed"];

type Notice = { type: "ok" | "pending" | "error"; text: string };
const NOTICE_STYLE: Record<Notice["type"], string> = {
  ok: "border-yak-success/40 bg-yak-success-bg text-yak-success",
  pending: "border-yak-warning/40 bg-yak-warning-bg text-yak-warning",
  error: "border-yak-danger/40 bg-yak-danger-bg text-yak-danger",
};

export function IdeaDetailPanel({
  ideaId,
  active,
  variant = "dialog",
  onClose,
  onIdeaUpdated,
  onSelectIdea,
}: {
  ideaId: number | null;
  active: boolean;
  variant?: "dialog" | "page";
  onClose?: () => void;
  onIdeaUpdated?: () => void;
  onSelectIdea?: (nextId: number) => void;
}) {
  const { lang, user, refreshUser, notifyBlockedSession } = useApp();
  const [idea, setIdea] = useState<IdeaDetailOut | null>(null);
  const [linkedSurvey, setLinkedSurvey] = useState<SurveyOut | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [commentBody, setCommentBody] = useState("");
  const [commentStatus, setCommentStatus] = useState<Notice | null>(null);
  const [commentBusy, setCommentBusy] = useState(false);
  const [voteBusy, setVoteBusy] = useState(false);
  const [supportNotice, setSupportNotice] = useState<string | null>(null);

  const unreadCountRef = useRef(user?.unread_decisions_count ?? 0);
  const isModRef = useRef(Boolean(user?.is_moderator));
  unreadCountRef.current = user?.unread_decisions_count ?? 0;
  isModRef.current = Boolean(user?.is_moderator);
  const shouldSyncOnCloseRef = useRef(false);

  useEffect(() => {
    if (!active || !ideaId) {
      setIdea(null);
      setLinkedSurvey(null);
      setCommentStatus(null);
      setSupportNotice(null);
      return;
    }
    let mounted = true;
    setLoading(true);
    setError(null);
    fetchIdeaDetail(ideaId)
      .then(async (detail) => {
        if (!mounted) return;
        setIdea(detail);
        if (user && !isModRef.current && unreadCountRef.current > 0) {
          shouldSyncOnCloseRef.current = true;
          refreshUser().catch(() => {});
        }
        if (detail.linked_survey_id) {
          try {
            const s = await fetchSurvey(detail.linked_survey_id);
            if (mounted) setLinkedSurvey(s);
          } catch {
            if (mounted) setLinkedSurvey(null);
          }
        } else {
          setLinkedSurvey(null);
        }
      })
      .catch((err) => {
        if (!mounted) return;
        if (isBlockedError(err)) {
          notifyBlockedSession(err);
          onClose?.();
          return;
        }
        setError(err);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [active, ideaId, reloadKey]);

  useEffect(() => {
    return () => {
      if (shouldSyncOnCloseRef.current) {
        shouldSyncOnCloseRef.current = false;
        onIdeaUpdated?.();
      }
    };
  }, [onIdeaUpdated]);

  async function handleVote(voteType: IdeaVoteType) {
    if (!idea) return;
    if (!user) {
      setSupportNotice(t(lang, "ideaLoginToSupport"));
      return;
    }
    setSupportNotice(null);
    setVoteBusy(true);
    try {
      const res = await supportIdea(idea.id, voteType);
      setIdea({
        ...idea,
        support_count: res.support_count,
        against_count: res.against_count,
        supported_by_me: res.supported_by_me,
        my_vote: res.my_vote,
      });
      onIdeaUpdated?.();
    } catch (err) {
      if (isBlockedError(err)) {
        notifyBlockedSession(err);
        onClose?.();
        return;
      }
      setSupportNotice(formatUserError(err, lang, "support"));
    } finally {
      setVoteBusy(false);
    }
  }

  async function handleCommentSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!idea || !commentBody.trim()) return;
    setCommentBusy(true);
    setCommentStatus(null);
    try {
      const created = await createComment(idea.id, commentBody.trim());
      setCommentBody("");
      if (created.status === "published") {
        setIdea({ ...idea, comments: [...idea.comments, created], comments_count: idea.comments_count + 1 });
        setCommentStatus({ type: "ok", text: t(lang, "ideaCommentPublished") });
        onIdeaUpdated?.();
      } else {
        setCommentStatus({ type: "pending", text: t(lang, "ideaCommentPending") });
      }
    } catch (err) {
      if (isBlockedError(err)) {
        notifyBlockedSession(err);
        onClose?.();
        return;
      }
      setCommentStatus({ type: "error", text: formatUserError(err, lang, "comment") });
    } finally {
      setCommentBusy(false);
    }
  }

  const currentStepIndex = idea ? LIFECYCLE_STEPS.indexOf(idea.status) : -1;
  const isClosed = idea ? idea.status === "rejected" || idea.status === "merged" : false;
  const canShare = idea ? !isClosed && idea.status !== "pending_moderation" : false;
  const dupTitle = idea ? pickLang(lang, idea.duplicate_of_title, idea.duplicate_of_title_sah) : "";
  const title = idea ? pickLang(lang, idea.title, idea.title_sah) : "";
  const loginNext = variant === "page" && ideaId ? `/ideas/${ideaId}` : "/votes";

  if (loading) {
    return (
      <div className="space-y-4 py-2" aria-busy="true">
        {variant === "dialog" && <DialogTitle className="sr-only">{t(lang, "loading")}</DialogTitle>}
        <div className="yak-skeleton h-8 w-2/3" />
        <div className="yak-skeleton h-24" />
        <div className="yak-skeleton h-40" />
      </div>
    );
  }

  if (error) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="py-4">
        {variant === "dialog" && <DialogTitle className="sr-only">{t(lang, "stateErrorTitle")}</DialogTitle>}
        <StateNotice
          variant={isNotFound && variant === "page" ? "empty" : "error"}
          title={isNotFound && variant === "page" ? t(lang, "directIdeaUnavailableTitle") : t(lang, "stateErrorTitle")}
          text={isNotFound && variant === "page" ? t(lang, "directIdeaUnavailableText") : formatUserError(error, lang)}
          action={
            variant === "page" && isNotFound ? (
              <Link href="/votes" className="yak-button yak-button--primary">
                {t(lang, "directBackToVotes")}
              </Link>
            ) : (
              <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="yak-button yak-button--primary">
                {t(lang, "stateRetry")}
              </button>
            )
          }
        />
      </div>
    );
  }

  if (!idea) return null;

  const headerBadges = (
    <div className="mb-1 flex flex-wrap items-center gap-2">
      <StatusBadge status={idea.status} />
      <span className="yak-chip">{categoryLabel(lang, idea.category)}</span>
      <span className="yak-chip">{pickLang(lang, idea.district_label, idea.district_label_sah)}</span>
    </div>
  );

  return (
    <>
      {variant === "dialog" ? (
        <DialogHeader className="pr-8">
          {headerBadges}
          <DialogTitle className="text-xl font-bold leading-snug text-yak-text break-words sm:text-2xl">{title}</DialogTitle>
          <DialogDescription className="text-sm tabular-nums text-yak-text-2">
            {tf(lang, "ideaSubmittedAt", { date: formatYakutskDate(idea.created_at) })}
          </DialogDescription>
        </DialogHeader>
      ) : (
        <header className="space-y-2 border-b border-yak-border pb-4">
          {headerBadges}
          <h1 className="text-2xl font-bold leading-snug text-yak-text break-words sm:text-3xl">{title}</h1>
          <p className="text-sm tabular-nums text-yak-text-2">
            {tf(lang, "ideaSubmittedAt", { date: formatYakutskDate(idea.created_at) })}
          </p>
        </header>
      )}

      <div className="mt-4 space-y-5">
        {canShare && (
          <div className="flex flex-wrap items-center justify-end">
            <ShareButton
              path={`/ideas/${idea.id}`}
              title={title}
              text={pickLang(lang, idea.description, idea.description_sah).slice(0, 140)}
            />
          </div>
        )}

        {idea.status === "rejected" && (
          <div className="space-y-1.5 rounded-xl border border-yak-danger/40 bg-yak-danger-bg p-4 text-base text-yak-danger">
            <p className="font-bold">{t(lang, "profileReason")}</p>
            {idea.rejection_reason && (
              <p className="whitespace-pre-line break-words">{idea.rejection_reason}</p>
            )}
          </div>
        )}

        {idea.status === "merged" && (
          <div className="space-y-2.5 rounded-xl border border-yak-primary/30 bg-yak-primary-50 p-4 text-base text-yak-text">
            <p className="font-bold text-yak-primary-dark">{t(lang, "ideaMergedTitle")}</p>
            {dupTitle && (
              <p className="font-medium text-yak-text break-words">
                {tf(lang, "ideaMergedTarget", { title: dupTitle })}
              </p>
            )}
            <p className="text-sm text-yak-text-2 break-words">{t(lang, "ideaMergedSupportsNote")}</p>
            {idea.duplicate_of_id && idea.duplicate_of_accessible ? (
              onSelectIdea ? (
                <button
                  type="button"
                  onClick={() => onSelectIdea(idea.duplicate_of_id!)}
                  className="yak-button yak-button--primary text-sm"
                >
                  {t(lang, "ideaMergedOpenTarget")}
                </button>
              ) : (
                <Link
                  href={`/ideas/${idea.duplicate_of_id}`}
                  onClick={() => onClose?.()}
                  className="yak-button yak-button--primary text-sm"
                >
                  {t(lang, "ideaMergedOpenTarget")}
                </Link>
              )
            ) : (
              <p className="text-sm font-medium text-yak-text-2 break-words">
                {t(lang, "ideaMergedTargetUnavailable")}
              </p>
            )}
          </div>
        )}

        {currentStepIndex >= 0 && (
          <div className="rounded-xl border border-yak-border bg-yak-bg p-3">
            <p className="mb-2 text-sm font-semibold text-yak-text-2">{t(lang, "ideaLifecycle")}</p>
            <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
              {LIFECYCLE_STEPS.map((step, idx) => {
                const reached = idx <= currentStepIndex;
                return (
                  <li
                    key={step}
                    aria-current={idx === currentStepIndex ? "step" : undefined}
                    className={`rounded-lg border px-2 py-1.5 text-center text-sm font-semibold break-words ${
                      reached
                        ? "border-yak-primary bg-yak-primary text-white"
                        : "border-yak-border bg-yak-surface text-yak-text-2"
                    }`}
                  >
                    {statusLabel(lang, step)}
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        <p className="whitespace-pre-line text-base leading-7 text-yak-text break-words">
          {pickLang(lang, idea.description, idea.description_sah)}
        </p>

        {idea.latitude !== null && idea.longitude !== null && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-yak-border bg-yak-bg px-3 py-2 text-base text-yak-text-2">
            <MapPin size={18} aria-hidden className="shrink-0 text-yak-primary" />
            <span>{pickLang(lang, idea.district_label, idea.district_label_sah)}</span>
            <Link href="/map" className="inline-flex min-h-10 items-center font-semibold text-yak-primary underline">
              {t(lang, "showOnMap")}
            </Link>
          </div>
        )}

        {idea.photos.length > 0 && (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {idea.photos.map((p) => (
              <div key={p.id} className="aspect-[4/3] overflow-hidden rounded-xl border border-yak-border">
                <img
                  src={mediaUrl(p.url)}
                  alt={tf(lang, "ideaPhotoAlt", { title })}
                  className="h-full w-full object-cover"
                />
              </div>
            ))}
          </div>
        )}

        {idea.official_reply && (
          <div className="space-y-2 rounded-xl border border-yak-primary/30 bg-yak-primary-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-base font-bold text-yak-primary-dark">
                <img
                  src="/images/yakutsk-logo.png"
                  alt=""
                  aria-hidden
                  data-keep-visible="true"
                  className="h-8 w-7 shrink-0 object-contain"
                />
                {t(lang, "officialReply")}
              </span>
              {idea.official_reply_at && (
                <span className="text-sm tabular-nums text-yak-text-2">
                  {formatYakutskDate(idea.official_reply_at)}
                </span>
              )}
            </div>
            <p className="text-base leading-relaxed text-yak-text break-words">
              {pickLang(lang, idea.official_reply, idea.official_reply_sah)}
            </p>
          </div>
        )}

        {isClosed ? (
          <div className="rounded-xl border border-yak-border bg-yak-bg p-3.5 text-base text-yak-text-2 break-words">
            {t(lang, "ideaClosedNotice")}
          </div>
        ) : (
          <>
            {(() => {
              const myVote: IdeaVoteType | null = idea.my_vote ?? (idea.supported_by_me ? "for" : null);
              const againstCount = idea.against_count ?? 0;
              const totalVotes = idea.support_count + againstCount;
              return (
                <div className="border-t border-yak-border pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-yak-border bg-yak-surface-soft p-4">
                    <span className="text-base tabular-nums text-yak-text">
                      {tf(lang, "voteTotalCountLabel", {
                        n: totalVotes,
                        forCount: idea.support_count,
                        againstCount,
                      })}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={voteBusy || myVote === "for"}
                        onClick={() => handleVote("for")}
                        aria-pressed={myVote === "for"}
                        className={`yak-button tabular-nums ${
                          myVote === "for"
                            ? "yak-button--primary disabled:cursor-default disabled:opacity-100"
                            : "yak-button--secondary"
                        }`}
                      >
                        <ThumbsUp size={18} aria-hidden />
                        <span>
                          {t(lang, "voteFor")} · {idea.support_count}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={voteBusy || myVote === "against"}
                        onClick={() => handleVote("against")}
                        aria-pressed={myVote === "against"}
                        className={`yak-button tabular-nums ${
                          myVote === "against"
                            ? "yak-button--primary disabled:cursor-default disabled:opacity-100"
                            : "yak-button--secondary"
                        }`}
                      >
                        <ThumbsDown size={18} aria-hidden />
                        <span>
                          {t(lang, "voteAgainst")} · {againstCount}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
            {supportNotice && (
              <p role="alert" className={`rounded-lg border p-3 text-base font-semibold ${NOTICE_STYLE.error}`}>
                {supportNotice}
                {!user && (
                  <>
                    {" "}
                    <Link href={`/login?next=${encodeURIComponent(loginNext)}`} className="underline">
                      {t(lang, "navLogin")}
                    </Link>
                  </>
                )}
              </p>
            )}
          </>
        )}

        {idea.linked_survey_id && (
          <div className="border-t border-yak-border pt-5">
            <div className="flex flex-col gap-3 rounded-xl border border-yak-border-blue bg-yak-primary-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div className="flex min-w-0 items-start gap-3">
                <Vote size={22} aria-hidden className="mt-0.5 shrink-0 text-yak-primary" />
                <div className="min-w-0 space-y-1">
                  <h3 className="text-base font-bold text-yak-primary-dark sm:text-lg">
                    {t(
                      lang,
                      linkedSurvey?.status === "closed"
                        ? "ideaLinkedSurveyClosed"
                        : "ideaLinkedSurveyActive"
                    )}
                  </h3>
                  {linkedSurvey && (
                    <>
                      <p className="text-sm font-medium text-yak-text break-words sm:text-base">
                        {pickLang(lang, linkedSurvey.question, linkedSurvey.question_sah)}
                      </p>
                      <p className="text-sm tabular-nums text-yak-text-2">
                        {tf(lang, "surveyTotalVotes", { n: linkedSurvey.total_votes })}
                      </p>
                    </>
                  )}
                </div>
              </div>
              <Link
                href={`/votes/${idea.linked_survey_id}`}
                onClick={() => onClose?.()}
                className="yak-button yak-button--primary min-h-12 shrink-0 gap-2"
              >
                <span>{t(lang, "ideaLinkedSurveyOpenBtn")}</span>
                <ArrowRight size={18} aria-hidden />
              </Link>
            </div>
          </div>
        )}

        <div className="space-y-3 border-t border-yak-border pt-5">
          <h3 className="flex items-center gap-2 text-lg font-bold tabular-nums text-yak-text">
            <MessageSquare size={20} aria-hidden className="text-yak-primary" />
            <span>
              {t(lang, "commentsTitle")} ({idea.comments.length})
            </span>
          </h3>

          {commentStatus && (
            <div
              role={commentStatus.type === "error" ? "alert" : "status"}
              className={`rounded-lg border p-3 text-base font-medium ${NOTICE_STYLE[commentStatus.type]}`}
            >
              {commentStatus.text}
            </div>
          )}

          {!isClosed &&
            (user ? (
              <form onSubmit={handleCommentSubmit} className="flex flex-col gap-2 sm:flex-row">
                <textarea
                  rows={2}
                  required
                  minLength={2}
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder={t(lang, "commentPlaceholder")}
                  aria-label={t(lang, "commentPlaceholder")}
                  className="yak-field flex-1 text-base"
                />
                <button type="submit" disabled={commentBusy} className="yak-button yak-button--primary shrink-0">
                  <Send size={18} aria-hidden />
                  <span>{t(lang, "sendComment")}</span>
                </button>
              </form>
            ) : (
              <div className="flex flex-wrap items-center gap-3 rounded-lg bg-yak-primary-50 p-3">
                <p className="text-base text-yak-primary-dark">{t(lang, "ideaLoginToComment")}</p>
                <Link href={`/login?next=${encodeURIComponent(loginNext)}`} className="yak-button yak-button--primary">
                  {t(lang, "navLogin")}
                </Link>
              </div>
            ))}

          {idea.comments.length === 0 ? (
            <p className="text-base text-yak-text-2">{t(lang, "ideaCommentsEmpty")}</p>
          ) : (
            <ul className="space-y-2.5">
              {idea.comments.map((c) => (
                <li key={c.id} className="rounded-xl border border-yak-border bg-yak-bg p-3">
                  <div className="mb-1 flex flex-wrap justify-between gap-2 text-sm text-yak-text-2">
                    <strong className="text-yak-text">{c.author_name}</strong>
                    <span className="tabular-nums">{formatYakutskDate(c.created_at)}</span>
                  </div>
                  <p className="text-base text-yak-text break-words">{pickLang(lang, c.body, c.body_sah)}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}

export function IdeaDetailDialog({
  ideaId,
  open,
  onOpenChange,
  onIdeaUpdated,
  onSelectIdea,
}: {
  ideaId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onIdeaUpdated?: () => void;
  onSelectIdea?: (nextId: number) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl bg-yak-surface p-5 sm:max-w-[760px] sm:p-6">
        <IdeaDetailPanel
          ideaId={ideaId}
          active={open}
          variant="dialog"
          onClose={() => onOpenChange(false)}
          onIdeaUpdated={onIdeaUpdated}
          onSelectIdea={onSelectIdea}
        />
      </DialogContent>
    </Dialog>
  );
}
