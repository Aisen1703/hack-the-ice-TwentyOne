"""Add vote receipt_code, user/vote district_id, and system_settings for local AI mode

Revision ID: 0003_receipts_district_and_ai_settings
Revises: 0002_user_blocking_and_idea_decisions
Create Date: 2026-12-02 00:00:00
"""

from datetime import datetime, timezone
import secrets

from alembic import op
import sqlalchemy as sa

revision = "0003_receipts_district_and_ai_settings"
down_revision = "0002_user_blocking_and_idea_decisions"
branch_labels = None
depends_on = None

RECEIPT_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"


def _gen_code(survey_id: int) -> str:
    return f"YKT-{survey_id:02d}-{''.join(secrets.choice(RECEIPT_ALPHABET) for _ in range(6))}"


def upgrade() -> None:
    bind = op.get_bind()
    is_pg = bind.dialect.name == "postgresql"

    settings_table = op.create_table(
        "system_settings",
        sa.Column("key", sa.String(length=64), primary_key=True),
        sa.Column("value", sa.String(length=255), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.bulk_insert(
        settings_table,
        [
            {
                "key": "ai_local_only",
                "value": "true",
                "updated_at": datetime.now(timezone.utc),
            }
        ],
    )

    if is_pg:
        op.add_column(
            "users",
            sa.Column(
                "district_id",
                sa.Integer(),
                sa.ForeignKey("districts.id", ondelete="SET NULL", name="fk_users_district_id"),
                nullable=True,
            ),
        )
        op.add_column(
            "votes",
            sa.Column(
                "district_id",
                sa.Integer(),
                sa.ForeignKey("districts.id", ondelete="SET NULL", name="fk_votes_district_id"),
                nullable=True,
            ),
        )
    else:
        op.add_column("users", sa.Column("district_id", sa.Integer(), nullable=True))
        op.add_column("votes", sa.Column("district_id", sa.Integer(), nullable=True))

    op.add_column("votes", sa.Column("receipt_code", sa.String(length=24), nullable=True))

    rows = bind.execute(sa.text("SELECT id, survey_id, receipt_code FROM votes")).fetchall()
    used_codes = {r.receipt_code for r in rows if r.receipt_code}
    for row in rows:
        if row.receipt_code:
            continue
        code = _gen_code(int(row.survey_id))
        while code in used_codes:
            code = _gen_code(int(row.survey_id))
        used_codes.add(code)
        bind.execute(
            sa.text("UPDATE votes SET receipt_code = :code WHERE id = :id"),
            {"code": code, "id": row.id},
        )

    with op.batch_alter_table("votes") as batch_op:
        batch_op.alter_column("receipt_code", existing_type=sa.String(length=24), nullable=False)

    op.create_index("uq_votes_receipt_code", "votes", ["receipt_code"], unique=True)
    op.create_index("ix_votes_district_id", "votes", ["district_id"])


def downgrade() -> None:
    bind = op.get_bind()
    is_pg = bind.dialect.name == "postgresql"

    op.drop_index("ix_votes_district_id", table_name="votes")
    op.drop_index("uq_votes_receipt_code", table_name="votes")

    if is_pg:
        op.drop_constraint("fk_votes_district_id", "votes", type_="foreignkey")
        op.drop_column("votes", "receipt_code")
        op.drop_column("votes", "district_id")
        op.drop_constraint("fk_users_district_id", "users", type_="foreignkey")
        op.drop_column("users", "district_id")
    else:
        with op.batch_alter_table("votes") as batch_op:
            batch_op.drop_column("receipt_code")
            batch_op.drop_column("district_id")
        op.drop_column("users", "district_id")

    op.drop_table("system_settings")
