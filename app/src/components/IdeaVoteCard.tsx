"use client";

import React from "react";
import { CheckCircle2, MapPin, MessageSquare, ShieldCheck, ThumbsUp, Vote } from "lucide-react";
import type { IdeaOut } from "@/lib/api";
import { mediaUrl } from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { categoryLabel, pickLang, t, tf } from "@/lib/i18n";
import { formatYakutskDate } from "@/lib/voting-dates";
import { StatusBadge } from "@/components/StatusBadge";
import { ShareButton } from "@/components/ShareButton";

export function IdeaVoteCard({
  idea,
  onSupport,
  onOpenDetail,
  supporting = false,
}: {
  idea: IdeaOut;
  onSupport: (ideaId: number) => void;
  onOpenDetail: (ideaId: number) => void;
  supporting?: boolean;
}) {
  const { lang } = useApp();
  const title = pickLang(lang, idea.title, idea.title_sah);
  const desc = pickLang(lang, idea.description, idea.description_sah);
  const district = pickLang(lang, idea.district_label, idea.district_label_sah);
  const dupTitle = pickLang(lang, idea.duplicate_of_title, idea.duplicate_of_title_sah);
  const isClosedOrPending =
    idea.status === "rejected" || idea.status === "merged" || idea.status === "pending_moderation";

  return (
    <article className="yak-card yak-card--interactive flex min-w-0 flex-col justify-between gap-4 p-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={idea.status} />
          <span className="yak-chip">{categoryLabel(lang, idea.category)}</span>
          {idea.linked_survey_id && (
            <span className="yak-badge bg-yak-primary-50 text-yak-primary">
              <Vote size={14} aria-hidden />
              {t(lang, "surveyLinked")}
            </span>
          )}
        </div>

        <p className="flex items-center gap-1.5 text-sm font-medium text-yak-text-2">
          <MapPin size={16} aria-hidden className="shrink-0 text-yak-primary" />
          <span className="min-w-0 break-words">{district}</span>
        </p>

        <button
          type="button"
          onClick={() => onOpenDetail(idea.id)}
          className="group block w-full cursor-pointer text-left"
        >
          <h3 className="line-clamp-2 text-lg font-bold leading-snug text-yak-text break-words transition-colors group-hover:text-yak-primary">
            {title}
          </h3>
        </button>

        <p className="line-clamp-3 text-base text-yak-text-2 break-words">{desc}</p>

        {idea.photos.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {idea.photos.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => onOpenDetail(idea.id)}
                className="h-14 w-14 cursor-pointer overflow-hidden rounded-lg border border-yak-border"
              >
                <img src={mediaUrl(photo.url)} alt={title} className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}

        {idea.status === "rejected" && idea.rejection_reason && (
          <div className="rounded-lg border border-yak-danger/40 bg-yak-danger-bg p-3 text-sm text-yak-danger break-words">
            <strong>{t(lang, "profileReason")}:</strong> {idea.rejection_reason}
          </div>
        )}

        {idea.status === "merged" && (
          <div className="space-y-0.5 rounded-lg border border-yak-border bg-yak-bg p-3 text-sm text-yak-text break-words">
            <p className="font-semibold">{t(lang, "ideaMergedTitle")}</p>
            {dupTitle && (
              <p className="text-yak-text-2">{tf(lang, "ideaMergedTarget", { title: dupTitle })}</p>
            )}
          </div>
        )}

        {idea.official_reply && (
          <div className="flex items-start gap-2 rounded-lg border border-yak-primary/25 bg-yak-primary-50 p-3 text-sm text-yak-primary-dark">
            <ShieldCheck size={16} aria-hidden className="mt-0.5 shrink-0" />
            <span className="line-clamp-2">
              <strong>{t(lang, "officialReply")}:</strong> {pickLang(lang, idea.official_reply, idea.official_reply_sah)}
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-yak-border pt-4">
        <div className="flex items-center gap-3 text-sm text-yak-text-2">
          <span>{formatYakutskDate(idea.created_at)}</span>
          <button
            type="button"
            onClick={() => onOpenDetail(idea.id)}
            aria-label={t(lang, "commentsTitle")}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1 hover:text-yak-primary"
          >
            <MessageSquare size={16} aria-hidden />
            <span>{idea.comments_count}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isClosedOrPending && (
            <button
              type="button"
              disabled={supporting || idea.supported_by_me}
              onClick={() => onSupport(idea.id)}
              aria-pressed={idea.supported_by_me}
              className={`yak-button px-4 text-base ${
                idea.supported_by_me
                  ? "border-yak-success bg-yak-success-bg text-yak-success disabled:cursor-default disabled:opacity-100"
                  : "yak-button--secondary"
              }`}
            >
              {idea.supported_by_me ? <CheckCircle2 size={18} aria-hidden /> : <ThumbsUp size={18} aria-hidden />}
              <span>
                {idea.supported_by_me ? t(lang, "supportedBtn") : t(lang, "supportBtn")} · {idea.support_count}
              </span>
            </button>
          )}
          {!isClosedOrPending && (
            <ShareButton
              path={`/ideas/${idea.id}`}
              title={title}
              text={desc.slice(0, 140)}
            />
          )}
          <button
            type="button"
            onClick={() => onOpenDetail(idea.id)}
            className="yak-button yak-button--ghost px-4 text-base"
          >
            {t(lang, "openDetails")}
          </button>
        </div>
      </div>
    </article>
  );
}
