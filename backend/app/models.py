from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class District(Base):
    __tablename__ = "districts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    slug: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    label: Mapped[str] = mapped_column(String(128), nullable=False)
    label_sah: Mapped[str] = mapped_column(String(128), nullable=False, default="")


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        Index(
            "uq_users_esia_oid",
            "esia_oid",
            unique=True,
            sqlite_where=text("esia_oid IS NOT NULL"),
            postgresql_where=text("esia_oid IS NOT NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    full_name: Mapped[str] = mapped_column(String(128), nullable=False, default="Житель Якутска")
    phone_normalized: Mapped[str] = mapped_column(String(16), unique=True, nullable=False, index=True)
    masked_phone: Mapped[str] = mapped_column(String(32), nullable=False)
    esia_oid: Mapped[str | None] = mapped_column(String(128), nullable=True)
    masked_esia_oid: Mapped[str | None] = mapped_column(String(64), nullable=True)
    is_esia_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    auth_method: Mapped[str] = mapped_column(String(16), nullable=False, default="sms")  # sms | esia
    points: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_moderator: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_blocked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    blocked_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    blocked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    district_id: Mapped[int | None] = mapped_column(
        ForeignKey("districts.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    district: Mapped[District | None] = relationship("District")


class Idea(Base):
    __tablename__ = "ideas"
    __table_args__ = (
        Index("ix_ideas_district_geo", "district_id", "latitude", "longitude"),
        Index("ix_ideas_author_decision", "author_user_id", "decision_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    author_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    author_phone: Mapped[str] = mapped_column(String(32), nullable=False)
    district_id: Mapped[int] = mapped_column(ForeignKey("districts.id"), nullable=False, index=True)
    # 8 canonical: housing | transport | roads | improvement | social | business | ecology | sport
    category: Mapped[str] = mapped_column(String(32), nullable=False, default="improvement", index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    title_sah: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    description: Mapped[str] = mapped_column(Text, nullable=False)
    description_sah: Mapped[str] = mapped_column(Text, nullable=False, default="")
    latitude: Mapped[float | None] = mapped_column(Numeric(9, 6, asdecimal=False), nullable=True)
    longitude: Mapped[float | None] = mapped_column(Numeric(9, 6, asdecimal=False), nullable=True)
    # pending_moderation | published | voting | planned | in_progress | completed | rejected | merged
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending_moderation", index=True)
    duplicate_of_id: Mapped[int | None] = mapped_column(
        ForeignKey("ideas.id", ondelete="SET NULL"), nullable=True
    )
    rejection_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    official_reply: Mapped[str | None] = mapped_column(Text, nullable=True)
    official_reply_sah: Mapped[str | None] = mapped_column(Text, nullable=True)
    official_reply_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    decision_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    author_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    before_photo_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    after_photo_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    moderation_report: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    support_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    against_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    district: Mapped[District] = relationship("District")
    photos: Mapped[list["IdeaPhoto"]] = relationship(
        "IdeaPhoto", back_populates="idea", cascade="all, delete-orphan"
    )
    comments: Mapped[list["Comment"]] = relationship(
        "Comment", back_populates="idea", cascade="all, delete-orphan"
    )


class IdeaPhoto(Base):
    __tablename__ = "idea_photos"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    idea_id: Mapped[int] = mapped_column(
        ForeignKey("ideas.id", ondelete="CASCADE"), nullable=False, index=True
    )
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    url: Mapped[str] = mapped_column(String(512), nullable=False)
    content_type: Mapped[str] = mapped_column(String(64), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    nsfw_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    nsfw_flagged: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    idea: Mapped[Idea] = relationship("Idea", back_populates="photos")


class IdeaSupport(Base):
    __tablename__ = "idea_supports"
    __table_args__ = (
        UniqueConstraint("idea_id", "phone_normalized", name="uq_idea_supports_idea_phone"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    idea_id: Mapped[int] = mapped_column(
        ForeignKey("ideas.id", ondelete="CASCADE"), nullable=False, index=True
    )
    phone_normalized: Mapped[str] = mapped_column(String(16), nullable=False)
    vote_type: Mapped[str] = mapped_column(String(8), nullable=False, default="for")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class Comment(Base):
    __tablename__ = "comments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    idea_id: Mapped[int] = mapped_column(
        ForeignKey("ideas.id", ondelete="CASCADE"), nullable=False, index=True
    )
    author_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    author_name: Mapped[str] = mapped_column(String(128), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    body_sah: Mapped[str] = mapped_column(Text, nullable=False, default="")
    # published | pending_moderation | hidden
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="published", index=True)
    toxicity_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    moderation_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    idea: Mapped[Idea] = relationship("Idea", back_populates="comments")


class Survey(Base):
    __tablename__ = "surveys"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    idea_id: Mapped[int | None] = mapped_column(
        ForeignKey("ideas.id", ondelete="SET NULL"), nullable=True, index=True
    )
    district_id: Mapped[int | None] = mapped_column(ForeignKey("districts.id"), nullable=True, index=True)
    category: Mapped[str] = mapped_column(String(32), nullable=False, default="improvement")
    question: Mapped[str] = mapped_column(String(300), nullable=False)
    question_sah: Mapped[str] = mapped_column(String(300), nullable=False, default="")
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    description_sah: Mapped[str] = mapped_column(Text, nullable=False, default="")
    is_protected: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="active", index=True)  # active | closed
    # planned | in_progress | completed
    implementation_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    decision_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    decision_text_sah: Mapped[str | None] = mapped_column(Text, nullable=True)
    before_photo_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    after_photo_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    options: Mapped[list["SurveyOption"]] = relationship(
        "SurveyOption", back_populates="survey", cascade="all, delete-orphan", order_by="SurveyOption.id"
    )
    district: Mapped[District | None] = relationship("District")


class SurveyOption(Base):
    __tablename__ = "survey_options"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    survey_id: Mapped[int] = mapped_column(
        ForeignKey("surveys.id", ondelete="CASCADE"), nullable=False, index=True
    )
    text: Mapped[str] = mapped_column(String(200), nullable=False)
    text_sah: Mapped[str] = mapped_column(String(200), nullable=False, default="")

    survey: Mapped[Survey] = relationship("Survey", back_populates="options")


class Vote(Base):
    __tablename__ = "votes"
    __table_args__ = (
        UniqueConstraint("survey_id", "phone_normalized", name="uq_votes_survey_phone"),
        Index(
            "uq_votes_survey_esia_oid",
            "survey_id",
            "esia_oid",
            unique=True,
            sqlite_where=text("esia_oid IS NOT NULL"),
            postgresql_where=text("esia_oid IS NOT NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    survey_id: Mapped[int] = mapped_column(
        ForeignKey("surveys.id", ondelete="CASCADE"), nullable=False, index=True
    )
    option_id: Mapped[int] = mapped_column(
        ForeignKey("survey_options.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    district_id: Mapped[int | None] = mapped_column(
        ForeignKey("districts.id", ondelete="SET NULL"), nullable=True, index=True
    )
    receipt_code: Mapped[str] = mapped_column(String(24), unique=True, nullable=False)
    phone_normalized: Mapped[str] = mapped_column(String(16), nullable=False)
    masked_phone: Mapped[str] = mapped_column(String(32), nullable=False)
    esia_oid: Mapped[str | None] = mapped_column(String(128), nullable=True)
    masked_esia_oid: Mapped[str | None] = mapped_column(String(64), nullable=True)
    ip_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    district: Mapped[District | None] = relationship("District")


class VoteAuditAttempt(Base):
    __tablename__ = "vote_audit_attempts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    survey_id: Mapped[int] = mapped_column(
        ForeignKey("surveys.id", ondelete="CASCADE"), nullable=False, index=True
    )
    masked_phone: Mapped[str] = mapped_column(String(32), nullable=False)
    masked_esia_oid: Mapped[str | None] = mapped_column(String(64), nullable=True)
    reason: Mapped[str] = mapped_column(String(32), nullable=False)  # duplicate_phone | duplicate_esia_oid
    ip_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class PointEvent(Base):
    __tablename__ = "point_events"
    __table_args__ = (
        UniqueConstraint("user_id", "event_type", "entity_id", name="uq_point_events_user_type_entity"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # idea_approved (+10) | vote_cast (+2, cap 50/day) | idea_planned (+25) | idea_completed (+50)
    event_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    points: Mapped[int] = mapped_column(Integer, nullable=False)
    entity_id: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class SystemSetting(Base):
    __tablename__ = "system_settings"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[str] = mapped_column(String(255), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
