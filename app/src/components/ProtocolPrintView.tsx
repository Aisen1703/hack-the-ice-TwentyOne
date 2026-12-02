"use client";

import { Printer, X } from "lucide-react";
import type { SurveyProtocolOut } from "@/lib/api";
import { pickLang, t, tf } from "@/lib/i18n";
import { formatYakutskDate } from "@/lib/voting-dates";
import { useApp } from "@/providers/AppProvider";

export function ProtocolPrintView({
  protocol,
  onClose,
}: {
  protocol: SurveyProtocolOut;
  onClose: () => void;
}) {
  const { lang } = useApp();

  return (
    <section
      aria-label={t(lang, "protocolDocTitle")}
      className="yak-card space-y-5 border-2 border-yak-primary bg-yak-surface p-5 sm:p-8"
    >
      <div
        data-no-print="true"
        className="flex flex-wrap items-center justify-between gap-3 border-b border-yak-border pb-4 print:hidden"
      >
        <p className="text-base font-bold text-yak-primary-dark">
          {t(lang, "protocolDocTitle")} · {tf(lang, "protocolSurveyNum", { n: protocol.survey_id })}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="yak-button yak-button--primary min-h-12 text-sm"
          >
            <Printer size={18} aria-hidden />
            <span>{t(lang, "protocolSavePdfBtn")}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="yak-button yak-button--ghost min-h-12 text-sm"
          >
            <X size={18} aria-hidden />
            <span>{t(lang, "protocolCloseBtn")}</span>
          </button>
        </div>
      </div>

      <div data-protocol-sheet="true" className="space-y-6 text-yak-text">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-yak-border pb-4">
          <div className="flex items-start gap-3">
            <img
              src="/images/yakutsk-logo.png"
              alt={t(lang, "logoAlt")}
              width={44}
              height={48}
              data-keep-visible="true"
              className="h-12 w-auto shrink-0 object-contain"
            />
            <div className="space-y-1">
              <p className="text-sm font-bold uppercase tracking-wide text-yak-text-2">
                {t(lang, "protocolOrgTitle")}
              </p>
              <h2 className="text-xl font-extrabold text-yak-text">
                {t(lang, "protocolDocTitle")} ({tf(lang, "protocolSurveyNum", { n: protocol.survey_id })})
              </h2>
            </div>
          </div>
          <span className="yak-chip">
            {t(lang, protocol.status === "active" ? "protocolStatusActive" : "protocolStatusClosed")}
          </span>
        </div>

        <div className="space-y-1.5">
          <p className="text-lg font-bold text-yak-text break-words">
            {pickLang(lang, protocol.question, protocol.question_sah)}
          </p>
          <p className="text-sm text-yak-text-2">
            {tf(lang, "protocolPeriod", {
              start: formatYakutskDate(protocol.starts_at),
              end: formatYakutskDate(protocol.ends_at),
            })}
          </p>
          <p className="text-sm text-yak-text-2">
            {tf(lang, "protocolGeneratedAt", { date: formatYakutskDate(protocol.generated_at) })}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-yak-border bg-yak-bg p-3 text-center">
            <div className="text-2xl font-extrabold text-yak-primary">{protocol.total_votes}</div>
            <div className="text-xs font-semibold text-yak-text-2">{t(lang, "modAuditTotal")}</div>
          </div>
          <div className="rounded-lg border border-yak-border bg-yak-bg p-3 text-center">
            <div className="text-2xl font-extrabold text-yak-success">{protocol.unique_voters}</div>
            <div className="text-xs font-semibold text-yak-text-2">{t(lang, "modAuditUnique")}</div>
          </div>
          <div className="rounded-lg border border-yak-border bg-yak-bg p-3 text-center">
            <div className="text-2xl font-extrabold text-yak-danger">{protocol.blocked_attempts_total}</div>
            <div className="text-xs font-semibold text-yak-text-2">{t(lang, "modAuditBlocked")}</div>
          </div>
        </div>

        <div className="space-y-2 overflow-x-auto">
          <h3 className="text-base font-bold text-yak-text">{t(lang, "protocolOptionsTitle")}</h3>
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-yak-border text-yak-text-2">
                <th className="py-2 pr-3">{t(lang, "protocolColOption")}</th>
                <th className="py-2 pr-3 text-right">{t(lang, "protocolColVotes")}</th>
                <th className="py-2 text-right">{t(lang, "protocolColShare")}</th>
              </tr>
            </thead>
            <tbody>
              {protocol.options.map((opt) => (
                <tr key={opt.id} className="border-b border-yak-border">
                  <td className="py-2 pr-3 font-medium break-words">
                    {pickLang(lang, opt.text, opt.text_sah)}
                  </td>
                  <td className="py-2 pr-3 text-right font-semibold">{opt.votes_count}</td>
                  <td className="py-2 text-right font-semibold">{opt.percent}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="space-y-2 overflow-x-auto">
          <h3 className="text-base font-bold text-yak-text">{t(lang, "protocolDistrictsTitle")}</h3>
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-yak-border text-yak-text-2">
                <th className="py-2 pr-3">{t(lang, "protocolColDistrict")}</th>
                <th className="py-2 pr-3 text-right">{t(lang, "protocolColVotes")}</th>
                <th className="py-2 text-right">{t(lang, "protocolColShare")}</th>
              </tr>
            </thead>
            <tbody>
              {[...protocol.district_breakdown]
                .filter((row) => row.district_id !== null || row.votes_count > 0)
                .sort((a, b) => b.votes_count - a.votes_count)
                .map((row, idx) => (
                <tr key={row.district_id ?? `unspecified-${idx}`} className="border-b border-yak-border">
                  <td className="py-2 pr-3 break-words">
                    {row.district_id === null
                      ? t(lang, "receiptDistrictUnspecified")
                      : pickLang(lang, row.district_label, row.district_label_sah)}
                  </td>
                  <td className="py-2 pr-3 text-right font-semibold">{row.votes_count}</td>
                  <td className="py-2 text-right font-semibold">{row.percent}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="space-y-2 overflow-x-auto">
          <h3 className="text-base font-bold text-yak-text">{t(lang, "protocolBlockedTitle")}</h3>
          {protocol.blocked_by_reason.length === 0 ? (
            <p className="text-sm text-yak-text-2">{t(lang, "protocolNoBlocked")}</p>
          ) : (
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-yak-border text-yak-text-2">
                  <th className="py-2 pr-3">{t(lang, "protocolColReason")}</th>
                  <th className="py-2 text-right">{t(lang, "protocolColCount")}</th>
                </tr>
              </thead>
              <tbody>
                {protocol.blocked_by_reason.map((row) => (
                  <tr key={row.reason} className="border-b border-yak-border">
                    <td className="py-2 pr-3 break-words">{row.label_ru}</td>
                    <td className="py-2 text-right font-semibold">{row.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="space-y-6 border-t border-yak-border pt-4">
          <p className="text-xs text-yak-text-2">{t(lang, "protocolPrivacyNote")}</p>
          <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-end sm:justify-between">
            <span className="text-sm font-semibold text-yak-text">{t(lang, "protocolSignRole")}</span>
            <div className="space-y-1 text-right">
              <div className="border-b border-yak-text px-24 pt-4" />
              <p className="text-xs text-yak-text-2">{t(lang, "protocolSignLine")}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
