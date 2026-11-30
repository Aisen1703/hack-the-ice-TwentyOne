"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  MapPin,
  MessageSquare,
  Send,
  ShieldCheck,
  ThumbsUp,
  Vote,
} from "lucide-react";
import {
  ApiError,
  castVote,
  createComment,
  fetchIdeaDetail,
  fetchSurvey,
  mediaUrl,
  supportIdea,
  type IdeaDetailOut,
  type SurveyOut,
} from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useApp } from "@/providers/AppProvider";
import { categoryLabel, pickLang, statusLabel, t } from "@/lib/i18n";
import { formatUserError } from "@/lib/errors";
import { formatYakutskDate } from "@/lib/voting-dates";

const LIFECYCLE_STEPS = [
  { key: "pending_moderation", ru: "Проверка", sah: "Бэрэбиэркэ" },
  { key: "published", ru: "Опубликовано", sah: "Бэчээттэннэ" },
  { key: "voting", ru: "Голосование", sah: "Куоластааһын" },
  { key: "planned", ru: "В плане", sah: "Былааҥҥа" },
  { key: "in_progress", ru: "В работе", sah: "Үлэҕэ" },
  { key: "completed", ru: "Реализовано", sah: "Олоххо киирдэ" },
];

export function IdeaDetailDialog({
  ideaId,
  open,
  onOpenChange,
  onIdeaUpdated,
}: {
  ideaId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onIdeaUpdated?: () => void;
}) {
  const { lang, user, refreshUser } = useApp();
  const [idea, setIdea] = useState<IdeaDetailOut | null>(null);
  const [survey, setSurvey] = useState<SurveyOut | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [commentBody, setCommentBody] = useState("");
  const [commentStatus, setCommentStatus] = useState<{
    type: "ok" | "pending" | "error";
    text: string;
  } | null>(null);
  const [commentBusy, setCommentBusy] = useState(false);

  const [voteNotice, setVoteNotice] = useState<{
    type: "ok" | "conflict" | "error";
    text: string;
  } | null>(null);
  const [voteBusy, setVoteBusy] = useState(false);

  useEffect(() => {
    if (!open || !ideaId) {
      setIdea(null);
      setSurvey(null);
      setCommentStatus(null);
      setVoteNotice(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    fetchIdeaDetail(ideaId)
      .then(async (detail) => {
        if (!active) return;
        setIdea(detail);
        if (detail.linked_survey_id) {
          try {
            const s = await fetchSurvey(detail.linked_survey_id);
            if (active) setSurvey(s);
          } catch {
            // ignore survey load failure
          }
        } else {
          setSurvey(null);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(formatUserError(err, lang));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, ideaId, lang]);

  async function handleSupport() {
    if (!idea) return;
    if (!user) {
      setVoteNotice({
        type: "error",
        text:
          lang === "sah"
            ? "Көҕүлээһини өйүүргэ бастаан аккаунккар киир."
            : "Войдите, чтобы поддержать инициативу.",
      });
      return;
    }
    try {
      const res = await supportIdea(idea.id);
      setIdea({ ...idea, support_count: res.support_count, supported_by_me: res.supported_by_me });
      onIdeaUpdated?.();
    } catch (err) {
      setVoteNotice({
        type: "error",
        text: formatUserError(err, lang, "support"),
      });
    }
  }

  async function handleVote(optionId: number) {
    if (!survey) return;
    if (!user) {
      setVoteNotice({
        type: "error",
        text:
          lang === "sah"
            ? "Куоластыыргар төлөпүөнүнэн (SMS) эбэтэр ЕСИА нөҥүө киир."
            : "Войдите по SMS или через ЕСИА для голосования.",
      });
      return;
    }
    setVoteBusy(true);
    setVoteNotice(null);
    try {
      const res = await castVote(survey.id, optionId);
      setSurvey(res.survey);
      setVoteNotice({
        type: "ok",
        text: `${res.message}${res.points_awarded > 0 ? ` Начислено +${res.points_awarded} балла.` : ""}`,
      });
      await refreshUser();
      onIdeaUpdated?.();
    } catch (err) {
      const isConflict = err instanceof ApiError && err.status === 409;
      setVoteNotice({
        type: isConflict ? "conflict" : "error",
        text: formatUserError(err, lang, "vote"),
      });
    } finally {
      setVoteBusy(false);
    }
  }

  async function handleCommentSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!idea || !commentBody.trim()) return;
    if (!user) {
      setCommentStatus({
        type: "error",
        text:
          lang === "sah"
            ? "Санаа хаалларарга аккаунккар киир."
            : "Войдите, чтобы оставить комментарий.",
      });
      return;
    }
    setCommentBusy(true);
    setCommentStatus(null);
    try {
      const created = await createComment(idea.id, commentBody.trim());
      setCommentBody("");
      if (created.status === "published") {
        setIdea({
          ...idea,
          comments: [...idea.comments, created],
          comments_count: idea.comments_count + 1,
        });
        setCommentStatus({
          type: "ok",
          text: lang === "sah" ? "Санааҥ бэчээттэннэ!" : "Комментарий опубликован!",
        });
        onIdeaUpdated?.();
      } else {
        setCommentStatus({
          type: "pending",
          text:
            lang === "sah"
              ? "Санааҥ эбии бэрэбиэркэҕэ модераторга ыытылынна."
              : "Комментарий направлен на дополнительную проверку модератору.",
        });
      }
    } catch (err) {
      setCommentStatus({
        type: "error",
        text: formatUserError(err, lang),
      });
    } finally {
      setCommentBusy(false);
    }
  }

  const currentStepIndex = idea
    ? LIFECYCLE_STEPS.findIndex((s) => s.key === idea.status)
    : -1;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[720px] max-h-[90vh] overflow-y-auto rounded-2xl p-6 bg-white">
        {loading ? (
          <div className="py-10 text-center text-sm text-[#4B5563]">{t(lang, "loading")}</div>
        ) : error ? (
          <div className="py-8 text-center text-sm text-red-700">{error}</div>
        ) : idea ? (
          <>
            <DialogHeader>
              <div className="flex flex-wrap items-center gap-2 mb-1 text-xs">
                <span className="px-2.5 py-0.5 rounded-full bg-[#EBF3FF] text-[#0052CC] font-semibold">
                  {statusLabel(lang, idea.status)}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#F3F4F6] text-[#374151]">
                  {categoryLabel(lang, idea.category)}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#F3F4F6] text-[#4B5563]">
                  {pickLang(lang, idea.district_label, idea.district_label_sah)}
                </span>
              </div>
              <DialogTitle className="text-xl font-bold text-[#111827]">
                #{idea.id} · {pickLang(lang, idea.title, idea.title_sah)}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#6B7280]">
                Дата подачи: {formatYakutskDate(idea.created_at)} (ЯКТ)
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-5 mt-2">
              {/* Lifecycle status progress bar */}
              {currentStepIndex >= 0 && (
                <div className="p-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB]">
                  <div className="text-xs font-semibold text-[#4B5563] mb-2">
                    Этап жизненного цикла инициативы
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {LIFECYCLE_STEPS.map((step, idx) => {
                      const reached = idx <= currentStepIndex;
                      return (
                        <div
                          key={step.key}
                          className={`px-2 py-1.5 rounded-lg text-[11px] text-center font-semibold border ${
                            reached
                              ? "bg-[#0052CC] text-white border-[#0052CC]"
                              : "bg-white text-[#6B7280] border-[#E5E7EB]"
                          }`}
                        >
                          {lang === "sah" ? step.sah : step.ru}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <p className="text-sm leading-6 text-[#1F2937] whitespace-pre-line">
                {pickLang(lang, idea.description, idea.description_sah)}
              </p>

              {idea.latitude !== null && idea.longitude !== null && (
                <div className="flex items-center gap-2 text-xs text-[#4B5563] bg-[#F9FAFB] px-3 py-2 rounded-lg border border-[#E5E7EB]">
                  <MapPin size={15} className="text-[#0052CC]" />
                  <span>
                    Координаты: {idea.latitude.toFixed(5)}, {idea.longitude.toFixed(5)}
                  </span>
                </div>
              )}

              {idea.photos.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {idea.photos.map((p) => (
                    <div
                      key={p.id}
                      className="aspect-[4/3] rounded-xl overflow-hidden border border-[#E5E7EB]"
                    >
                      <img
                        src={mediaUrl(p.url)}
                        alt={idea.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Official OA Yakutsk Reply */}
              {idea.official_reply && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm font-bold text-emerald-900">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck size={18} />
                      {t(lang, "officialReply")}
                    </span>
                    {idea.official_reply_at && (
                      <span className="text-xs font-normal text-emerald-800">
                        {formatYakutskDate(idea.official_reply_at)}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-emerald-950 leading-relaxed">
                    {pickLang(lang, idea.official_reply, idea.official_reply_sah)}
                  </p>
                </div>
              )}

              {/* Support row */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB]">
                <span className="text-sm text-[#374151]">
                  Поддержали жителей: <strong>{idea.support_count}</strong>
                </span>
                <button
                  type="button"
                  disabled={idea.supported_by_me}
                  onClick={handleSupport}
                  className={`yak-button text-sm gap-1.5 border ${
                    idea.supported_by_me
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-[#0052CC] text-white border-[#0052CC]"
                  }`}
                >
                  {idea.supported_by_me ? <CheckCircle2 size={16} /> : <ThumbsUp size={16} />}
                  <span>
                    {idea.supported_by_me ? t(lang, "supportedBtn") : t(lang, "supportBtn")}
                  </span>
                </button>
              </div>

              {/* Linked Survey Voting */}
              {survey && (
                <div className="p-4 rounded-xl bg-[#F5F9FF] border border-[#0052CC]/30 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-sm text-[#003D99] flex items-center gap-1.5">
                      <Vote size={16} />
                      <span>
                        Опрос #{survey.id}: {pickLang(lang, survey.question, survey.question_sah)}
                      </span>
                    </div>
                    <span className="text-xs text-[#4B5563]">
                      Всего голосов: <strong>{survey.total_votes}</strong> · до{" "}
                      {formatYakutskDate(survey.ends_at)} (ЯКТ)
                    </span>
                  </div>

                  {voteNotice && (
                    <div
                      role="alert"
                      className={`p-3 rounded-lg text-xs font-semibold flex items-start gap-2 ${
                        voteNotice.type === "ok"
                          ? "bg-emerald-50 border border-emerald-300 text-emerald-900"
                          : voteNotice.type === "conflict"
                          ? "bg-red-50 border border-red-400 text-red-900"
                          : "bg-amber-50 border border-amber-300 text-amber-900"
                      }`}
                    >
                      {voteNotice.type === "conflict" && (
                        <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                      )}
                      <span>{voteNotice.text}</span>
                    </div>
                  )}

                  <div className="space-y-2">
                    {survey.options.map((opt) => {
                      const chosen = survey.user_voted_option_id === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={voteBusy || survey.status !== "active"}
                          onClick={() => handleVote(opt.id)}
                          className={`w-full text-left p-3 rounded-lg border transition cursor-pointer ${
                            chosen
                              ? "border-[#0052CC] bg-[#EBF3FF]"
                              : "border-[#D1D5DB] bg-white hover:border-[#0052CC]"
                          }`}
                        >
                          <div className="flex justify-between gap-2 text-sm font-semibold">
                            <span>
                              {pickLang(lang, opt.text, opt.text_sah)} {chosen ? "✓" : ""}
                            </span>
                            <span>
                              {opt.percent}% ({opt.votes_count})
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 rounded-full bg-[#E5E7EB] overflow-hidden">
                            <div
                              className="h-full bg-[#0052CC] rounded-full"
                              style={{ width: `${Math.min(100, opt.percent)}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Comments section */}
              <div className="pt-3 border-t border-[#E5E7EB] space-y-3">
                <div className="flex items-center gap-2 font-bold text-base text-[#111827]">
                  <MessageSquare size={18} className="text-[#0052CC]" />
                  <span>
                    {t(lang, "commentsTitle")} ({idea.comments.length})
                  </span>
                </div>

                {commentStatus && (
                  <div
                    role="status"
                    className={`p-3 rounded-lg text-xs font-medium ${
                      commentStatus.type === "ok"
                        ? "bg-emerald-50 border border-emerald-300 text-emerald-900"
                        : commentStatus.type === "pending"
                        ? "bg-amber-50 border border-amber-300 text-amber-950"
                        : "bg-red-50 border border-red-300 text-red-900"
                    }`}
                  >
                    {commentStatus.text}
                  </div>
                )}

                {user ? (
                  <form onSubmit={handleCommentSubmit} className="flex gap-2">
                    <textarea
                      rows={2}
                      required
                      minLength={2}
                      value={commentBody}
                      onChange={(e) => setCommentBody(e.target.value)}
                      placeholder={t(lang, "commentPlaceholder")}
                      className="yak-field flex-1 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={commentBusy}
                      className="yak-button bg-[#0052CC] text-white shrink-0 gap-1.5 text-sm"
                    >
                      <Send size={15} />
                      <span>{t(lang, "sendComment")}</span>
                    </button>
                  </form>
                ) : (
                  <div className="text-xs text-[#4B5563]">
                    <Link href="/login" className="text-[#0052CC] underline font-semibold">
                      Войдите
                    </Link>
                    , чтобы оставить комментарий.
                  </div>
                )}

                {idea.comments.length === 0 ? (
                  <p className="text-sm text-[#6B7280]">Комментариев пока нет.</p>
                ) : (
                  <div className="space-y-2.5">
                    {idea.comments.map((c) => (
                      <div
                        key={c.id}
                        className="p-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB]"
                      >
                        <div className="flex justify-between gap-2 text-xs text-[#6B7280] mb-1">
                          <strong className="text-[#111827]">{c.author_name}</strong>
                          <span>{formatYakutskDate(c.created_at)}</span>
                        </div>
                        <p className="text-sm text-[#1F2937]">
                          {pickLang(lang, c.body, c.body_sah)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
