const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");

export const TOKEN_STORAGE_KEY = "yakutsk_jwt_token_v1";
export const USER_STORAGE_KEY = "yakutsk_auth_user_v1";

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

export interface DistrictOut {
  id: number;
  slug: string;
  label: string;
  label_sah: string;
}

export interface UserOut {
  id: number;
  full_name: string;
  masked_phone: string;
  masked_esia_oid: string | null;
  is_esia_verified: boolean;
  auth_method: string;
  points: number;
  is_moderator: boolean;
  is_blocked: boolean;
  unread_decisions_count: number;
  district_id?: number | null;
  district_label?: string | null;
  district_label_sah?: string | null;
}

export interface AuthTokenOut {
  access_token: string;
  token_type: string;
  user: UserOut;
}

export interface SmsRequestOut {
  masked_phone: string;
  demo_code: string;
  expires_in_seconds: number;
}

export interface EsiaDemoProfileOut {
  esia_oid: string;
  masked_esia_oid: string | null;
  full_name: string;
  phone: string;
  masked_phone: string;
  description: string;
  code: string;
  state: string;
  callback_url: string;
}

export interface EsiaAuthorizeOut {
  provider: string;
  state: string;
  redirect_uri: string;
  expires_in_seconds: number;
  profiles: EsiaDemoProfileOut[];
}

export interface IdeaPhotoOut {
  id: number;
  url: string;
  content_type: string;
  size_bytes: number;
  nsfw_score: number;
  nsfw_flagged: boolean;
}

export interface CommentOut {
  id: number;
  idea_id: number;
  author_name: string;
  body: string;
  body_sah: string;
  status: string;
  toxicity_score: number;
  moderation_reason: string | null;
  created_at: string;
}

export interface DuplicateCandidate {
  idea_id: number;
  title: string;
  similarity: number;
  distance_m: number | null;
  match_reasons?: string[];
  other_district?: boolean;
  district_label?: string | null;
}

export interface ModerationReport {
  layer1?: {
    passed?: boolean;
    flags?: string[];
    elapsed_ms?: number;
    is_possible_duplicate?: boolean;
    geo_radius_m?: number;
    duplicates?: DuplicateCandidate[];
  };
  layer2?: {
    engine?: string;
    toxicity_score?: number;
    is_toxic?: boolean;
    reason?: string | null;
    elapsed_ms?: number;
    nsfw_engine?: string;
    nsfw_score?: number;
    is_nsfw_flagged?: boolean;
    photos_checked?: number;
  };
  layer3?: {
    engine?: string;
    mode?: "local_only" | "external_cloud" | "local_fallback" | string;
    external_used?: boolean;
    ai_draft_unavailable?: boolean;
    suggested_category?: string;
    summary?: string;
    verdict?: "approve" | "review" | "reject" | string;
    reason?: string;
    survey_draft?: {
      question?: string;
      question_sah?: string;
      options?: string[];
      options_sah?: string[];
    };
  };
}

export type IdeaVoteType = "for" | "against";

export interface IdeaOut {
  id: number;
  district_id: number;
  district_label: string;
  district_label_sah: string;
  category: string;
  title: string;
  title_sah: string;
  description: string;
  description_sah: string;
  latitude: number | null;
  longitude: number | null;
  status: string;
  duplicate_of_id: number | null;
  duplicate_of_title: string | null;
  duplicate_of_title_sah: string | null;
  duplicate_of_accessible: boolean;
  rejection_reason: string | null;
  official_reply: string | null;
  official_reply_sah: string | null;
  official_reply_at: string | null;
  decision_at: string | null;
  decision_type: "rejected" | "merged" | "published" | "official_reply" | null;
  has_unread_decision: boolean;
  before_photo_url: string | null;
  after_photo_url: string | null;
  support_count: number;
  against_count: number;
  supported_by_me: boolean;
  my_vote: IdeaVoteType | null;
  linked_survey_id: number | null;
  photos: IdeaPhotoOut[];
  comments_count: number;
  moderation_report: ModerationReport | null;
  author_user_id?: number | null;
  author_name?: string | null;
  author_masked_phone?: string | null;
  is_quarantined?: boolean;
  created_at: string;
}

