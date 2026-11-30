export function formatYakutskDate(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Asia/Yakutsk",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(value.includes("T") ? ({ hour: "2-digit", minute: "2-digit" } as const) : {}),
  }).format(date);
}

export function remainingDaysFromIso(endsAt?: string | null, now = Date.now()): number {
  if (!endsAt) return 0;
  const endTs = Date.parse(endsAt);
  if (!Number.isFinite(endTs)) return 0;
  return Math.max(0, Math.ceil((endTs - now) / 86400000));
}
