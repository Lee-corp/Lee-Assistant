"""Core data-gathering and delivery orchestration for weekly task summary emails.

Reads tasks exclusively through the existing unmodified
``lee_backend_v2.services.reminder.get_reminders_for_user`` service and stores
all weekly-digest state in its own ``weekly_digest_preferences`` and
``weekly_digest_logs`` tables.
"""

import logging
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import and_, desc, func, or_, select, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from lee_backend_v2.services.reminder import get_reminders_for_user
from lee_backend_v2.services.weekly_digest.config import (
    WeeklyDigestConfig,
    load_weekly_digest_config,
)
from lee_backend_v2.services.weekly_digest.mailer import (
    DigestTaskItem,
    WeeklyDigestMailer,
    WeeklyDigestMailerError,
    WeeklyDigestPayload,
    get_weekly_digest_mailer,
)
from lee_backend_v2.services.weekly_digest.models import (
    WeeklyDigestLog,
    WeeklyDigestPreference,
)
from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.models import Account, Reminder, User

logger = logging.getLogger(__name__)

# Stable 32-bit advisory lock ID reserved for the weekly digest batch job.
WEEKLY_DIGEST_ADVISORY_LOCK_KEY = 847_291_042
MAX_DESCRIPTION_CHARS = 240


class WeeklyDigestCooldownError(Exception):
    """Raised when a user triggers a manual digest send during cooldown."""

    def __init__(self, retry_after: int) -> None:
        self.retry_after = retry_after
        super().__init__(
            f"Weekly summary was just sent. Please wait {retry_after}s before sending again."
        )


class WeeklyDigestQuotaExceededError(Exception):
    """Raised when a user has exhausted their weekly manual send quota."""

    def __init__(self, *, limit: int, used: int, retry_after: int) -> None:
        self.limit = limit
        self.used = used
        self.retry_after = retry_after
        super().__init__(
            f"You have reached the limit of {limit} manual weekly summaries for this week."
        )


class WeeklyDigestRecipientError(Exception):
    """Raised when the current user does not have a usable email address."""


@dataclass(frozen=True)
class PartitionedTasks:
    completed_past_week: list[DigestTaskItem]
    upcoming_next_week: list[DigestTaskItem]
    overdue: list[DigestTaskItem]

    @property
    def is_empty(self) -> bool:
        return not (self.completed_past_week or self.upcoming_next_week or self.overdue)


@dataclass(frozen=True)
class UserDigestOutcome:
    user_id: str
    week_key: str
    status: str  # "sent" | "skipped_empty" | "already_processed" | "skipped_no_email" | "failed" | "dry_run"
    completed_count: int = 0
    upcoming_count: int = 0
    overdue_count: int = 0
    error: str | None = None

    def to_dict(self) -> dict:
        return {
            "user_id": self.user_id,
            "week_key": self.week_key,
            "status": self.status,
            "completed_count": self.completed_count,
            "upcoming_count": self.upcoming_count,
            "overdue_count": self.overdue_count,
            "error": self.error,
        }


def _to_naive_utc(dt: datetime) -> datetime:
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _truncate(text_val: str | None, max_chars: int = MAX_DESCRIPTION_CHARS) -> str:
    cleaned = (text_val or "").strip()
    if len(cleaned) <= max_chars:
        return cleaned
    return cleaned[: max_chars - 1].rstrip() + "…"


def _format_date(dt: datetime | None) -> str:
    if dt is None:
        return "—"
    return dt.strftime("%a, %b %d")


def _to_task_item(reminder: Reminder, *, date_value: datetime | None) -> DigestTaskItem:
    opp = getattr(reminder, "opportunity", None)
    return DigestTaskItem(
        id=str(reminder.id),
        title=(reminder.title or "Untitled task").strip(),
        description=_truncate(reminder.description),
        date_label=_format_date(date_value),
        opportunity_name=getattr(opp, "name", None) if opp else None,
        client_name=getattr(opp, "client_name", None) if opp else None,
    )