export interface IdeaDetailOut extends IdeaOut {
  comments: CommentOut[];
}

export interface IdeaMapPinOut {
  id: number;
  district_id: number;
  district_label: string;
  district_label_sah: string;
  category: string;
  title: string;
  title_sah: string;
  status: string;
  latitude: number | null;
  longitude: number | null;
  support_count: number;
  linked_survey_id: number | null;
}

export interface SurveyOptionOut {
  id: number;
  text: string;
  text_sah: string;
  votes_count: number;
  percent: number;
}

export interface SurveyOut {
  id: number;
  idea_id: number | null;
  district_id: number | null;
  district_label: string | null;
  district_label_sah: string | null;
  category: string;
  question: string;
  question_sah: string;
  description: string;
  description_sah: string;
  status: string;
  is_protected: boolean;
  implementation_status: string | null;
  decision_text: string | null;
  decision_text_sah: string | null;
  before_photo_url: string | null;
  after_photo_url: string | null;
  starts_at: string;
  ends_at: string;
  total_votes: number;
  already_voted: boolean;
  user_voted_option_id: number | null;
  options: SurveyOptionOut[];
}

export interface VoteOut {
  survey_id: number;
  option_id: number;
  points_awarded: number;
  message: string;
  receipt_code: string;
  voted_at: string;
  district_id?: number | null;
  district_label?: string | null;
  district_label_sah?: string | null;
  survey: SurveyOut;
}

export interface PointEventOut {
  id: number;
  event_type: string;
  points: number;
  entity_id: number;
  created_at: string;
}

export interface LeaderboardRowOut {
  rank: number;
  user_id: number;
  full_name: string;
  masked_phone: string;
  is_esia_verified: boolean;
  points: number;
  ideas_count: number;
  votes_count: number;
}

export interface CabinetVoteItem {
  survey_id: number;
  question: string;
  question_sah: string;
  status: string;
  implementation_status: string | null;
  chosen_option: string;
  chosen_option_sah: string;
  voted_at: string;
  receipt_code: string;
  district_id?: number | null;
  district_label?: string | null;
  district_label_sah?: string | null;
}

export type CabinetVoteRow = CabinetVoteItem;

export interface CabinetOut {
  user: UserOut;
  my_ideas: IdeaOut[];
  my_votes: CabinetVoteItem[];
  point_events: PointEventOut[];
}

export interface ModeratorMergeOut {
  merged_idea_id: number;
  target_idea_id: number;
  transferred_supports: number;
  transferred_against?: number;
  target_support_count: number;
  target_against_count?: number;
  status: string;
}

export interface AuditVoteRow {
  id: number;
  receipt_code: string;
  auth_method: string;
  district_label: string | null;
  district_label_sah: string | null;
  masked_phone: string;
  masked_esia_oid: string | null;
  option_text: string;
  created_at: string;
}

export interface AuditAttemptRow {
  id: number;
  masked_phone: string;
  masked_esia_oid: string | null;
  reason: string;
  created_at: string;
}

export interface SurveyAuditOut {
  survey_id: number;
  survey_question: string;
  total_votes: number;
  unique_in_db: number;
  blocked_attempts: number;
  votes: AuditVoteRow[];
  attempts: AuditAttemptRow[];
}

export interface ReceiptTraceOut {
  receipt_code: string;
  survey_id: number;
  survey_question: string;
  voted_at: string;
  auth_method: string;
  district_id: number | null;
  district_label: string | null;
  district_label_sah: string | null;
  masked_phone: string;
  masked_esia_oid: string | null;
  related_attempts: AuditAttemptRow[];
}

export interface ProtocolDistrictRow {
  district_id: number | null;
  district_label: string;
  district_label_sah: string;
  votes_count: number;
  percent: number;
}

