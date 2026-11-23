"""Standalone SQLAlchemy models for the weekly task digest service.

Kept inside ``services/weekly_digest`` rather than ``lee_shared/models.py`` so
the feature stays decoupled from existing domain models while sharing the same
SQLAlchemy ``Base`` metadata for foreign-key resolution to ``users.id``.
"""

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, Integer, String, Text, func, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from lee_shared.models import Base


class WeeklyDigestPreference(Base):
    """Per-user opt-in/opt-out setting for weekly task summary emails."""

    __tablename__ = "weekly_digest_preferences"

    user_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    enabled: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default=text("true"),
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class WeeklyDigestLog(Base):
    """Delivery audit & deduplication log keyed by (user_id, week_key)."""

    __tablename__ = "weekly_digest_logs"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=False),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )
    user_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    # ISO week key e.g. "2026-W47" (or "manual-<ts>" for on-demand sends)
    week_key: Mapped[str] = mapped_column(String(32), nullable=False)
    # "sent" | "skipped_empty" | "failed"
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    completed_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    upcoming_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    overdue_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    sent_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (
        Index("uq_weekly_digest_logs_user_week", "user_id", "week_key", unique=True),
        Index("idx_weekly_digest_logs_user_sent_at", "user_id", "sent_at"),
    )
