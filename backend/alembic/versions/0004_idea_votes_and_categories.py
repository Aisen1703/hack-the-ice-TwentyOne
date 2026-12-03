"""Add ideas.against_count and idea_supports.vote_type for For/Against voting

Revision ID: 0004_idea_votes_and_categories
Revises: 0003_receipts_district_and_ai_settings
Create Date: 2026-12-03 00:00:00
"""

from alembic import op
import sqlalchemy as sa

revision = "0004_idea_votes_and_categories"
down_revision = "0003_receipts_district_and_ai_settings"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    is_pg = bind.dialect.name == "postgresql"

    op.add_column(
        "ideas",
        sa.Column("against_count", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "idea_supports",
        sa.Column("vote_type", sa.String(length=8), nullable=False, server_default="for"),
    )
    if is_pg:
        op.create_check_constraint(
            "ck_idea_supports_vote_type",
            "idea_supports",
            "vote_type IN ('for', 'against')",
        )


def downgrade() -> None:
    bind = op.get_bind()
    is_pg = bind.dialect.name == "postgresql"

    if is_pg:
        op.drop_constraint("ck_idea_supports_vote_type", "idea_supports", type_="check")
    op.drop_column("idea_supports", "vote_type")
    op.drop_column("ideas", "against_count")
