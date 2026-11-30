"use client";

import { formatYakutskDate, votingState, remainingDays } from "@/lib/voting-dates";
import React, { useState } from "react";
import { IdeaItem, VoteChoice } from "@/lib/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  ClockIcon,
  ThumbDownIcon,
  ThumbUpIcon,
  VotesCountIcon,
} from "@/components/icons/CrowdIcons";
import { MapPin, MessageSquare, Send } from "lucide-react";

export function IdeaDetailDialog({
  idea,
  open,
  onOpenChange,
  onVote,
  onAddComment,
}: {
  idea: IdeaItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onVote: (id: string, choice: Exclude<VoteChoice, null>) => void;
  onAddComment: (id: string, author: string, text: string) => void;
}) {
  const [commentAuthor, setCommentAuthor] = useState("");
  const [commentText, setCommentText] = useState("");

  if (!idea) return null;

  const state = votingState(idea);
  const days = remainingDays(idea);
  const statusLabel =
    idea.status === "implemented"
      ? "Реализовано"
      : idea.status === "voting"
      ? (state === "active" ? "Идёт голосование" : state === "upcoming" ? "Скоро начнётся" : "Голосование завершено")
      : "На рассмотрении";

  const statusColor =
    idea.status === "implemented"
      ? "bg-[#059669]/15 text-[#0a8d61]"
      : "bg-[#0052CC]/15 text-[#1473e6]";

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!idea || !commentText.trim()) return;
    onAddComment(idea.id, commentAuthor, commentText);
    setCommentText("");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[680px] max-h-[90vh] overflow-y-auto rounded-[24px] p-6 bg-white">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <Badge className={`${statusColor} border-0 font-medium`}>
              {statusLabel}
            </Badge>
            <Badge variant="outline" className="border-[#dedede] text-[#575756]">
              {idea.sphereName}
            </Badge>
            <Badge variant="outline" className="border-[#dedede] text-[#8a8a8a]">
              {idea.district}
            </Badge>
          </div>
          <DialogTitle className="text-[22px] leading-7 font-semibold text-[#282828]">
            {idea.title}
          </DialogTitle>
          <DialogDescription className="text-[13px] text-[#8a8a8a]">
            Автор: <span className="font-semibold text-[#282828]">{idea.author}</span> · Тема: {idea.theme}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-5 mt-1">
          <p className="text-[15px] leading-6 text-[#282828] whitespace-pre-line">
            {idea.description}
          </p>

          {idea.address && (
            <div className="flex items-center gap-2 text-[14px] text-[#575756] bg-[#f7f7f7] px-3.5 py-2.5 rounded-[12px]">
              <MapPin className="w-4 h-4 text-[#0052CC] shrink-0" />
              <span>{idea.address}</span>
            </div>
          )}

          {idea.photos && idea.photos.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {idea.photos.map((src, i) => (
                <div
                  key={`${idea.id}-modal-ph-${i}`}
                  className="aspect-[4/3] rounded-[12px] overflow-hidden border border-[#E5E7EB]"
                >
                  <img
                    src={src}
                    alt={`${idea.title} ${i + 1}`}
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="mt-3 space-y-1 text-sm text-[#4B5563]">
            <p>Опубликовано: {formatYakutskDate(idea.createdAt)}</p>
            {idea.survey && <>
              <p>Начало голосования: {formatYakutskDate(idea.survey.startsAt)}</p>
              <p>Окончание: {formatYakutskDate(idea.survey.endsAt)} (ЯКТ)</p>
            </>}
          </div>
          {idea.survey && <div className="space-y-2"><h3 className="font-semibold">{idea.survey.question}</h3><p>{idea.survey.description}</p></div>}
          {/* Voting Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-[16px] bg-[#fafafa] border border-[#E5E7EB]">
            <div className="flex items-center gap-5 text-[14px] text-[#575756]">
              <span className="inline-flex items-center gap-1.5">
                <VotesCountIcon className="w-4 h-4 text-[#8a8a8a]" />
                <span>Всего голосов: {idea.likes + idea.dislikes + (idea.abstentions ?? 0)}</span>
              </span>
              {state === "active" && days > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <ClockIcon className="w-4 h-4 text-[#8a8a8a]" />
                  <span>Осталось {days} дн.</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={state !== "active" || !!idea.userVote}
              onClick={() => onVote(idea.id, "like")}
                className={`inline-flex items-center gap-2 h-10 px-4 rounded-[10px] border text-[14px] font-medium transition-colors cursor-pointer ${
                  idea.userVote === "like"
                    ? "bg-[#059669] border-[#059669] text-white"
                    : "bg-white border-[#dedede] text-[#059669] hover:bg-[#eefcf7]"
                }`}
              >
                <ThumbUpIcon className="w-4 h-4" />
                <span>Поддерживаю ({idea.likes})</span>
              </button>
              <button
                type="button"
                disabled={state !== "active" || !!idea.userVote}
              onClick={() => onVote(idea.id, "dislike")}
                className={`inline-flex items-center gap-2 h-10 px-4 rounded-[10px] border text-[14px] font-medium transition-colors cursor-pointer ${
                  idea.userVote === "dislike"
                    ? "bg-[#DC2626] border-[#DC2626] text-white"
                    : "bg-white border-[#dedede] text-[#DC2626] hover:bg-[#fff2f4]"
                }`}
              >
                <ThumbDownIcon className="w-4 h-4" />
                <span>Не поддерживаю ({idea.dislikes})</span>
              </button>
              <button type="button" disabled={state !== "active" || !!idea.userVote} onClick={() => onVote(idea.id, "abstain")} className="yak-button border">Воздержался ({idea.abstentions ?? 0})</button>
              {idea.userVote && <p role="status">Вы уже проголосовали</p>}
            </div>
          </div>

          {/* Comments Section */}
          <div className="pt-2 border-t border-[#E5E7EB]">
            <div className="flex items-center gap-2 mb-3 text-[16px] font-semibold text-[#282828]">
              <MessageSquare className="w-4 h-4 text-[#0052CC]" />
              <span>Комментарии ({idea.comments.length})</span>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 mb-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <Input
                  value={commentAuthor}
                  onChange={(e) => setCommentAuthor(e.target.value)}
                  placeholder="Ваше имя (необязательно)"
                  className="h-10 rounded-[10px] border-[#dedede]"
                />
                <div className="sm:col-span-2 flex gap-2">
                  <Textarea
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Напишите комментарий к идее..."
                    rows={1}
                    className="min-h-[40px] rounded-[10px] border-[#dedede] resize-none"
                  />
                  <Button
                    type="submit"
                    className="h-10 px-4 rounded-[10px] bg-[#0052CC] hover:bg-[#0043A8] text-white shrink-0 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </form>

            {idea.comments.length === 0 ? (
              <p className="text-[14px] text-[#8a8a8a] py-2">
                Пока нет комментариев. Станьте первым, кто выскажет мнение!
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {idea.comments.map((comment) => (
                  <div
                    key={comment.id}
                    className="p-3.5 rounded-[12px] bg-[#f7f7f7] border border-[#E5E7EB]"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[13px] font-semibold text-[#282828]">
                        {comment.author}
                      </span>
                      <span className="text-[12px] text-[#8a8a8a]">
                        {comment.createdAt}
                      </span>
                    </div>
                    <p className="text-[14px] leading-5 text-[#282828]">
                      {comment.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
