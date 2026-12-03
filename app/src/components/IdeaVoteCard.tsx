"use client";

import React from "react";
import { Clock, MapPin, MessageSquare, ShieldCheck, ThumbsDown, ThumbsUp, Users, Vote } from "lucide-react";
import type { IdeaOut, IdeaVoteType } from "@/lib/api";
import { mediaUrl } from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { categoryLabel, pickLang, t, tf } from "@/lib/i18n";
import { formatYakutskDate } from "@/lib/voting-dates";
import { StatusBadge } from "@/components/StatusBadge";
import { ShareButton } from "@/components/ShareButton";

export function IdeaVoteCard({
  idea,
  onVote,
  onOpenDetail,
  supporting = false,
}: {
  idea: IdeaOut;
  onVote: (ideaId: number, voteType: IdeaVoteType) => void;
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

  const myVote: IdeaVoteType | null = idea.my_vote ?? (idea.supported_by_me ? "for" : null);
  const againstCount = idea.against_count ?? 0;
  const totalVotes = idea.support_count + againstCount;

  const voteBtnClass = (selected: boolean) =>
    `flex min-h-[74px] min-w-[82px] flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold tabular-nums transition-colors sm:flex-initial ${
      selected
        ? "border-yak-primary bg-yak-primary text-white disabled:cursor-default disabled:opacity-100"
        : "border-yak-border bg-yak-surface text-yak-text hover:border-yak-primary hover:text-yak-primary"
    }`;

  return (
    <article className="flex min-w-0 flex-col justify-between gap-5 rounded-xl border border-yak-border bg-yak-surface p-5 shadow-yak-1 transition-colors hover:border-yak-primary/40 sm:p-6 md:flex-row md:items-center md:gap-6">
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2 text-sm text-yak-text-2">
          <span className="inline-flex items-center gap-1 font-medium text-yak-text-2">
            <MapPin size={14} aria-hidden className="shrink-0 text-yak-primary" />
            <span className="min-w-0 break-words">{district}</span>
          </span>
          <span className="yak-chip">{categoryLabel(lang, idea.category)}</span>
          <StatusBadge status={idea.status} />
          {idea.linked_survey_id && (
            <span className="yak-badge bg-yak-surface text-yak-primary">
              <Vote size={14} aria-hidden />
              {t(lang, "surveyLinked")}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenDetail(idea.id)}
          className="group block w-full cursor-pointer text-left"
        >
          <h3 className="line-clamp-2 text-lg font-semibold leading-snug text-yak-text break-words transition-colors group-hover:text-yak-primary sm:text-[20px]">
            {title}
          </h3>
        </button>

        <p className="line-clamp-2 text-base leading-relaxed text-yak-text break-words">{desc}</p>

        {idea.photos.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {idea.photos.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => onOpenDetail(idea.id)}
                className="h-14 w-14 cursor-pointer overflow-hidden rounded-lg border border-yak-border bg-yak-surface"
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
          <div className="space-y-0.5 rounded-lg border border-yak-border bg-yak-surface p-3 text-sm text-yak-text break-words">
            <p className="font-semibold">{t(lang, "ideaMergedTitle")}</p>
            {dupTitle && (
              <p className="text-yak-text-2">{tf(lang, "ideaMergedTarget", { title: dupTitle })}</p>
            )}
          </div>
        )}

        {idea.official_reply && (
          <div className="flex items-start gap-2 rounded-lg border border-yak-primary/25 bg-yak-surface p-3 text-sm text-yak-primary-dark">
            <ShieldCheck size={16} aria-hidden className="mt-0.5 shrink-0" />
            <span className="line-clamp-2">
              <strong>{t(lang, "officialReply")}:</strong> {pickLang(lang, idea.official_reply, idea.official_reply_sah)}
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-sm text-yak-text-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Users size={15} aria-hidden />
              <span>{tf(lang, "voteTotalLabel", { n: totalVotes })}</span>
            </span>
            <button
              type="button"
              onClick={() => onOpenDetail(idea.id)}
              aria-label={t(lang, "commentsTitle")}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 tabular-nums hover:text-yak-primary"
            >
              <MessageSquare size={15} aria-hidden />
              <span>{idea.comments_count}</span>
            </button>
            {!isClosedOrPending && (
              <ShareButton path={`/ideas/${idea.id}`} title={title} text={desc.slice(0, 140)} />
            )}
            <button
              type="button"
              onClick={() => onOpenDetail(idea.id)}
              className="inline-flex min-h-12 cursor-pointer items-center font-semibold text-yak-primary hover:underline"
            >
              {t(lang, "openDetails")}
            </button>
          </div>
          <span className="inline-flex items-center gap-1.5">
            <Clock size={15} aria-hidden />
            <span>{formatYakutskDate(idea.created_at)}</span>
          </span>
        </div>
      </div>

      {!isClosedOrPending && (
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            disabled={supporting || myVote === "for"}
            onClick={() => onVote(idea.id, "for")}
            aria-pressed={myVote === "for"}
            className={voteBtnClass(myVote === "for")}
          >
            <ThumbsUp size={18} aria-hidden />
            <span>
              {t(lang, "voteFor")} · {idea.support_count}
            </span>
          </button>
          <button
            type="button"
            disabled={supporting || myVote === "against"}
            onClick={() => onVote(idea.id, "against")}
            aria-pressed={myVote === "against"}
            className={voteBtnClass(myVote === "against")}
          >
            <ThumbsDown size={18} aria-hidden />
            <span>
              {t(lang, "voteAgainst")} · {againstCount}
            </span>
          </button>
        </div>
      )}
    </article>
  );
}
