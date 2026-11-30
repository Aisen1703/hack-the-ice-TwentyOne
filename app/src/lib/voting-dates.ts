import type { IdeaItem } from "./types";
export function formatYakutskDate(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return new Intl.DateTimeFormat("ru-RU", {timeZone:"Asia/Yakutsk", day:"2-digit",month:"2-digit",year:"numeric", ...(value.includes("T") ? {hour:"2-digit",minute:"2-digit"} as const : {})}).format(date);
}
export function votingState(idea: IdeaItem, now = Date.now()) {
  if (!idea.survey) return idea.status === "voting" ? "active" : "closed";
  if (now < Date.parse(idea.survey.startsAt)) return "upcoming";
  if (now > Date.parse(idea.survey.endsAt) || idea.survey.status !== "active" || idea.status !== "voting") return "closed";
  return "active";
}
export function remainingDays(idea: IdeaItem, now = Date.now()) {
  return idea.survey ? Math.max(0, Math.ceil((Date.parse(idea.survey.endsAt)-now)/86400000)) : idea.daysLeft;
}
