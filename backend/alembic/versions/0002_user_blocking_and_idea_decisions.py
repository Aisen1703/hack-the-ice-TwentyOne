"""Add user blocking columns and idea decision notification timestamps

Revision ID: 0002_user_blocking_and_idea_decisions
Revises: 0001_initial
Create Date: 2026-12-02 00:00:00
"""

from alembic import op
import sqlalchemy as sa

revision = "0002_user_blocking_and_idea_decisions"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Alembic defaults alembic_version.version_num to VARCHAR(32) on PostgreSQL;
    # widen before this 36-char revision ID is written at step completion.
    if op.get_bind().dialect.name == "postgresql":
        op.execute("ALTER TABLE alembic_version ALTER COLUMN version_num TYPE VARCHAR(64)")

    op.add_column(
        "users",
        sa.Column("is_blocked", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column("users", sa.Column("blocked_reason", sa.Text(), nullable=True))
    op.add_column("users", sa.Column("blocked_at", sa.DateTime(timezone=True), nullable=True))

    op.add_column("ideas", sa.Column("decision_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("ideas", sa.Column("author_seen_at", sa.DateTime(timezone=True), nullable=True))
    op.create_index("ix_ideas_author_decision", "ideas", ["author_user_id", "decision_at"])


def downgrade() -> None:
    op.drop_index("ix_ideas_author_decision", table_name="ideas")
    op.drop_column("ideas", "author_seen_at")
    op.drop_column("ideas", "decision_at")
    op.drop_column("users", "blocked_at")
    op.drop_column("users", "blocked_reason")
    op.drop_column("users", "is_blocked")
