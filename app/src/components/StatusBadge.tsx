"use client";

import { useApp } from "@/providers/AppProvider";
import { statusLabel } from "@/lib/i18n";

// Lifecycle status -> token colour (research.md §2.1). Colour is never the only carrier: the label is always shown.
const TONE: Record<string, { fg: string; bg: string }> = {
  pending_moderation: { fg: "var(--yak-warning)", bg: "var(--yak-warning-bg)" },
  published: { fg: "var(--yak-primary)", bg: "var(--yak-primary-50)" },
  voting: { fg: "var(--yak-primary)", bg: "var(--yak-primary-50)" },
  planned: { fg: "var(--yak-navy)", bg: "var(--yak-primary-50)" },
  in_progress: { fg: "var(--yak-primary-dark)", bg: "var(--yak-primary-50)" },
  completed: { fg: "var(--yak-success)", bg: "var(--yak-success-bg)" },
  rejected: { fg: "var(--yak-danger)", bg: "var(--yak-danger-bg)" },
  merged: { fg: "var(--yak-text-2)", bg: "var(--yak-bg)" },
};

export function statusColor(status: string): string {
  return (TONE[status] ?? TONE.merged).fg;
}

export function StatusBadge({ status, className = "" }: { status: string; className?: string }) {
  const { lang } = useApp();
  const tone = TONE[status] ?? TONE.merged;
  return (
    <span className={`yak-badge ${className}`} style={{ color: tone.fg, backgroundColor: tone.bg }}>
      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: tone.fg }} />
      {statusLabel(lang, status)}
    </span>
  );
}
