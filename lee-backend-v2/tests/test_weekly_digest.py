"""Tests for the standalone weekly task summary email service, mailer, scheduler, and router."""

import base64
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from email import message_from_bytes
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from lee_backend_v2.routers.weekly_digest import router as weekly_digest_router
from lee_backend_v2.services.weekly_digest.config import WeeklyDigestConfig
from lee_backend_v2.services.weekly_digest.mailer import (
    DigestTaskItem,
    WeeklyDigestMailer,
    WeeklyDigestMailerError,
    WeeklyDigestPayload,
)
from lee_backend_v2.services.weekly_digest.scheduler import is_within_send_window
from lee_backend_v2.services.weekly_digest.service import (
    WeeklyDigestCooldownError,
    WeeklyDigestQuotaExceededError,
    WeeklyDigestRecipientError,
    iso_week_key,
    partition_reminders,
    run_weekly_digest_batch,
    send_digest_for_user,
)
from lee_shared.dependencies import get_current_user


def _ctx(session):
    @asynccontextmanager
    async def cm():
        yield session

    return cm()


def _scalar(val):
    r = MagicMock()
    r.scalar_one_or_none.return_value = val
    r.scalar.return_value = val
    return r


def _reminder(
    rid: str,
    title: str,
    *,
    is_dismissed: bool,
    reminder_date: datetime,
    updated_at: datetime,
    description: str = "",
    opp_name: str | None = "Acme Expansion",
    client_name: str | None = "Acme Corp",
):
    opp = SimpleNamespace(name=opp_name, client_name=client_name) if opp_name else None
    return SimpleNamespace(
        id=rid,
        title=title,
        description=description,
        is_dismissed=is_dismissed,
        reminder_date=reminder_date,
        updated_at=updated_at,
        opportunity=opp,
    )


# ---------------------------------------------------------------------------
# Task partitioning & window logic
# ---------------------------------------------------------------------------


def test_partition_reminders_splits_completed_upcoming_and_overdue():
    now = datetime(2026, 11, 23, 8, 0, tzinfo=timezone.utc)
    now_naive = now.replace(tzinfo=None)

    reminders = [
        # Done 2 days ago -> completed_past_week (newest)
        _reminder(
            "r1",
            "Sent proposal",
            is_dismissed=True,
            reminder_date=now_naive - timedelta(days=3),
            updated_at=now_naive - timedelta(days=2),
            description="Shared pricing deck",
        ),
        # Done 5 days ago -> completed_past_week (older)
        _reminder(
            "r2",
            "Discovery call",
            is_dismissed=True,
            reminder_date=now_naive - timedelta(days=5),
            updated_at=now_naive - timedelta(days=5),
        ),
        # Done 10 days ago -> excluded (outside past 7d window)
        _reminder(
            "r3",
            "Old completed task",
            is_dismissed=True,
            reminder_date=now_naive - timedelta(days=12),
            updated_at=now_naive - timedelta(days=10),
        ),
        # Due in 4 days -> upcoming_next_week (2nd)
        _reminder(
            "r4",
            "Contract review",
            is_dismissed=False,
            reminder_date=now_naive + timedelta(days=4),
            updated_at=now_naive - timedelta(days=1),
        ),
        # Due in 1 day -> upcoming_next_week (1st)
        _reminder(
            "r5",
            "Follow up with CFO",
            is_dismissed=False,
            reminder_date=now_naive + timedelta(days=1),
            updated_at=now_naive - timedelta(days=1),
        ),
        # Due in 12 days -> excluded (beyond next 7d window)
        _reminder(
            "r6",
            "Far future check-in",
            is_dismissed=False,
            reminder_date=now_naive + timedelta(days=12),
            updated_at=now_naive,
        ),
        # Open & past due -> overdue
        _reminder(
            "r7",
            "Overdue security questionnaire",
            is_dismissed=False,
            reminder_date=now_naive - timedelta(days=2),
            updated_at=now_naive - timedelta(days=3),
        ),
    ]

    result = partition_reminders(reminders, now)

    assert [t.id for t in result.completed_past_week] == ["r1", "r2"]
    assert [t.id for t in result.upcoming_next_week] == ["r5", "r4"]
    assert [t.id for t in result.overdue] == ["r7"]
    assert result.completed_past_week[0].opportunity_name == "Acme Expansion"
    assert result.completed_past_week[0].client_name == "Acme Corp"