export interface ProtocolBlockedReasonRow {
  reason: string;
  label_ru: string;
  count: number;
}

export interface SurveyProtocolOut {
  survey_id: number;
  question: string;
  question_sah: string;
  status: string;
  is_protected: boolean;
  starts_at: string;
  ends_at: string;
  generated_at: string;
  total_votes: number;
  unique_voters: number;
  blocked_attempts_total: number;
  options: SurveyOptionOut[];
  district_breakdown: ProtocolDistrictRow[];
  blocked_by_reason: ProtocolBlockedReasonRow[];
}

export interface AnalyticsDistrictRow {
  district_id: number;
  label: string;
  label_sah: string;
  ideas_count: number;
  votes_count: number;
}

export interface AnalyticsCategoryRow {
  code: string;
  label_ru: string;
  label_sah: string;
  ideas_count: number;
}

export interface ModerationFunnelOut {
  clean_approved: number;
  flagged_by_local_ai: number;
  flagged_toxicity: number;
  flagged_nsfw: number;
  flagged_duplicates: number;
  flagged_rules: number;
  rejected_by_moderator: number;
  merged_by_moderator: number;
  pending_moderation: number;
}

export interface ModeratorAnalyticsOut {
  total_ideas: number;
  total_votes: number;
  total_surveys: number;
  total_blocked_attempts: number;
  unspecified_district_votes: number;
  by_district: AnalyticsDistrictRow[];
  by_category: AnalyticsCategoryRow[];
  moderation_funnel: ModerationFunnelOut;
}

export interface AiSettingsOut {
  local_only: boolean;
  external_configured: boolean;
  effective_layer3_mode: "local_only" | "external_cloud" | string;
  updated_at: string;
}

export interface ModeratorUserOut {
  id: number;
  full_name: string;
  masked_phone: string;
  masked_esia_oid: string | null;
  is_esia_verified: boolean;
  auth_method: string;
  points: number;
  is_moderator: boolean;
  is_blocked: boolean;
  blocked_reason: string | null;
  blocked_at: string | null;
  created_at: string;
  ideas_count: number;
  votes_count: number;
}

export interface MarkDecisionsSeenOut {
  marked_count: number;
  unread_decisions_count: number;
}

