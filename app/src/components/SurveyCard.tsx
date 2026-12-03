"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, CheckCircle2, Copy, Lock, MessageSquare, Receipt, ShieldAlert } from "lucide-react";
import { ApiError, castVote, type SurveyOut } from "@/lib/api";
import { formatUserError } from "@/lib/errors";
import { categoryLabel, pickLang, t, tf } from "@/lib/i18n";
import { copyTextToClipboard } from "@/lib/utils";
import { formatYakutskDate, remainingDaysFromIso } from "@/lib/voting-dates";
import { ShareButton } from "@/components/ShareButton";
import { useApp } from "@/providers/AppProvider";

type Feedback = { type: "ok" | "conflict" | "error"; text: string };
type VoteReceipt = {
  code: string;
  votedAt: string;
  districtLabel?: string | null;
  districtLabelSah?: string | null;
};

/** Official survey: options with live % scales, one vote per resident (the server enforces it). */
export function SurveyCard({
  survey: s,
  onUpdated,
  onOpenIdea,
  className = "",
}: {
  survey: SurveyOut;
  onUpdated?: (survey: SurveyOut) => void;
  onOpenIdea?: (ideaId: number) => void;
  className?: string;
}) {
  const { lang, user, refreshUser } = useApp();
  const pathname = usePathname() || "/";
  const [choice, setChoice] = useState<number | null>(s.user_voted_option_id);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [receipt, setReceipt] = useState<VoteReceipt | null>(null);
  const [receiptCopied, setReceiptCopied] = useState(false);

  const active = s.status === "active";
  const canVote = active && !s.already_voted && Boolean(user);

  async function handleCopyReceipt(code: string) {
    const ok = await copyTextToClipboard(code);
    if (ok) {
      setReceiptCopied(true);
      setTimeout(() => setReceiptCopied(false), 2500);
    }
  }

  async function handleVote(e: React.FormEvent) {
    e.preventDefault();
    if (!user || choice === null) return;
    setSending(true);
    setFeedback(null);
    try {
      const res = await castVote(s.id, choice);
      onUpdated?.(res.survey);
      if (res.receipt_code) {
        setReceipt({
          code: res.receipt_code,
          votedAt: res.voted_at || new Date().toISOString(),
          districtLabel: res.district_label,
          districtLabelSah: res.district_label_sah,
        });
      }
      const points = res.points_awarded > 0 ? ` ${tf(lang, "surveyPoints", { n: res.points_awarded })}` : "";
      setFeedback({ type: "ok", text: `${t(lang, "surveyVoteOk")}${points}` });
      await refreshUser();
    } catch (err) {
      // Repeat vote (2nd session / same phone or Gosuslugi) -> polite message, results stay unchanged.
      const conflict = err instanceof ApiError && err.status === 409;
      setFeedback({ type: conflict ? "conflict" : "error", text: formatUserError(err, lang, "vote") });
    } finally {
      setSending(false);
    }
  }

  return (
    <article
      className={`yak-card flex flex-col gap-4 p-5 sm:p-6 ${s.is_protected ? "border-2 border-yak-primary" : ""} ${className}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        {s.is_protected && (
          <span className="yak-badge bg-yak-primary text-white">
            <Lock size={14} aria-hidden />
            {t(lang, "pinnedProtected")}
          </span>
        )}
        <span
          className={`yak-badge ${active ? "bg-yak-success-bg text-yak-success" : "bg-yak-bg text-yak-text-2"}`}
        >
          {active
            ? `${t(lang, "activeVoting")} · ${tf(lang, "surveyDaysLeft", { n: remainingDaysFromIso(s.ends_at) })}`
            : t(lang, "closedVoting")}
        </span>
        <span className="yak-chip">{categoryLabel(lang, s.category)}</span>
        {s.district_label && <span className="yak-chip">{pickLang(lang, s.district_label, s.district_label_sah)}</span>}
      </div>

      <div>
        <h3 className="text-xl font-bold leading-snug text-yak-text break-words">
          {pickLang(lang, s.question, s.question_sah)}
        </h3>
        {s.description && (
          <p className="mt-1 text-base leading-relaxed text-yak-text-2">{pickLang(lang, s.description, s.description_sah)}</p>
        )}
      </div>

      {feedback && (
        <div
          role={feedback.type === "ok" ? "status" : "alert"}
          className={`flex items-start gap-2 rounded-lg border p-3 text-base font-semibold ${
            feedback.type === "ok"
              ? "border-yak-success/40 bg-yak-success-bg text-yak-success"
              : feedback.type === "conflict"
                ? "border-yak-danger/40 bg-yak-danger-bg text-yak-danger"
                : "border-yak-warning/40 bg-yak-warning-bg text-yak-warning"
          }`}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 size={20} aria-hidden className="mt-0.5 shrink-0" />
          ) : (
            <ShieldAlert size={20} aria-hidden className="mt-0.5 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {receipt && (
        <div
          role="status"
          className="space-y-2 rounded-xl border border-yak-primary/40 bg-yak-primary-50 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-base font-bold text-yak-primary-dark">
              <Receipt size={18} aria-hidden className="shrink-0" />
              <span>{t(lang, "receiptTitle")}</span>
            </span>
            <button
              type="button"
              onClick={() => void handleCopyReceipt(receipt.code)}
              className="yak-button yak-button--secondary min-h-12 text-sm"
            >
              {receiptCopied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
              <span>{receiptCopied ? t(lang, "receiptCopied") : t(lang, "receiptCopyBtn")}</span>
            </button>
          </div>
          <div className="rounded-lg border border-yak-border bg-yak-surface px-3 py-2">
            <p className="text-xs font-semibold text-yak-text-2">{t(lang, "receiptCodeLabel")}</p>
            <p className="font-mono text-xl font-extrabold tracking-wide text-yak-text break-all">
              {receipt.code}
            </p>
          </div>
          <p className="text-sm text-yak-text-2">
            {t(lang, "receiptTimeLabel")}:{" "}
            <strong className="text-yak-text">{formatYakutskDate(receipt.votedAt)}</strong>
          </p>
          <p className="text-sm text-yak-text-2">
            {t(lang, "receiptDistrictLabel")}:{" "}
            <strong className="text-yak-text">
              {receipt.districtLabel
                ? pickLang(lang, receipt.districtLabel, receipt.districtLabelSah)
                : t(lang, "receiptDistrictUnspecified")}
            </strong>
          </p>
          <p className="text-sm text-yak-text-2">{t(lang, "receiptNote")}</p>
        </div>
      )}

      <form onSubmit={handleVote} className="flex flex-col gap-3">
        <fieldset className="flex flex-col gap-2" disabled={!canVote || sending}>
          <legend className="sr-only">{t(lang, "surveyChoose")}</legend>
          {s.options.map((opt) => {
            const mine = s.user_voted_option_id === opt.id;
            const picked = choice === opt.id;
            return (
              <label
                key={opt.id}
                className={`block cursor-pointer rounded-lg border p-3 transition-colors ${
                  picked || mine ? "border-yak-primary bg-yak-primary-50" : "border-yak-border bg-yak-surface hover:border-yak-primary"
                } ${canVote ? "" : "cursor-default"}`}
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="flex min-w-0 items-start gap-2.5">
                    {canVote && (
                      <input
                        type="radio"
                        name={`survey-${s.id}`}
                        value={opt.id}
                        checked={picked}
                        onChange={() => setChoice(opt.id)}
                        className="mt-1.5 h-4 w-4 shrink-0 accent-[var(--yak-primary)]"
                      />
                    )}
                    <span className="min-w-0 text-base font-semibold text-yak-text break-words">
                      {pickLang(lang, opt.text, opt.text_sah)}
                      {mine && (
                        <span className="ml-2 inline-flex items-center gap-1 text-sm text-yak-success">
                          <CheckCircle2 size={14} aria-hidden />
                          {t(lang, "surveyYourChoice")}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="shrink-0 text-base font-bold tabular-nums text-yak-primary">
                    {opt.percent}%<span className="ml-1 text-sm font-medium text-yak-text-2">({opt.votes_count})</span>
                  </span>
                </span>
                <span className="yak-bar mt-2 block" aria-hidden>
                  <span className="yak-bar-fill block" style={{ width: `${Math.min(100, opt.percent)}%` }} />
                </span>
              </label>
            );
          })}
        </fieldset>

        {active && !user && (
          <div className="flex flex-col gap-2 rounded-lg bg-yak-primary-50 p-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-base text-yak-primary-dark">{t(lang, "surveyLoginRequired")}</p>
            <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="yak-button yak-button--primary shrink-0">
              {t(lang, "surveyLoginCta")}
            </Link>
          </div>
        )}
        {canVote && (
          <button type="submit" disabled={choice === null || sending} className="yak-button yak-button--primary w-full sm:w-auto sm:self-start">
            {sending ? t(lang, "surveySending") : t(lang, "voteButton")}
          </button>
        )}
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-yak-border pt-3 text-sm text-yak-text-2">
        <span className="tabular-nums">
          {tf(lang, "surveyTotalVotes", { n: s.total_votes })} ·{" "}
          {tf(lang, "surveyEndsAt", { date: formatYakutskDate(s.ends_at) })}
        </span>
        <span className="flex flex-wrap items-center gap-3">
          {s.already_voted && (
            <span className="inline-flex items-center gap-1 font-semibold text-yak-success">
              <CheckCircle2 size={16} aria-hidden />
              {t(lang, "alreadyVoted")}
            </span>
          )}
          {s.idea_id && onOpenIdea && (
            <button
              type="button"
              onClick={() => onOpenIdea(s.idea_id!)}
              className="inline-flex min-h-12 items-center gap-1 font-semibold text-yak-primary underline"
            >
              <MessageSquare size={16} aria-hidden />
              {t(lang, "surveyDiscuss")}
            </button>
          )}
          <ShareButton
            path={`/votes/${s.id}`}
            title={pickLang(lang, s.question, s.question_sah)}
            text={pickLang(lang, s.description, s.description_sah).slice(0, 140)}
          />
        </span>
      </div>
    </article>
  );
}