# ---------------------------------------------------------------------------
# Standalone mailer (reusing noreply settings.email config)
# ---------------------------------------------------------------------------


def test_mailer_renders_escaped_html_and_text():
    mailer = WeeklyDigestMailer()
    payload = WeeklyDigestPayload(
        to_email="rep@lee.com",
        first_name="Alice",
        subject="Your Lee Weekly Tasks: 1 done, 1 upcoming",
        window_label="Nov 16 – Nov 30, 2026",
        completed_tasks=[
            DigestTaskItem(
                id="1",
                title="Close <script>alert(1)</script> deal",
                description="Signed MSA",
                date_label="Fri, Nov 20",
                opportunity_name="Acme",
                client_name="Acme Inc",
            )
        ],
        upcoming_tasks=[
            DigestTaskItem(
                id="2",
                title="Kickoff call",
                description="Align on onboarding",
                date_label="Wed, Nov 25",
                opportunity_name="Globex",
            )
        ],
        overdue_tasks=[],
    )

    html = mailer.render_html(payload)
    text_body = mailer.render_text(payload)

    assert "Hi Alice" in html
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in html
    assert "<script>alert(1)</script>" not in html
    assert "Kickoff call" in html
    assert "COMPLETED IN THE PAST 7 DAYS (1)" in text_body
    assert "COMING UP IN THE NEXT 7 DAYS (1)" in text_body


def test_mailer_sends_using_noreply_settings_and_refreshes_expired_creds(tmp_path):
    token_file = tmp_path / "token.json"
    token_file.write_text('{"token": "old"}')

    fake_settings = SimpleNamespace(
        email=SimpleNamespace(
            token_path=str(token_file),
            from_address="Lee Corp <noreply@lee-agent.com>",
        )
    )
    fake_creds = MagicMock(expired=True, refresh_token="rt-123")
    sent_bodies: list[dict] = []

    fake_service = MagicMock()
    fake_service.users.return_value.messages.return_value.send.side_effect = (
        lambda userId, body: (sent_bodies.append(body), MagicMock(execute=lambda: {"id": "m1"}))[1]
    )

    mailer = WeeklyDigestMailer()
    payload = WeeklyDigestPayload(
        to_email="rep@lee.com",
        first_name="Bob",
        subject="Weekly Tasks",
        window_label="Nov 16 – Nov 30, 2026",
        completed_tasks=[],
        upcoming_tasks=[
            DigestTaskItem(id="1", title="Demo", description="", date_label="Tue, Nov 24")
        ],
        overdue_tasks=[],
    )

    with (
        patch("lee_backend_v2.services.weekly_digest.mailer.get_settings", return_value=fake_settings),
        patch(
            "lee_backend_v2.services.weekly_digest.mailer.Credentials.from_authorized_user_file",
            return_value=fake_creds,
        ),
        patch("lee_backend_v2.services.weekly_digest.mailer.build", return_value=fake_service),
    ):
        mailer._send_sync(payload)

    fake_creds.refresh.assert_called_once()
    assert len(sent_bodies) == 1
    raw_bytes = base64.urlsafe_b64decode(sent_bodies[0]["raw"].encode("utf-8"))
    mime = message_from_bytes(raw_bytes)
    assert mime["From"] == "Lee Agent no reply <noreply@lee-agent.com>"
    assert mime["To"] == "rep@lee.com"
    assert mime["Subject"] == "Weekly Tasks"


def test_mailer_raises_when_token_file_missing(tmp_path):
    fake_settings = SimpleNamespace(
        email=SimpleNamespace(
            token_path=str(tmp_path / "missing_token.json"),
            from_address="Lee Corp <noreply@lee-agent.com>",
        )
    )
    mailer = WeeklyDigestMailer()
    payload = WeeklyDigestPayload(
        to_email="rep@lee.com",
        first_name="Bob",
        subject="Weekly Tasks",
        window_label="Nov 16 – Nov 30, 2026",
        completed_tasks=[],
        upcoming_tasks=[],
        overdue_tasks=[],
    )
    with patch("lee_backend_v2.services.weekly_digest.mailer.get_settings", return_value=fake_settings):
        with pytest.raises(WeeklyDigestMailerError):
            mailer._send_sync(payload)


