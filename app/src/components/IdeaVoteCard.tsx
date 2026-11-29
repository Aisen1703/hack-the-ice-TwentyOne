"use client";

import React from "react";
import { IdeaItem, VoteChoice } from "@/lib/types";
import {
  ClockIcon,
  ThumbDownIcon,
  ThumbUpIcon,
  VotesCountIcon,
} from "@/components/icons/CrowdIcons";
import { MessageSquare } from "lucide-react";

function pluralizeVotes(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} голос`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) {
    return `${n} голоса`;
  }
  return `${n} голосов`;
}

function pluralizeDays(n: number): string {
  if (n <= 0) return "Реализовано";
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} день`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) {
    return `${n} дня`;
  }
  return `${n} дней`;
}

export function IdeaVoteCard({
  idea,
  onVote,
  onOpenDetail,
  compact = false,
  denseText = false,
}: {
  idea: IdeaItem;
  onVote: (id: string, choice: Exclude<VoteChoice, null>) => void;
  onOpenDetail: (idea: IdeaItem) => void;
  compact?: boolean;
  denseText?: boolean;
}) {
  const totalVotes = idea.likes + idea.dislikes;

  return (
    <div
      className={`border-b border-[#efefef] py-6 first:pt-2 transition-colors ${
        compact
          ? "rounded-[16px] border border-[#efefef] p-5 bg-white shadow-[0_2px_10px_rgba(0,0,0,0.04)]"
          : ""
      }`}
    >
      <div className="flex flex-col min-[551px]:flex-row items-stretch min-[551px]:items-center justify-between gap-4">
        {/* Left text block */}
        <div className="flex-1 min-w-0">
          <div className="text-[12px] leading-4 text-[#8a8a8a] mb-1.5">
            Автор: <span className="font-semibold text-[#282828]">{idea.author}</span>
          </div>

          <button
            type="button"
            onClick={() => onOpenDetail(idea)}
            className="text-left group cursor-pointer"
          >
            <div className="text-[18px] leading-6 font-semibold text-[#282828] group-hover:text-[#65aae0] transition-colors mb-1.5">
              {idea.title}
            </div>
          </button>

          <p
            onClick={() => onOpenDetail(idea)}
            className={`${
              denseText ? "text-[12px] leading-[18px]" : "text-[14px] leading-5"
            } text-[#282828]/85 line-clamp-3 cursor-pointer m-0`}
          >
            {idea.description}
          </p>

          {idea.photos && idea.photos.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {idea.photos.map((photo, idx) => (
                <button
                  key={`${idea.id}-ph-${idx}`}
                  type="button"
                  onClick={() => onOpenDetail(idea)}
                  className="w-11 h-11 rounded-[6px] overflow-hidden border border-[#efefef] cursor-pointer"
                >
                  <img
                    src={photo}
                    alt={`${idea.title} — фото ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          {/* Mobile vote buttons row (<= 550px) */}
          <div className="flex min-[551px]:hidden items-center justify-between mt-4 gap-3">
            <div className="flex items-center gap-2 text-[12px] text-[#8a8a8a]">
              <VotesCountIcon className="w-4 h-4 text-[#8a8a8a]" />
              <span>{pluralizeVotes(totalVotes)}</span>
            </div>
          </div>

          <div className="flex min-[551px]:hidden items-center gap-3 mt-3">
            <button
              type="button"
              onClick={() => onVote(idea.id, "like")}
              aria-label="Поддержать идею"
              className={`flex-1 h-12 rounded-[10px] border flex items-center justify-center transition-colors cursor-pointer ${
                idea.userVote === "like"
                  ? "bg-[#12cf90] border-[#12cf90] text-white"
                  : "bg-white border-[#efefef] text-[#12cf90] hover:bg-[#eefcf7]"
              }`}
            >
              <ThumbUpIcon className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => onVote(idea.id, "dislike")}
              aria-label="Против идеи"
              className={`flex-1 h-12 rounded-[10px] border flex items-center justify-center transition-colors cursor-pointer ${
                idea.userVote === "dislike"
                  ? "bg-[#ff5f76] border-[#ff5f76] text-white"
                  : "bg-white border-[#efefef] text-[#ff5f76] hover:bg-[#fff2f4]"
              }`}
            >
              <ThumbDownIcon className="w-5 h-5" />
            </button>
          </div>

          {/* Meta footer */}
          <div className="flex flex-wrap items-center justify-between gap-4 mt-3.5 text-[12px] text-[#8a8a8a]">
            <div className="hidden min-[551px]:flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <VotesCountIcon className="w-4 h-4 text-[#8a8a8a]" />
                <span>{pluralizeVotes(totalVotes)}</span>
              </span>
              <button
                type="button"
                onClick={() => onOpenDetail(idea)}
                className="inline-flex items-center gap-1 text-[#8a8a8a] hover:text-[#65aae0] cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>{idea.comments.length}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-[#8a8a8a]">
              <ClockIcon className="w-4 h-4 text-[#8a8a8a]" />
              <span>{pluralizeDays(idea.daysLeft)}</span>
            </div>
          </div>
        </div>

        {/* Desktop / Tablet right vote buttons */}
        <div className="hidden min-[551px]:flex items-center gap-4 shrink-0">
          <button
            type="button"
            onClick={() => onVote(idea.id, "like")}
            aria-label="Голосовать за идею"
            className={`w-[56px] h-[56px] rounded-[12px] border flex items-center justify-center transition-all cursor-pointer ${
              idea.userVote === "like"
                ? "bg-[#12cf90] border-[#12cf90] text-white shadow-sm"
                : "bg-white border-[#efefef] text-[#12cf90] hover:bg-[#eefcf7] hover:border-[#12cf90]/40"
            }`}
          >
            <ThumbUpIcon className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => onVote(idea.id, "dislike")}
            aria-label="Голосовать против идеи"
            className={`w-[56px] h-[56px] rounded-[12px] border flex items-center justify-center transition-all cursor-pointer ${
              idea.userVote === "dislike"
                ? "bg-[#ff5f76] border-[#ff5f76] text-white shadow-sm"
                : "bg-white border-[#efefef] text-[#ff5f76] hover:bg-[#fff2f4] hover:border-[#ff5f76]/40"
            }`}
          >
            <ThumbDownIcon className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