def iso_week_key(dt: datetime) -> str:
    iso = dt.isocalendar()
    return f"{iso.year}-W{iso.week:02d}"


def _current_week_bounds_utc(
    now_aware: datetime, config: WeeklyDigestConfig
) -> tuple[datetime, datetime]:
    """Return [Monday 00:00, next Monday 00:00) in UTC for the user's schedule timezone."""
    if now_aware.tzinfo is None:
        now_aware = now_aware.replace(tzinfo=timezone.utc)
    local_now = now_aware.astimezone(config.resolve_tz())
    week_start_local = (local_now - timedelta(days=local_now.weekday())).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    next_week_start_local = week_start_local + timedelta(days=7)
    return (
        week_start_local.astimezone(timezone.utc),
        next_week_start_local.astimezone(timezone.utc),
    )


async def count_manual_sends_this_week(
    session: AsyncSession,
    user_id: str,
    now_aware: datetime,
    config: WeeklyDigestConfig,
) -> int:
    """Count successful manual sends already logged in ``weekly_digest_logs`` this week."""
    week_start_utc, next_week_start_utc = _current_week_bounds_utc(now_aware, config)
    count = (
        await session.execute(
            select(func.count(WeeklyDigestLog.id)).where(
                WeeklyDigestLog.user_id == user_id,
                WeeklyDigestLog.week_key.like("manual-%"),
                WeeklyDigestLog.status == "sent",
                WeeklyDigestLog.sent_at >= week_start_utc,
                WeeklyDigestLog.sent_at < next_week_start_utc,
            )
        )
    ).scalar()
    return int(count or 0)


def partition_reminders(
    reminders: list[Reminder], now_utc: datetime
) -> PartitionedTasks:
    """Split a user's reminders into completed (past 7d), upcoming (next 7d), and overdue."""
    now = _to_naive_utc(now_utc)
    past_start = now - timedelta(days=7)
    future_end = now + timedelta(days=7)

    completed_raw: list[tuple[datetime, Reminder]] = []
    upcoming_raw: list[tuple[datetime, Reminder]] = []
    overdue_raw: list[tuple[datetime, Reminder]] = []

    for r in reminders:
        if r.is_dismissed:
            done_at = _to_naive_utc(r.updated_at) if r.updated_at else None
            if done_at is not None and past_start <= done_at <= now:
                completed_raw.append((done_at, r))
        else:
            due_at = _to_naive_utc(r.reminder_date) if r.reminder_date else None
            if due_at is None:
                continue
            if now <= due_at <= future_end:
                upcoming_raw.append((due_at, r))
            elif due_at < now:
                overdue_raw.append((due_at, r))

    completed_raw.sort(key=lambda pair: pair[0], reverse=True)
    upcoming_raw.sort(key=lambda pair: pair[0])
    overdue_raw.sort(key=lambda pair: pair[0])

    return PartitionedTasks(
        completed_past_week=[_to_task_item(r, date_value=dt) for dt, r in completed_raw],
        upcoming_next_week=[_to_task_item(r, date_value=dt) for dt, r in upcoming_raw],
        overdue=[_to_task_item(r, date_value=dt) for dt, r in overdue_raw],
    )


def build_payload(
    *,
    to_email: str,
    first_name: str,
    tasks: PartitionedTasks,
    now_local: datetime,
) -> WeeklyDigestPayload:
    past_label = (now_local - timedelta(days=7)).strftime("%b %d")
    future_label = (now_local + timedelta(days=7)).strftime("%b %d, %Y")
    window_label = f"{past_label} – {future_label}"
    subject = (
        f"Your Lee Weekly Tasks: {len(tasks.completed_past_week)} done, "
        f"{len(tasks.upcoming_next_week)} upcoming"
    )
    return WeeklyDigestPayload(
        to_email=to_email,
        first_name=first_name,
        subject=subject,
        window_label=window_label,
        completed_tasks=tasks.completed_past_week,
        upcoming_tasks=tasks.upcoming_next_week,
        overdue_tasks=tasks.overdue,
    )