# ---------------------------------------------------------------------------
# Scheduler window checks
# ---------------------------------------------------------------------------


def test_scheduler_window_matches_configured_day_and_hour():
    cfg = WeeklyDigestConfig(day_of_week=0, hour=8, timezone_name="Europe/Paris")
    # 2026-11-23 is a Monday; Europe/Paris in Nov is UTC+1 -> 07:00 UTC == 08:00 Paris
    assert is_within_send_window(datetime(2026, 11, 23, 7, 0, tzinfo=timezone.utc), cfg) is True
    assert is_within_send_window(datetime(2026, 11, 23, 6, 59, tzinfo=timezone.utc), cfg) is False
    # Tuesday -> False
    assert is_within_send_window(datetime(2026, 11, 24, 9, 0, tzinfo=timezone.utc), cfg) is False


# ---------------------------------------------------------------------------
# Service orchestration, deduplication, empty skip, and batch isolation
# ---------------------------------------------------------------------------


async def test_send_digest_for_user_sends_and_deduplicates():
    now = datetime(2026, 11, 23, 8, 0, tzinfo=timezone.utc)
    now_naive = now.replace(tzinfo=None)
    account = SimpleNamespace(
        email="rep@lee.com",
        user=SimpleNamespace(first_name="Jane"),
    )
    reminders = [
        _reminder(
            "r1",
            "Send quote",
            is_dismissed=False,
            reminder_date=now_naive + timedelta(days=2),
            updated_at=now_naive,
        )
    ]

    # 1) First send: no existing log -> sends via mailer and records log
    read_session = AsyncMock()
    read_session.execute.side_effect = [_scalar(account), _scalar(None)]
    mailer = MagicMock()
    mailer.send = AsyncMock()
    record_log = AsyncMock()

    with (
        patch("lee_backend_v2.services.weekly_digest.service.get_db_read_session", return_value=_ctx(read_session)),
        patch("lee_backend_v2.services.weekly_digest.service.get_reminders_for_user", AsyncMock(return_value=reminders)),
        patch("lee_backend_v2.services.weekly_digest.service._record_log", record_log),
    ):
        outcome = await send_digest_for_user(
            "u1",
            week_key=iso_week_key(now),
            now_utc=now,
            config=WeeklyDigestConfig(),
            mailer=mailer,
        )

    assert outcome.status == "sent"
    assert outcome.upcoming_count == 1
    mailer.send.assert_awaited_once()
    record_log.assert_awaited_once()

    # 2) Second call for same week -> deduplicated, mailer NOT called
    existing_log = SimpleNamespace(completed_count=0, upcoming_count=1, overdue_count=0)
    read_session2 = AsyncMock()
    read_session2.execute.side_effect = [_scalar(account), _scalar(existing_log)]
    mailer2 = MagicMock()
    mailer2.send = AsyncMock()

    with patch("lee_backend_v2.services.weekly_digest.service.get_db_read_session", return_value=_ctx(read_session2)):
        outcome2 = await send_digest_for_user(
            "u1",
            week_key=iso_week_key(now),
            now_utc=now,
            config=WeeklyDigestConfig(),
            mailer=mailer2,
        )

    assert outcome2.status == "already_processed"
    mailer2.send.assert_not_awaited()


