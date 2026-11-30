"use client";

import React from "react";
import { CheckCircle2, MessageSquare, ShieldCheck, ThumbsUp, Vote } from "lucide-react";
import type { IdeaOut } from "@/lib/api";
import { mediaUrl } from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { categoryLabel, pickLang, statusLabel, t } from "@/lib/i18n";
import { formatYakutskDate } from "@/lib/voting-dates";

const STATUS_STYLE: Record<string, string> = {
  pending_moderation: "bg-amber-100 text-amber-900",
  published: "bg-sky-100 text-sky-900",
  voting: "bg-[#EBF3FF] text-[#0052CC]",
  planned: "bg-indigo-100 text-indigo-900",
  in_progress: "bg-teal-100 text-teal-900",
  completed: "bg-emerald-100 text-emerald-900",
  rejected: "bg-red-100 text-red-900",
  merged: "bg-slate-200 text-slate-800",
};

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
  const badgeClass = STATUS_STYLE[idea.status] || "bg-slate-100 text-slate-800";

  return (
    <article className="yak-card flex flex-col justify-between gap-3 hover:border-[#0052CC]/60 transition-colors">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className={`px-2.5 py-0.5 rounded-full font-semibold ${badgeClass}`}>
            {statusLabel(lang, idea.status)}
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-[#F3F4F6] text-[#374151] font-medium">
            {categoryLabel(lang, idea.category)}
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-[#F3F4F6] text-[#4B5563]">
            {district}
          </span>
          {idea.linked_survey_id && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-[#0052CC] font-semibold">
              <Vote size={12} />
              <span>Опрос #{idea.linked_survey_id}</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenDetail(idea.id)}
          className="text-left block w-full group cursor-pointer"
        >
          <h3 className="text-base font-bold text-[#111827] group-hover:text-[#0052CC] transition-colors">
            #{idea.id} · {title}
          </h3>
        </button>

        <p
          onClick={() => onOpenDetail(idea.id)}
          className="text-sm text-[#4B5563] line-clamp-3 cursor-pointer"
        >
          {desc}
        </p>

        {idea.photos.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {idea.photos.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => onOpenDetail(idea.id)}
                className="w-14 h-14 rounded-lg overflow-hidden border border-[#E5E7EB] cursor-pointer"
              >
                <img
                  src={mediaUrl(photo.url)}
                  alt={title}
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        )}

        {idea.official_reply && (
          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-start gap-1.5">
            <ShieldCheck size={14} className="shrink-0 mt-0.5 text-emerald-700" />
            <span className="line-clamp-2">
              <strong>{t(lang, "officialReply")}:</strong>{" "}
              {pickLang(lang, idea.official_reply, idea.official_reply_sah)}
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E5E7EB]">
        <div className="flex items-center gap-3 text-xs text-[#6B7280]">
          <span>{formatYakutskDate(idea.created_at)}</span>
          <button
            type="button"
            onClick={() => onOpenDetail(idea.id)}
            className="inline-flex items-center gap-1 hover:text-[#0052CC] cursor-pointer"
          >
            <MessageSquare size={14} />
            <span>{idea.comments_count}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={supporting || idea.supported_by_me}
            onClick={() => onSupport(idea.id)}
            className={`yak-button text-xs gap-1.5 border ${
              idea.supported_by_me
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-white text-[#0052CC] border-[#0052CC] hover:bg-[#EBF3FF]"
            }`}
          >
            {idea.supported_by_me ? <CheckCircle2 size={15} /> : <ThumbsUp size={15} />}
            <span>
              {idea.supported_by_me ? t(lang, "supportedBtn") : t(lang, "supportBtn")} (
              {idea.support_count})
            </span>
          </button>
          <button
            type="button"
            onClick={() => onOpenDetail(idea.id)}
            className="yak-button text-xs border border-[#D1D5DB] bg-white text-[#111827]"
          >
            {t(lang, "openDetails")}
          </button>
        </div>
      </div>
    </article>
  );
}