async def get_user_settings_view(
    session: AsyncSession,
    user_id: str,
    config: WeeklyDigestConfig | None = None,
) -> dict:
    cfg = config or load_weekly_digest_config()

    account = (
        await session.execute(select(Account).where(Account.user_id == user_id))
    ).scalar_one_or_none()
    pref = (
        await session.execute(
            select(WeeklyDigestPreference).where(WeeklyDigestPreference.user_id == user_id)
        )
    ).scalar_one_or_none()
    last_sent = (
        await session.execute(
            select(WeeklyDigestLog)
            .where(
                WeeklyDigestLog.user_id == user_id,
                WeeklyDigestLog.status == "sent",
            )
            .order_by(desc(WeeklyDigestLog.sent_at))
            .limit(1)
        )
    ).scalar_one_or_none()

    manual_sends_used = await count_manual_sends_this_week(
        session, user_id, datetime.now(timezone.utc), cfg
    )

    enabled = bool(pref.enabled) if pref is not None else cfg.default_enabled
    return {
        "enabled": enabled,
        "recipient_email": account.email if account else None,
        "email_verified": bool(account.email_verified) if account else False,
        "schedule_day": cfg.day_name,
        "schedule_hour": cfg.hour,
        "schedule_timezone": cfg.timezone_name,
        "last_sent_at": last_sent.sent_at if last_sent else None,
        "manual_sends_used": manual_sends_used,
        "manual_sends_limit": cfg.manual_weekly_limit,
    }


async def set_user_enabled(
    session: AsyncSession, user_id: str, enabled: bool
) -> None:
    stmt = (
        pg_insert(WeeklyDigestPreference)
        .values(user_id=user_id, enabled=enabled)
        .on_conflict_do_update(
            index_elements=["user_id"],
            set_={"enabled": enabled, "updated_at": datetime.now(timezone.utc)},
        )
    )
    await session.execute(stmt)


async def _record_log(
    user_id: str,
    week_key: str,
    *,
    status: str,
    tasks: PartitionedTasks,
    error_message: str | None = None,
) -> None:
    now_aware = datetime.now(timezone.utc)
    stmt = (
        pg_insert(WeeklyDigestLog)
        .values(
            user_id=user_id,
            week_key=week_key,
            status=status,
            completed_count=len(tasks.completed_past_week),
            upcoming_count=len(tasks.upcoming_next_week),
            overdue_count=len(tasks.overdue),
            error_message=error_message,
            sent_at=now_aware,
        )
        .on_conflict_do_update(
            index_elements=["user_id", "week_key"],
            set_={
                "status": status,
                "completed_count": len(tasks.completed_past_week),
                "upcoming_count": len(tasks.upcoming_next_week),
                "overdue_count": len(tasks.overdue),
                "error_message": error_message,
                "sent_at": now_aware,
            },
        )
    )
    async with get_db_transaction_session() as session:
        await session.execute(stmt)