async def test_send_digest_skips_when_empty_for_scheduled_runs():
    now = datetime(2026, 11, 23, 8, 0, tzinfo=timezone.utc)
    account = SimpleNamespace(email="rep@lee.com", user=SimpleNamespace(first_name="Jane"))
    read_session = AsyncMock()
    read_session.execute.side_effect = [_scalar(account), _scalar(None)]
    mailer = MagicMock()
    mailer.send = AsyncMock()
    record_log = AsyncMock()

    with (
        patch("lee_backend_v2.services.weekly_digest.service.get_db_read_session", return_value=_ctx(read_session)),
        patch("lee_backend_v2.services.weekly_digest.service.get_reminders_for_user", AsyncMock(return_value=[])),
        patch("lee_backend_v2.services.weekly_digest.service._record_log", record_log),
    ):
        outcome = await send_digest_for_user(
            "u1",
            week_key="2026-W48",
            now_utc=now,
            config=WeeklyDigestConfig(skip_when_empty=True),
            mailer=mailer,
        )

    assert outcome.status == "skipped_empty"
    mailer.send.assert_not_awaited()
    record_log.assert_awaited_once()


async def test_batch_respects_advisory_lock_and_isolates_failures():
    # 1) Lock already held -> returns locked=False without querying users
    lock_session = AsyncMock()
    lock_session.execute.return_value = _scalar(False)
    with patch(
        "lee_backend_v2.services.weekly_digest.service.get_db_transaction_session",
        return_value=_ctx(lock_session),
    ):
        res = await run_weekly_digest_batch(config=WeeklyDigestConfig())
    assert res["locked"] is False
    assert res["eligible"] == 0

    # 2) Lock acquired -> failure for u1 does not stop u2
    lock_session2 = AsyncMock()
    lock_session2.execute.side_effect = [_scalar(True), MagicMock()]  # lock + unlock

    async def fake_send(uid, **kwargs):
        if uid == "u1":
            raise RuntimeError("boom")
        return SimpleNamespace(status="sent")

    with (
        patch(
            "lee_backend_v2.services.weekly_digest.service.get_db_transaction_session",
            return_value=_ctx(lock_session2),
        ),
        patch(
            "lee_backend_v2.services.weekly_digest.service.get_eligible_user_ids",
            AsyncMock(return_value=["u1", "u2"]),
        ),
        patch(
            "lee_backend_v2.services.weekly_digest.service.send_digest_for_user",
            side_effect=fake_send,
        ),
    ):
        res2 = await run_weekly_digest_batch(config=WeeklyDigestConfig())

    assert res2["locked"] is True
    assert res2["eligible"] == 2
    assert res2["failed"] == 1
    assert res2["sent"] == 1


# ---------------------------------------------------------------------------
# Router endpoints (/weekly-digest/*)
# ---------------------------------------------------------------------------


def _client():
    app = FastAPI()
    app.include_router(weekly_digest_router)
    app.dependency_overrides[get_current_user] = lambda: {"user_id": "u1", "username": "u1@lee.com"}
    return TestClient(app)


def test_router_get_and_put_settings():
    view_on = {
        "enabled": True,
        "recipient_email": "u1@lee.com",
        "email_verified": True,
        "schedule_day": "Monday",
        "schedule_hour": 8,
        "schedule_timezone": "Europe/Paris",
        "last_sent_at": None,
    }
    view_off = {**view_on, "enabled": False}
    session = AsyncMock()

    with (
        patch("lee_backend_v2.routers.weekly_digest.get_db_read_session", return_value=_ctx(session)),
        patch("lee_backend_v2.routers.weekly_digest.get_db_transaction_session", return_value=_ctx(session)),
        patch(
            "lee_backend_v2.routers.weekly_digest.get_user_settings_view",
            AsyncMock(side_effect=[view_on, view_off]),
        ),
        patch("lee_backend_v2.routers.weekly_digest.set_user_enabled", AsyncMock()) as set_mock,
    ):
        c = _client()
        r1 = c.get("/weekly-digest/settings")
        r2 = c.put("/weekly-digest/settings", json={"enabled": False})

    assert r1.status_code == 200
    assert r1.json()["enabled"] is True
    assert r1.json()["recipientEmail"] == "u1@lee.com"
    assert r1.json()["scheduleDay"] == "Monday"
    assert r2.status_code == 200
    assert r2.json()["enabled"] is False
    set_mock.assert_awaited_once_with(session, "u1", False)