export const DISTRICT_COORDS: Record<number, { lat: number; lon: number }> = {
  1: { lat: 62.0118, lon: 129.7082 },
  2: { lat: 62.0835, lon: 129.7568 },
  3: { lat: 62.0442, lon: 129.7441 },
  4: { lat: 62.0229, lon: 129.7145 },
  5: { lat: 62.0619, lon: 129.7495 },
  6: { lat: 62.0124, lon: 129.6915 },
  7: { lat: 62.0498, lon: 129.7136 },
  8: { lat: 62.0339, lon: 129.7331 },
  9: { lat: 62.3532, lon: 129.9614 },
  10: { lat: 62.1045, lon: 129.7402 },
  11: { lat: 62.1062, lon: 129.5469 },
  12: { lat: 61.9648, lon: 129.6964 },
  13: { lat: 61.8256, lon: 129.5992 },
  14: { lat: 62.2121, lon: 129.8304 },
  15: { lat: 61.9082, lon: 129.6231 },
};

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function mediaUrl(url?: string | null): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("/images/")) {
    return url;
  }
  return API_BASE ? `${API_BASE}${url}` : url;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {}
): Promise<T> {
  const { token, headers: customHeaders, body, ...rest } = options;
  const authToken = token !== undefined ? token : getStoredToken();
  const headers = new Headers(customHeaders);

  if (authToken) {
    headers.set("Authorization", `Bearer ${authToken}`);
  }
  if (body && !(body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers,
    body,
    cache: "no-store",
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const contentType = res.headers.get("content-type") || "";
  let parsed: unknown = null;
  if (contentType.includes("application/json")) {
    parsed = await res.json().catch(() => null);
  } else {
    parsed = await res.text().catch(() => "");
  }

  if (!res.ok) {
    let detail = "Ошибка сервера";
    if (parsed && typeof parsed === "object" && "detail" in parsed) {
      const rawDetail = (parsed as { detail: unknown }).detail;
      if (typeof rawDetail === "string") {
        detail = rawDetail;
      } else if (Array.isArray(rawDetail) && rawDetail.length > 0) {
        detail = rawDetail
          .map((item) =>
            typeof item === "object" && item && "msg" in item
              ? String((item as { msg: unknown }).msg)
              : String(item)
          )
          .join("; ");
      }
    } else if (typeof parsed === "string" && parsed.trim()) {
      detail = parsed.trim();
    }
    throw new ApiError(res.status, detail);
  }

  return parsed as T;
}

// --- Auth ---
export function smsRequest(phone: string) {
  return apiFetch<SmsRequestOut>("/api/auth/sms/request", {
    method: "POST",
    body: JSON.stringify({ phone }),
  });
}

export function smsVerify(phone: string, code: string, fullName?: string) {
  return apiFetch<AuthTokenOut>("/api/auth/sms/verify", {
    method: "POST",
    body: JSON.stringify({
      phone,
      code,
      full_name: fullName?.trim() || undefined,
    }),
  });
}

export function esiaAuthorize() {
  return apiFetch<EsiaAuthorizeOut>("/api/auth/esia/authorize");
}

export function esiaCallback(payload: {
  code?: string;
  state?: string;
  esia_oid?: string;
  phone?: string;
  full_name?: string;
}) {
  return apiFetch<AuthTokenOut>("/api/auth/esia/callback", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function moderatorLogin(username: string, password: string) {
  return apiFetch<AuthTokenOut>("/api/auth/moderator/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export function fetchMe(token?: string | null) {
  return apiFetch<UserOut>("/api/auth/me", { token });
}

export function updateMyDistrict(districtId: number | null) {
  return apiFetch<UserOut>("/api/auth/me/district", {
    method: "PATCH",
    body: JSON.stringify({ district_id: districtId }),
  });
}

// --- Public / Citizen ---
export function fetchDistricts() {
  return apiFetch<DistrictOut[]>("/api/districts");
}

export function fetchIdeas(params?: {
  district_id?: number;
  category?: string;
  status?: string;
  q?: string;
  mine?: boolean;
}) {
  const qs = new URLSearchParams();
  if (params?.district_id) qs.set("district_id", String(params.district_id));
  if (params?.category) qs.set("category", params.category);
  if (params?.status) qs.set("status", params.status);
  if (params?.q && params.q.trim()) qs.set("q", params.q.trim());
  if (params?.mine) qs.set("mine", "true");
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiFetch<IdeaOut[]>(`/api/ideas${suffix}`);
}

export function fetchIdeasMap(params?: {
  district_id?: number;
  category?: string;
  status?: string;
}) {
  const qs = new URLSearchParams();
  if (params?.district_id) qs.set("district_id", String(params.district_id));
  if (params?.category) qs.set("category", params.category);
  if (params?.status) qs.set("status", params.status);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiFetch<IdeaMapPinOut[]>(`/api/ideas/map${suffix}`);
}

export function createIdea(formData: FormData) {
  return apiFetch<IdeaOut>("/api/ideas", {
    method: "POST",
    body: formData,
  });
}

export function fetchIdeaDetail(ideaId: number) {
  return apiFetch<IdeaDetailOut>(`/api/ideas/${ideaId}`);
}

export function supportIdea(ideaId: number, voteType: IdeaVoteType = "for") {
  return apiFetch<{
    idea_id: number;
    support_count: number;
    against_count: number;
    supported_by_me: boolean;
    my_vote: IdeaVoteType;
  }>(`/api/ideas/${ideaId}/support`, {
    method: "POST",
    body: JSON.stringify({ vote_type: voteType }),
  });
}

export function createComment(ideaId: number, body: string) {
  return apiFetch<CommentOut>(`/api/ideas/${ideaId}/comments`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
}

export function fetchSurveys(params?: {
  district_id?: number;
  category?: string;
  status?: string;
}) {
  const qs = new URLSearchParams();
  if (params?.district_id) qs.set("district_id", String(params.district_id));
  if (params?.category) qs.set("category", params.category);
  if (params?.status) qs.set("status", params.status);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiFetch<SurveyOut[]>(`/api/surveys${suffix}`);
}

export function fetchSurvey(surveyId: number) {
  return apiFetch<SurveyOut>(`/api/surveys/${surveyId}`);
}

export function castVote(surveyId: number, optionId: number) {
  return apiFetch<VoteOut>(`/api/surveys/${surveyId}/vote`, {
    method: "POST",
    body: JSON.stringify({ option_id: optionId }),
  });
}

export function fetchResults(districtId?: number) {
  const suffix = districtId ? `?district_id=${districtId}` : "";
  return apiFetch<SurveyOut[]>(`/api/results${suffix}`);
}

export function fetchLeaderboard(districtId?: number, limit = 50) {
  const qs = new URLSearchParams({ limit: String(limit) });
  if (districtId) qs.set("district_id", String(districtId));
  return apiFetch<LeaderboardRowOut[]>(`/api/leaderboard?${qs.toString()}`);
}

export function fetchCabinet() {
  return apiFetch<CabinetOut>("/api/cabinet");
}

export function markDecisionsSeen(ideaIds?: number[]) {
  return apiFetch<MarkDecisionsSeenOut>("/api/ideas/decisions/mark-seen", {
    method: "POST",
    body: JSON.stringify(ideaIds && ideaIds.length > 0 ? { idea_ids: ideaIds } : {}),
  });
}

// --- Moderator ---
export function fetchPendingIdeas() {
  return apiFetch<IdeaOut[]>("/api/moderator/ideas/pending");
}

export function publishIdea(
  ideaId: number,
  payload: {
    category?: string;
    title?: string;
    title_sah?: string;
    description?: string;
    description_sah?: string;
    confirm_nsfw_override?: boolean;
    create_survey?: boolean;
    survey_question?: string;
    survey_question_sah?: string;
    survey_description?: string;
    survey_options?: string[];
    survey_options_sah?: string[];
  }
) {
  return apiFetch<IdeaOut>(`/api/moderator/ideas/${ideaId}/publish`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function recheckIdea(ideaId: number): Promise<IdeaOut> {
  return apiFetch<IdeaOut>(`/api/moderator/ideas/${ideaId}/recheck`, {
    method: "POST",
  });
}

export function deleteIdeaPhoto(ideaId: number, photoId: number): Promise<IdeaOut> {
  return apiFetch<IdeaOut>(`/api/moderator/ideas/${ideaId}/photos/${photoId}`, {
    method: "DELETE",
  });
}

export function mergeIdea(ideaId: number, targetIdeaId: number) {
  return apiFetch<ModeratorMergeOut>(`/api/moderator/ideas/${ideaId}/merge`, {
    method: "POST",
    body: JSON.stringify({ duplicate_of_id: targetIdeaId }),
  });
}

export function rejectIdea(ideaId: number, reason: string) {
  return apiFetch<IdeaOut>(`/api/moderator/ideas/${ideaId}/reject`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export function restoreIdeaToQueue(ideaId: number): Promise<IdeaOut> {
  return apiFetch<IdeaOut>(`/api/moderator/ideas/${ideaId}/restore-queue`, {
    method: "POST",
  });
}

export function deleteModeratorIdea(ideaId: number): Promise<void> {
  return apiFetch<void>(`/api/moderator/ideas/${ideaId}`, {
    method: "DELETE",
  });
}

export function purgeQuarantineIdeas(): Promise<{ deleted_count: number }> {
  return apiFetch<{ deleted_count: number }>("/api/moderator/ideas/quarantine/purge", {
    method: "POST",
  });
}

export function postOfficialReply(ideaId: number, reply: string, replySah?: string) {
  return apiFetch<IdeaOut>(`/api/moderator/ideas/${ideaId}/official-reply`, {
    method: "POST",
    body: JSON.stringify({
      reply,
      reply_sah: replySah?.trim() || undefined,
    }),
  });
}

export function fetchPendingComments() {
  return apiFetch<CommentOut[]>("/api/moderator/comments/pending");
}

export function moderateComment(commentId: number, action: "publish" | "hide") {
  return apiFetch<CommentOut>(`/api/moderator/comments/${commentId}/action`, {
    method: "POST",
    body: JSON.stringify({ action }),
  });
}

export function createSurvey(payload: {
  idea_id?: number;
  district_id?: number;
  category: string;
  question: string;
  question_sah?: string;
  description?: string;
  description_sah?: string;
  options: string[];
  options_sah?: string[];
  days_open?: number;
}) {
  return apiFetch<SurveyOut>("/api/moderator/surveys", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateSurvey(
  surveyId: number,
  payload: {
    status?: "active" | "closed";
    implementation_status?: "planned" | "in_progress" | "completed";
    decision_text?: string;
    decision_text_sah?: string;
    before_photo_url?: string;
    after_photo_url?: string;
  }
) {
  return apiFetch<SurveyOut>(`/api/moderator/surveys/${surveyId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteSurvey(surveyId: number) {
  return apiFetch<void>(`/api/moderator/surveys/${surveyId}`, {
    method: "DELETE",
  });
}

export function fetchSurveyAudit(surveyId: number, q?: string) {
  const qs = new URLSearchParams();
  if (q && q.trim()) qs.set("q", q.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiFetch<SurveyAuditOut>(`/api/moderator/audit/${surveyId}${suffix}`);
}

export function fetchReceiptTrace(receiptCode: string) {
  const normalized = receiptCode.trim().toUpperCase();
  return apiFetch<ReceiptTraceOut>(`/api/moderator/audit/receipt/${encodeURIComponent(normalized)}`);
}

export function fetchSurveyProtocol(surveyId: number) {
  return apiFetch<SurveyProtocolOut>(`/api/moderator/surveys/${surveyId}/protocol`);
}

export async function downloadSurveyProtocolXlsx(surveyId: number): Promise<void> {
  const authToken = getStoredToken();
  const headers = new Headers();
  if (authToken) {
    headers.set("Authorization", `Bearer ${authToken}`);
  }
  const res = await fetch(`${API_BASE}/api/moderator/surveys/${surveyId}/protocol.xlsx`, {
    method: "GET",
    headers,
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "Ошибка загрузки протокола");
    throw new ApiError(res.status, text || "Ошибка загрузки протокола");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `protocol_survey_${surveyId}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function fetchModeratorAnalytics() {
  return apiFetch<ModeratorAnalyticsOut>("/api/moderator/analytics");
}

export function fetchModeratorAiSettings() {
  return apiFetch<AiSettingsOut>("/api/moderator/ai-settings");
}

export function updateModeratorAiSettings(localOnly: boolean) {
  return apiFetch<AiSettingsOut>("/api/moderator/ai-settings", {
    method: "PUT",
    body: JSON.stringify({ local_only: localOnly }),
  });
}

export function fetchModeratorUsers(params?: {
  q?: string;
  status?: "all" | "active" | "blocked";
  role?: "all" | "resident" | "moderator";
}) {
  const qs = new URLSearchParams();
  if (params?.q && params.q.trim()) qs.set("q", params.q.trim());
  if (params?.status && params.status !== "all") qs.set("status", params.status);
  if (params?.role && params.role !== "all") qs.set("role", params.role);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiFetch<ModeratorUserOut[]>(`/api/moderator/users${suffix}`);
}

export function setModeratorUserBlocked(userId: number, isBlocked: boolean, reason?: string) {
  return apiFetch<ModeratorUserOut>(`/api/moderator/users/${userId}`, {
    method: "PATCH",
    body: JSON.stringify({
      is_blocked: isBlocked,
      reason: isBlocked ? reason?.trim() || undefined : undefined,
    }),
  });
}
