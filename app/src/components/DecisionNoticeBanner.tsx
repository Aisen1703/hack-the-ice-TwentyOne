"use client";

import React, { useState } from "react";
import { Bell, CheckCheck, ChevronRight } from "lucide-react";
import { markDecisionsSeen, type IdeaOut } from "@/lib/api";
import { formatUserError, isBlockedError } from "@/lib/errors";
import { pickLang, t, tf, type DictKey } from "@/lib/i18n";
import { useApp } from "@/providers/AppProvider";

function decisionTypeKey(type: IdeaOut["decision_type"]): DictKey {
  if (type === "rejected") return "decisionTypeRejected";
  if (type === "merged") return "decisionTypeMerged";
  if (type === "official_reply") return "decisionTypeOfficialReply";
  return "decisionTypePublished";
}

export function DecisionNoticeBanner({
  ideas,
  onOpenIdea,
  onMarkedSeen,
}: {
  ideas: IdeaOut[];
  onOpenIdea: (ideaId: number) => void;
  onMarkedSeen?: () => void;
}) {
  const { lang, refreshUser, notifyBlockedSession } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unreadIdeas = ideas.filter((i) => i.has_unread_decision);
  if (unreadIdeas.length === 0) return null;

  async function handleMarkAllRead() {
    setBusy(true);
    setError(null);
    try {
      await markDecisionsSeen(unreadIdeas.map((i) => i.id));
      await refreshUser();
      onMarkedSeen?.();
    } catch (err) {
      if (isBlockedError(err)) {
        notifyBlockedSession(err);
        return;
      }
      setError(formatUserError(err, lang));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      role="region"
      aria-label={tf(lang, "decisionsBannerTitle", { n: unreadIdeas.length })}
      className="yak-card space-y-3 border-2 border-yak-primary bg-yak-primary-50 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="flex items-center gap-2 text-lg font-bold text-yak-primary-dark break-words">
            <Bell size={20} aria-hidden className="shrink-0 text-yak-primary" />
            <span>{tf(lang, "decisionsBannerTitle", { n: unreadIdeas.length })}</span>
          </h2>
          <p className="text-sm text-yak-text-2 break-words">{t(lang, "decisionsBannerSubtitle")}</p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleMarkAllRead}
          className="yak-button yak-button--secondary shrink-0 text-sm"
        >
          <CheckCheck size={18} aria-hidden />
          <span>{t(lang, "decisionsMarkAllRead")}</span>
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-yak-danger/40 bg-yak-danger-bg p-2.5 text-sm font-medium text-yak-danger">
          {error}
        </p>
      )}

      <ul className="space-y-2">
        {unreadIdeas.map((idea) => {
          const title = pickLang(lang, idea.title, idea.title_sah);
          const dupTitle = pickLang(lang, idea.duplicate_of_title, idea.duplicate_of_title_sah);
          return (
            <li
              key={idea.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-yak-border bg-yak-surface p-3"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <span className="yak-badge bg-yak-primary-50 text-yak-primary-dark">
                  {t(lang, decisionTypeKey(idea.decision_type))}
                </span>
                <p className="text-base font-bold text-yak-text break-words">{title}</p>
                {idea.status === "rejected" && idea.rejection_reason && (
                  <p className="text-sm text-yak-danger break-words">
                    {t(lang, "profileReason")}: {idea.rejection_reason}
                  </p>
                )}
                {idea.status === "merged" && dupTitle && (
                  <p className="text-sm text-yak-text-2 break-words">
                    {tf(lang, "ideaMergedTarget", { title: dupTitle })}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onOpenIdea(idea.id)}
                className="yak-button yak-button--primary shrink-0 text-sm"
              >
                <span>{t(lang, "decisionsOpenIdea")}</span>
                <ChevronRight size={16} aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