def test_router_send_now_success_cooldown_and_errors():
    c = _client()

    # Success
    outcome = SimpleNamespace(status="sent", completed_count=2, upcoming_count=3, overdue_count=1)
    with patch(
        "lee_backend_v2.routers.weekly_digest.send_digest_for_user",
        AsyncMock(return_value=outcome),
    ):
        r1 = c.post("/weekly-digest/send-now")
    assert r1.status_code == 200
    assert r1.json() == {
        "status": "sent",
        "completedCount": 2,
        "upcomingCount": 3,
        "overdueCount": 1,
    }

    # Cooldown -> 429
    with patch(
        "lee_backend_v2.routers.weekly_digest.send_digest_for_user",
        AsyncMock(side_effect=WeeklyDigestCooldownError(42)),
    ):
        r2 = c.post("/weekly-digest/send-now")
    assert r2.status_code == 429
    assert r2.headers["retry-after"] == "42"

    # Missing email -> 400
    with patch(
        "lee_backend_v2.routers.weekly_digest.send_digest_for_user",
        AsyncMock(side_effect=WeeklyDigestRecipientError("No email")),
    ):
        r3 = c.post("/weekly-digest/send-now")
    assert r3.status_code == 400

    # Mailer failure -> 503
    with patch(
        "lee_backend_v2.routers.weekly_digest.send_digest_for_user",
        AsyncMock(side_effect=WeeklyDigestMailerError("No token")),
    ):
        r4 = c.post("/weekly-digest/send-now")
    assert r4.status_code == 503

    # Weekly manual quota exceeded -> 429
    with patch(
        "lee_backend_v2.routers.weekly_digest.send_digest_for_user",
        AsyncMock(side_effect=WeeklyDigestQuotaExceededError(limit=3, used=3, retry_after=3600)),
    ):
        r5 = c.post("/weekly-digest/send-now")
    assert r5.status_code == 429
    assert r5.headers["retry-after"] == "3600"
    assert "3 manual weekly summaries" in r5.json()["detail"]


async def test_manual_send_enforces_three_per_week_quota_from_log_history():
    now = datetime(2026, 11, 23, 15, 0, tzinfo=timezone.utc)
    account = SimpleNamespace(email="rep@lee.com", user=SimpleNamespace(first_name="Jane"))

    # 3 manual sends already recorded in weekly_digest_logs this week -> blocked
    read_session = AsyncMock()
    read_session.execute.side_effect = [
        _scalar(account),  # Account lookup
        _scalar(3),        # count_manual_sends_this_week -> 3
    ]
    mailer = MagicMock()
    mailer.send = AsyncMock()

    with patch(
        "lee_backend_v2.services.weekly_digest.service.get_db_read_session",
        return_value=_ctx(read_session),
    ):
        with pytest.raises(WeeklyDigestQuotaExceededError) as exc_info:
            await send_digest_for_user(
                "u1",
                now_utc=now,
                config=WeeklyDigestConfig(manual_weekly_limit=3),
                mailer=mailer,
                is_manual=True,
            )

    assert exc_info.value.limit == 3
    assert exc_info.value.used == 3
    assert exc_info.value.retry_after > 0
    mailer.send.assert_not_awaited()

    # 2 manual sends recorded -> 3rd manual send succeeds
    read_session2 = AsyncMock()
    read_session2.execute.side_effect = [
        _scalar(account),  # Account lookup
        _scalar(2),        # count_manual_sends_this_week -> 2 (< 3)
        _scalar(None),     # last manual cooldown check
    ]
    record_log = AsyncMock()
    with (
        patch(
            "lee_backend_v2.services.weekly_digest.service.get_db_read_session",
            return_value=_ctx(read_session2),
        ),
        patch(
            "lee_backend_v2.services.weekly_digest.service.get_reminders_for_user",
            AsyncMock(return_value=[]),
        ),
        patch("lee_backend_v2.services.weekly_digest.service._record_log", record_log),
    ):
        outcome = await send_digest_for_user(
            "u1",
            now_utc=now,
            config=WeeklyDigestConfig(manual_weekly_limit=3),
            mailer=mailer,
            is_manual=True,
        )

    assert outcome.status == "sent"
    mailer.send.assert_awaited_once()
    record_log.assert_awaited_once()