async def send_digest_for_user(
    user_id: str,
    *,
    week_key: str | None = None,
    now_utc: datetime | None = None,
    config: WeeklyDigestConfig | None = None,
    mailer: WeeklyDigestMailer | None = None,
    dry_run: bool = False,
    force: bool = False,
    is_manual: bool = False,
) -> UserDigestOutcome:
    """Gather tasks via ``get_reminders_for_user`` and send a digest email for one user."""
    cfg = config or load_weekly_digest_config()
    now_aware = now_utc or datetime.now(timezone.utc)
    if now_aware.tzinfo is None:
        now_aware = now_aware.replace(tzinfo=timezone.utc)
    now_local = now_aware.astimezone(cfg.resolve_tz())

    resolved_week_key = (
        week_key
        if week_key
        else (f"manual-{int(now_aware.timestamp())}" if is_manual else iso_week_key(now_local))
    )

    async with get_db_read_session() as session:
        account = (
            await session.execute(
                select(Account)
                .options(selectinload(Account.user))
                .where(Account.user_id == user_id)
            )
        ).scalar_one_or_none()

        if account is None or not account.email:
            if is_manual:
                raise WeeklyDigestRecipientError("No email address found for your account.")
            return UserDigestOutcome(
                user_id=user_id, week_key=resolved_week_key, status="skipped_no_email"
            )

        if is_manual and not force:
            used_this_week = await count_manual_sends_this_week(
                session, user_id, now_aware, cfg
            )
            if used_this_week >= cfg.manual_weekly_limit:
                _, next_week_start_utc = _current_week_bounds_utc(now_aware, cfg)
                retry_after = max(1, int((next_week_start_utc - now_aware).total_seconds()))
                raise WeeklyDigestQuotaExceededError(
                    limit=cfg.manual_weekly_limit,
                    used=used_this_week,
                    retry_after=retry_after,
                )

        if is_manual and cfg.manual_send_cooldown_seconds > 0 and not force:
            last_manual = (
                await session.execute(
                    select(WeeklyDigestLog)
                    .where(
                        WeeklyDigestLog.user_id == user_id,
                        WeeklyDigestLog.week_key.like("manual-%"),
                        WeeklyDigestLog.status == "sent",
                    )
                    .order_by(desc(WeeklyDigestLog.sent_at))
                    .limit(1)
                )
            ).scalar_one_or_none()
            if last_manual and last_manual.sent_at:
                sent_at = last_manual.sent_at
                if sent_at.tzinfo is None:
                    sent_at = sent_at.replace(tzinfo=timezone.utc)
                elapsed = (now_aware - sent_at).total_seconds()
                if elapsed < cfg.manual_send_cooldown_seconds:
                    raise WeeklyDigestCooldownError(
                        int(cfg.manual_send_cooldown_seconds - elapsed) + 1
                    )

        if not force and not is_manual:
            existing = (
                await session.execute(
                    select(WeeklyDigestLog).where(
                        WeeklyDigestLog.user_id == user_id,
                        WeeklyDigestLog.week_key == resolved_week_key,
                        WeeklyDigestLog.status.in_(("sent", "skipped_empty")),
                    )
                )
            ).scalar_one_or_none()
            if existing is not None:
                return UserDigestOutcome(
                    user_id=user_id,
                    week_key=resolved_week_key,
                    status="already_processed",
                    completed_count=existing.completed_count,
                    upcoming_count=existing.upcoming_count,
                    overdue_count=existing.overdue_count,
                )

        # Gather data using the existing unmodified reminder service
        reminders = await get_reminders_for_user(session, user_id)
        to_email = account.email
        first_name = (account.user.first_name if account.user else None) or ""

    tasks = partition_reminders(reminders, now_aware)

    if tasks.is_empty and cfg.skip_when_empty and not is_manual:
        if not dry_run:
            await _record_log(
                user_id, resolved_week_key, status="skipped_empty", tasks=tasks
            )
        return UserDigestOutcome(
            user_id=user_id,
            week_key=resolved_week_key,
            status="skipped_empty",
            completed_count=0,
            upcoming_count=0,
            overdue_count=0,
        )

    payload = build_payload(
        to_email=to_email,
        first_name=first_name,
        tasks=tasks,
        now_local=now_local,
    )

    if dry_run:
        return UserDigestOutcome(
            user_id=user_id,
            week_key=resolved_week_key,
            status="dry_run",
            completed_count=len(tasks.completed_past_week),
            upcoming_count=len(tasks.upcoming_next_week),
            overdue_count=len(tasks.overdue),
        )

    resolved_mailer = mailer or get_weekly_digest_mailer()
    try:
        await resolved_mailer.send(payload)
    except (WeeklyDigestMailerError, Exception) as exc:
        err_msg = str(exc)
        await _record_log(
            user_id,
            resolved_week_key,
            status="failed",
            tasks=tasks,
            error_message=err_msg,
        )
        if is_manual:
            raise WeeklyDigestMailerError(err_msg) from exc
        return UserDigestOutcome(
            user_id=user_id,
            week_key=resolved_week_key,
            status="failed",
            completed_count=len(tasks.completed_past_week),
            upcoming_count=len(tasks.upcoming_next_week),
            overdue_count=len(tasks.overdue),
            error=err_msg,
        )

    await _record_log(user_id, resolved_week_key, status="sent", tasks=tasks)
    return UserDigestOutcome(
        user_id=user_id,
        week_key=resolved_week_key,
        status="sent",
        completed_count=len(tasks.completed_past_week),
        upcoming_count=len(tasks.upcoming_next_week),
        overdue_count=len(tasks.overdue),
    )


