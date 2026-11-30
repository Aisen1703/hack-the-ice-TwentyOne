"""Initial canonical v3 schema (11 tables, esia_oid, Haversine geo, NSFW, points)

Revision ID: 0001_initial
Revises:
Create Date: 2026-11-30 00:00:00
"""

from alembic import op
import sqlalchemy as sa

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    is_pg = bind.dialect.name == "postgresql"
    if is_pg:
        op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")

    op.create_table(
        "districts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("slug", sa.String(64), nullable=False, unique=True),
        sa.Column("label", sa.String(128), nullable=False),
        sa.Column("label_sah", sa.String(128), nullable=False, server_default=""),
    )
    op.create_index("ix_districts_slug", "districts", ["slug"], unique=True)

    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("full_name", sa.String(128), nullable=False, server_default="Житель Якутска"),
        sa.Column("phone_normalized", sa.String(16), nullable=False, unique=True),
        sa.Column("masked_phone", sa.String(32), nullable=False),
        sa.Column("esia_oid", sa.String(128), nullable=True),
        sa.Column("masked_esia_oid", sa.String(64), nullable=True),
        sa.Column("is_esia_verified", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("auth_method", sa.String(16), nullable=False, server_default="sms"),
        sa.Column("points", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("is_moderator", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_users_phone_normalized", "users", ["phone_normalized"], unique=True)
    op.create_index(
        "uq_users_esia_oid",
        "users",
        ["esia_oid"],
        unique=True,
        sqlite_where=sa.text("esia_oid IS NOT NULL"),
        postgresql_where=sa.text("esia_oid IS NOT NULL"),
    )

    op.create_table(
        "ideas",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("author_user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("author_phone", sa.String(32), nullable=False),
        sa.Column("district_id", sa.Integer(), sa.ForeignKey("districts.id"), nullable=False),
        sa.Column("category", sa.String(32), nullable=False, server_default="improvement"),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("title_sah", sa.String(200), nullable=False, server_default=""),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("description_sah", sa.Text(), nullable=False, server_default=""),
        sa.Column("latitude", sa.Numeric(9, 6), nullable=True),
        sa.Column("longitude", sa.Numeric(9, 6), nullable=True),
        sa.Column("status", sa.String(32), nullable=False, server_default="pending_moderation"),
        sa.Column("duplicate_of_id", sa.Integer(), sa.ForeignKey("ideas.id", ondelete="SET NULL"), nullable=True),
        sa.Column("rejection_reason", sa.Text(), nullable=True),
        sa.Column("official_reply", sa.Text(), nullable=True),
        sa.Column("official_reply_sah", sa.Text(), nullable=True),
        sa.Column("official_reply_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("before_photo_url", sa.String(512), nullable=True),
        sa.Column("after_photo_url", sa.String(512), nullable=True),
        sa.Column("moderation_report", sa.JSON(), nullable=True),
        sa.Column("support_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_ideas_district_id", "ideas", ["district_id"])
    op.create_index("ix_ideas_category", "ideas", ["category"])
    op.create_index("ix_ideas_status", "ideas", ["status"])
    op.create_index("ix_ideas_district_geo", "ideas", ["district_id", "latitude", "longitude"])
    if is_pg:
        op.execute(
            "CREATE INDEX IF NOT EXISTS ix_ideas_text_trgm "
            "ON ideas USING gin ((title || ' ' || description) gin_trgm_ops)"
        )

    op.create_table(
        "idea_photos",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("idea_id", sa.Integer(), sa.ForeignKey("ideas.id", ondelete="CASCADE"), nullable=False),
        sa.Column("filename", sa.String(255), nullable=False),
        sa.Column("url", sa.String(512), nullable=False),
        sa.Column("content_type", sa.String(64), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("nsfw_score", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("nsfw_flagged", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_idea_photos_idea_id", "idea_photos", ["idea_id"])

    op.create_table(
        "idea_supports",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("idea_id", sa.Integer(), sa.ForeignKey("ideas.id", ondelete="CASCADE"), nullable=False),
        sa.Column("phone_normalized", sa.String(16), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("idea_id", "phone_normalized", name="uq_idea_supports_idea_phone"),
    )
    op.create_index("ix_idea_supports_idea_id", "idea_supports", ["idea_id"])

    op.create_table(
        "comments",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("idea_id", sa.Integer(), sa.ForeignKey("ideas.id", ondelete="CASCADE"), nullable=False),
        sa.Column("author_user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("author_name", sa.String(128), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("body_sah", sa.Text(), nullable=False, server_default=""),
        sa.Column("status", sa.String(32), nullable=False, server_default="published"),
        sa.Column("toxicity_score", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("moderation_reason", sa.String(255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_comments_idea_id", "comments", ["idea_id"])
    op.create_index("ix_comments_status", "comments", ["status"])

    op.create_table(
        "surveys",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("idea_id", sa.Integer(), sa.ForeignKey("ideas.id", ondelete="SET NULL"), nullable=True),
        sa.Column("district_id", sa.Integer(), sa.ForeignKey("districts.id"), nullable=True),
        sa.Column("category", sa.String(32), nullable=False, server_default="improvement"),
        sa.Column("question", sa.String(300), nullable=False),
        sa.Column("question_sah", sa.String(300), nullable=False, server_default=""),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("description_sah", sa.Text(), nullable=False, server_default=""),
        sa.Column("is_protected", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("status", sa.String(32), nullable=False, server_default="active"),
        sa.Column("implementation_status", sa.String(32), nullable=True),
        sa.Column("decision_text", sa.Text(), nullable=True),
        sa.Column("decision_text_sah", sa.Text(), nullable=True),
        sa.Column("before_photo_url", sa.String(512), nullable=True),
        sa.Column("after_photo_url", sa.String(512), nullable=True),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_surveys_idea_id", "surveys", ["idea_id"])
    op.create_index("ix_surveys_district_id", "surveys", ["district_id"])
    op.create_index("ix_surveys_status", "surveys", ["status"])

    op.create_table(
        "survey_options",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("survey_id", sa.Integer(), sa.ForeignKey("surveys.id", ondelete="CASCADE"), nullable=False),
        sa.Column("text", sa.String(200), nullable=False),
        sa.Column("text_sah", sa.String(200), nullable=False, server_default=""),
    )
    op.create_index("ix_survey_options_survey_id", "survey_options", ["survey_id"])

    op.create_table(
        "votes",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("survey_id", sa.Integer(), sa.ForeignKey("surveys.id", ondelete="CASCADE"), nullable=False),
        sa.Column("option_id", sa.Integer(), sa.ForeignKey("survey_options.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("phone_normalized", sa.String(16), nullable=False),
        sa.Column("masked_phone", sa.String(32), nullable=False),
        sa.Column("esia_oid", sa.String(128), nullable=True),
        sa.Column("masked_esia_oid", sa.String(64), nullable=True),
        sa.Column("ip_hash", sa.String(64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("survey_id", "phone_normalized", name="uq_votes_survey_phone"),
    )
    op.create_index("ix_votes_survey_id", "votes", ["survey_id"])
    op.create_index(
        "uq_votes_survey_esia_oid",
        "votes",
        ["survey_id", "esia_oid"],
        unique=True,
        sqlite_where=sa.text("esia_oid IS NOT NULL"),
        postgresql_where=sa.text("esia_oid IS NOT NULL"),
    )

    op.create_table(
        "vote_audit_attempts",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("survey_id", sa.Integer(), sa.ForeignKey("surveys.id", ondelete="CASCADE"), nullable=False),
        sa.Column("masked_phone", sa.String(32), nullable=False),
        sa.Column("masked_esia_oid", sa.String(64), nullable=True),
        sa.Column("reason", sa.String(32), nullable=False),
        sa.Column("ip_hash", sa.String(64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_vote_audit_attempts_survey_id", "vote_audit_attempts", ["survey_id"])

    op.create_table(
        "point_events",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("event_type", sa.String(32), nullable=False),
        sa.Column("points", sa.Integer(), nullable=False),
        sa.Column("entity_id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "event_type", "entity_id", name="uq_point_events_user_type_entity"),
    )
    op.create_index("ix_point_events_user_id", "point_events", ["user_id"])
    op.create_index("ix_point_events_event_type", "point_events", ["event_type"])


def downgrade() -> None:
    op.drop_table("point_events")
    op.drop_table("vote_audit_attempts")
    op.drop_table("votes")
    op.drop_table("survey_options")
    op.drop_table("surveys")
    op.drop_table("comments")
    op.drop_table("idea_supports")
    op.drop_table("idea_photos")
    op.drop_table("ideas")
    op.drop_table("users")
    op.drop_table("districts")
