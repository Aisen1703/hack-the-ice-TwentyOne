from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field

CategoryCode = Literal[
    "roads",
    "transport",
    "housing",
    "improvement",
    "ecology",
    "accessibility",
    "education",
    "social",
    "culture",
    "sport",
    "business",
    "safety",
]
IdeaVoteType = Literal["for", "against"]
ImplementationStatus = Literal["planned", "in_progress", "completed"]


class DistrictOut(BaseModel):
    id: int
    slug: str
    label: str
    label_sah: str


class UserOut(BaseModel):
    id: int
    full_name: str
    masked_phone: str
    masked_esia_oid: str | None = None
    is_esia_verified: bool = False
    auth_method: str
    points: int = 0
    is_moderator: bool = False
    is_blocked: bool = False
    unread_decisions_count: int = 0
    district_id: int | None = None
    district_label: str | None = None
    district_label_sah: str | None = None


class UserDistrictIn(BaseModel):
    district_id: int | None = None


class SmsRequestIn(BaseModel):
    phone: str = Field(..., min_length=10, max_length=32)


class SmsRequestOut(BaseModel):
    masked_phone: str
    demo_code: str
    expires_in_seconds: int = 300


class SmsVerifyIn(BaseModel):
    phone: str = Field(..., min_length=10, max_length=32)
    code: str = Field(..., min_length=4, max_length=6)
    full_name: str | None = None


class EsiaDemoProfileOut(BaseModel):
    esia_oid: str
    masked_esia_oid: str | None = None
    full_name: str
    phone: str
    masked_phone: str
    description: str
    code: str
    state: str
    callback_url: str


class EsiaAuthorizeOut(BaseModel):
    provider: str
    state: str
    redirect_uri: str
    expires_in_seconds: int
    profiles: list[EsiaDemoProfileOut]


class EsiaCallbackIn(BaseModel):
    code: str | None = None
    state: str | None = None
    esia_oid: str | None = None
    phone: str | None = None
    full_name: str | None = None


class EsiaLoginIn(BaseModel):
    phone: str = Field(..., min_length=10, max_length=32)
    esia_oid: str = Field(..., min_length=4, max_length=128)
    full_name: str = Field(default="Айтал Иванов", min_length=2, max_length=128)


class ModeratorLoginIn(BaseModel):
    username: str
    password: str


class AuthTokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class IdeaPhotoOut(BaseModel):
    id: int
    url: str
    content_type: str
    size_bytes: int
    nsfw_score: float = 0.0
    nsfw_flagged: bool = False


class CommentOut(BaseModel):
    id: int
    idea_id: int
    author_name: str
    body: str
    body_sah: str = ""
    status: str
    toxicity_score: float = 0.0
    moderation_reason: str | None = None
    created_at: datetime


class CommentCreateIn(BaseModel):
    body: str = Field(..., min_length=2, max_length=1500)


class IdeaOut(BaseModel):
    id: int
    district_id: int
    district_label: str
    district_label_sah: str = ""
    category: str
    title: str
    title_sah: str = ""
    description: str
    description_sah: str = ""
    latitude: float | None = None
    longitude: float | None = None
    status: str
    duplicate_of_id: int | None = None
    duplicate_of_title: str | None = None
    duplicate_of_title_sah: str | None = None
    duplicate_of_accessible: bool = False
    rejection_reason: str | None = None
    official_reply: str | None = None
    official_reply_sah: str | None = None
    official_reply_at: datetime | None = None
    decision_at: datetime | None = None
    decision_type: Literal["rejected", "merged", "published", "official_reply"] | None = None
    has_unread_decision: bool = False
    before_photo_url: str | None = None
    after_photo_url: str | None = None
    support_count: int
    against_count: int = 0
    supported_by_me: bool = False
    my_vote: IdeaVoteType | None = None
    linked_survey_id: int | None = None
    photos: list[IdeaPhotoOut] = []
    comments_count: int = 0
    author_user_id: int | None = None
    author_name: str | None = None
    author_masked_phone: str | None = None
    moderation_report: dict[str, Any] | None = None
    is_quarantined: bool = False
    created_at: datetime


class IdeaVoteIn(BaseModel):
    vote_type: IdeaVoteType = "for"