async def get_eligible_user_ids(
    session: AsyncSession, config: WeeklyDigestConfig
) -> list[str]:
    """Return user_ids that have a verified email and have weekly digests enabled."""
    if config.default_enabled:
        pref_cond = or_(
            WeeklyDigestPreference.enabled.is_(True),
            WeeklyDigestPreference.enabled.is_(None),
        )
    else:
        pref_cond = WeeklyDigestPreference.enabled.is_(True)

    stmt = (
        select(Account.user_id)
        .join(User, User.id == Account.user_id)
        .outerjoin(
            WeeklyDigestPreference,
            WeeklyDigestPreference.user_id == Account.user_id,
        )
        .where(
            and_(
                Account.user_id.isnot(None),
                Account.email.isnot(None),
                Account.email_verified.is_(True),
                pref_cond,
            )
        )
    )
    rows = (await session.execute(stmt)).scalars().all()
    return [str(uid) for uid in rows if uid]


async def run_weekly_digest_batch(
    *,
    now_utc: datetime | None = None,
    config: WeeklyDigestConfig | None = None,
    mailer: WeeklyDigestMailer | None = None,
    dry_run: bool = False,
    force: bool = False,
) -> dict:
    """Process all eligible users for the current ISO week under a DB advisory lock."""
    cfg = config or load_weekly_digest_config()
    now_aware = now_utc or datetime.now(timezone.utc)
    if now_aware.tzinfo is None:
        now_aware = now_aware.replace(tzinfo=timezone.utc)
    week_key = iso_week_key(now_aware.astimezone(cfg.resolve_tz()))

    summary = {
        "week_key": week_key,
        "locked": True,
        "eligible": 0,
        "sent": 0,
        "dry_run": 0,
        "skipped_empty": 0,
        "already_processed": 0,
        "failed": 0,
    }

    async with get_db_transaction_session() as lock_session:
        acquired = (
            await lock_session.execute(
                text("SELECT pg_try_advisory_lock(:key)"),
                {"key": WEEKLY_DIGEST_ADVISORY_LOCK_KEY},
            )
        ).scalar()

        if not acquired:
            logger.info("Weekly digest batch skipped: another worker holds the advisory lock.")
            summary["locked"] = False
            return summary

        try:
            user_ids = await get_eligible_user_ids(lock_session, cfg)
            summary["eligible"] = len(user_ids)

            for uid in user_ids:
                try:
                    outcome = await send_digest_for_user(
                        uid,
                        week_key=week_key,
                        now_utc=now_aware,
                        config=cfg,
                        mailer=mailer,
                        dry_run=dry_run,
                        force=force,
                    )
                    if outcome.status in summary:
                        summary[outcome.status] += 1
                except Exception:
                    logger.exception(
                        "Unexpected error while processing weekly digest for user %s", uid
                    )
                    summary["failed"] += 1
        finally:
            await lock_session.execute(
                text("SELECT pg_advisory_unlock(:key)"),
                {"key": WEEKLY_DIGEST_ADVISORY_LOCK_KEY},
            )

    logger.info("Weekly digest batch complete: %s", summary)
    return summary
