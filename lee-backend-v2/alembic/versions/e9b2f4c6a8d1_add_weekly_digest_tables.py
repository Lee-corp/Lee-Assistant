"""add weekly digest preferences and delivery logs tables

Revision ID: e9b2f4c6a8d1
Revises: d5a7c3e9b1f2
Create Date: 2026-11-23 16:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = "e9b2f4c6a8d1"
down_revision: Union[str, Sequence[str], None] = "d5a7c3e9b1f2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    existing_tables = set(inspector.get_table_names())

    if "weekly_digest_preferences" not in existing_tables:
        op.create_table(
            "weekly_digest_preferences",
            sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
            sa.Column(
                "enabled",
                sa.Boolean(),
                nullable=False,
                server_default=sa.text("true"),
            ),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.text("now()"),
                nullable=False,
            ),
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                server_default=sa.text("now()"),
                nullable=False,
            ),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("user_id"),
        )

    if "weekly_digest_logs" not in existing_tables:
        op.create_table(
            "weekly_digest_logs",
            sa.Column(
                "id",
                postgresql.UUID(as_uuid=False),
                server_default=sa.text("gen_random_uuid()"),
                nullable=False,
            ),
            sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
            sa.Column("week_key", sa.String(length=32), nullable=False),
            sa.Column("status", sa.String(length=32), nullable=False),
            sa.Column("completed_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("upcoming_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("overdue_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("error_message", sa.Text(), nullable=True),
            sa.Column(
                "sent_at",
                sa.DateTime(timezone=True),
                server_default=sa.text("now()"),
                nullable=False,
            ),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(
            "uq_weekly_digest_logs_user_week",
            "weekly_digest_logs",
            ["user_id", "week_key"],
            unique=True,
        )
        op.create_index(
            "idx_weekly_digest_logs_user_sent_at",
            "weekly_digest_logs",
            ["user_id", "sent_at"],
            unique=False,
        )


def downgrade() -> None:
    op.drop_index("idx_weekly_digest_logs_user_sent_at", table_name="weekly_digest_logs")
    op.drop_index("uq_weekly_digest_logs_user_week", table_name="weekly_digest_logs")
    op.drop_table("weekly_digest_logs")
    op.drop_table("weekly_digest_preferences")