class IdeaVoteOut(BaseModel):
    idea_id: int
    support_count: int
    against_count: int
    supported_by_me: bool
    my_vote: IdeaVoteType


class IdeaDetailOut(IdeaOut):
    comments: list[CommentOut] = []


class IdeaMapPinOut(BaseModel):
    id: int
    district_id: int
    district_label: str
    district_label_sah: str = ""
    category: str
    title: str
    title_sah: str = ""
    status: str
    latitude: float | None = None
    longitude: float | None = None
    support_count: int
    linked_survey_id: int | None = None


class SurveyOptionOut(BaseModel):
    id: int
    text: str
    text_sah: str = ""
    votes_count: int = 0
    percent: float = 0.0


class SurveyOut(BaseModel):
    id: int
    idea_id: int | None = None
    district_id: int | None = None
    district_label: str | None = None
    district_label_sah: str | None = None
    category: str
    question: str
    question_sah: str = ""
    description: str
    description_sah: str = ""
    status: str
    is_protected: bool = False
    implementation_status: str | None = None
    decision_text: str | None = None
    decision_text_sah: str | None = None
    before_photo_url: str | None = None
    after_photo_url: str | None = None
    starts_at: datetime
    ends_at: datetime
    total_votes: int = 0
    already_voted: bool = False
    user_voted_option_id: int | None = None
    options: list[SurveyOptionOut] = []


class VoteIn(BaseModel):
    option_id: int


class VoteOut(BaseModel):
    survey_id: int
    option_id: int
    points_awarded: int = 0
    message: str
    receipt_code: str
    voted_at: datetime
    district_id: int | None = None
    district_label: str | None = None
    district_label_sah: str | None = None
    survey: SurveyOut


class PointEventOut(BaseModel):
    id: int
    event_type: str
    points: int
    entity_id: int
    created_at: datetime


class LeaderboardRowOut(BaseModel):
    rank: int
    user_id: int
    full_name: str
    masked_phone: str
    is_esia_verified: bool
    points: int
    ideas_count: int
    votes_count: int


class CabinetOut(BaseModel):
    user: UserOut
    my_ideas: list[IdeaOut]
    my_votes: list[dict[str, Any]]
    point_events: list[PointEventOut] = []


class ModeratorPublishIn(BaseModel):
    category: str | None = None
    title: str | None = Field(default=None, min_length=5, max_length=200)
    title_sah: str | None = Field(default=None, max_length=200)
    description: str | None = Field(default=None, min_length=10, max_length=3000)
    description_sah: str | None = Field(default=None, max_length=3000)
    confirm_nsfw_override: bool = False
    create_survey: bool = False
    survey_question: str | None = None
    survey_question_sah: str | None = None
    survey_description: str | None = None
    survey_options: list[str] | None = None
    survey_options_sah: list[str] | None = None


class ModeratorMergeIn(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    target_idea_id: int = Field(..., alias="duplicate_of_id")


class ModeratorMergeOut(BaseModel):
    merged_idea_id: int
    target_idea_id: int
    transferred_supports: int
    transferred_against: int = 0
    target_support_count: int
    target_against_count: int = 0
    status: str


class ModeratorRejectIn(BaseModel):
    reason: str = Field(..., min_length=3, max_length=500)


class ModeratorPurgeOut(BaseModel):
    deleted_count: int


class ModeratorCommentActionIn(BaseModel):
    action: Literal["publish", "hide"]


class OfficialReplyIn(BaseModel):
    reply: str = Field(..., min_length=3, max_length=2000)
    reply_sah: str | None = None


class SurveyCreateIn(BaseModel):
    idea_id: int | None = None
    district_id: int | None = None
    category: str = "improvement"
    question: str = Field(..., min_length=5, max_length=300)
    question_sah: str = Field(default="", max_length=300)
    description: str = Field(default="", max_length=2000)
    description_sah: str = Field(default="", max_length=2000)
    options: list[str] = Field(..., min_length=2, max_length=6)
    options_sah: list[str] | None = None
    days_open: int = Field(default=14, ge=1, le=90)


class SurveyUpdateIn(BaseModel):
    status: Literal["active", "closed"] | None = None
    implementation_status: ImplementationStatus | None = None
    decision_text: str | None = None
    decision_text_sah: str | None = None
    before_photo_url: str | None = None
    after_photo_url: str | None = None


class AuditVoteRow(BaseModel):
    id: int
    receipt_code: str
    auth_method: str
    masked_phone: str
    masked_esia_oid: str | None = None
    option_text: str
    district_label: str | None = None
    district_label_sah: str | None = None
    created_at: datetime


class AuditAttemptRow(BaseModel):
    id: int
    masked_phone: str
    masked_esia_oid: str | None = None
    reason: str
    created_at: datetime


class SurveyAuditOut(BaseModel):
    survey_id: int
    survey_question: str
    total_votes: int
    unique_in_db: int
    blocked_attempts: int
    votes: list[AuditVoteRow]
    attempts: list[AuditAttemptRow]


class ModeratorUserOut(BaseModel):
    id: int
    full_name: str
    masked_phone: str
    masked_esia_oid: str | None = None
    is_esia_verified: bool = False
    auth_method: str
    points: int = 0
    is_moderator: bool = False
    is_blocked: bool = False
    blocked_reason: str | None = None
    blocked_at: datetime | None = None
    created_at: datetime
    ideas_count: int = 0
    votes_count: int = 0


class ModeratorUserBlockIn(BaseModel):
    is_blocked: bool
    reason: str | None = Field(default=None, max_length=300)


class MarkDecisionsSeenIn(BaseModel):
    idea_ids: list[int] | None = None


class MarkDecisionsSeenOut(BaseModel):
    marked_count: int
    unread_decisions_count: int


class ReceiptTraceOut(BaseModel):
    receipt_code: str
    survey_id: int
    survey_question: str
    voted_at: datetime
    auth_method: str
    district_id: int | None = None
    district_label: str | None = None
    district_label_sah: str | None = None
    masked_phone: str
    masked_esia_oid: str | None = None
    related_attempts: list[AuditAttemptRow] = []


class ProtocolDistrictRow(BaseModel):
    district_id: int | None = None
    district_label: str
    district_label_sah: str
    votes_count: int
    percent: float


class ProtocolBlockedReasonRow(BaseModel):
    reason: str
    label_ru: str
    count: int


class SurveyProtocolOut(BaseModel):
    survey_id: int
    question: str
    question_sah: str = ""
    status: str
    is_protected: bool = False
    starts_at: datetime
    ends_at: datetime
    generated_at: datetime
    total_votes: int
    unique_voters: int
    blocked_attempts_total: int
    options: list[SurveyOptionOut]
    district_breakdown: list[ProtocolDistrictRow]
    blocked_by_reason: list[ProtocolBlockedReasonRow]


class AnalyticsDistrictRow(BaseModel):
    district_id: int
    label: str
    label_sah: str
    ideas_count: int
    votes_count: int


class AnalyticsCategoryRow(BaseModel):
    code: str
    label_ru: str
    label_sah: str
    ideas_count: int


class ModerationFunnelOut(BaseModel):
    clean_approved: int
    flagged_by_local_ai: int
    flagged_toxicity: int
    flagged_nsfw: int
    flagged_duplicates: int
    flagged_rules: int
    rejected_by_moderator: int
    merged_by_moderator: int
    pending_moderation: int


class ModeratorAnalyticsOut(BaseModel):
    total_ideas: int
    total_votes: int
    total_surveys: int
    total_blocked_attempts: int
    unspecified_district_votes: int
    by_district: list[AnalyticsDistrictRow]
    by_category: list[AnalyticsCategoryRow]
    moderation_funnel: ModerationFunnelOut


class AiSettingsIn(BaseModel):
    local_only: bool


class AiSettingsOut(BaseModel):
    local_only: bool
    external_configured: bool
    effective_layer3_mode: Literal["local_only", "external_cloud"]
    updated_at: datetime


class BenchCleanupIn(BaseModel):
    survey_ids: list[int] | None = None
    idea_ids: list[int] | None = None
    test_phones: list[str] | None = None


class BenchCleanupOut(BaseModel):
    deleted_surveys: int
    deleted_ideas: int
    deleted_users: int
