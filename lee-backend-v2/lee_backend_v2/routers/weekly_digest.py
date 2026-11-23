"""Standalone REST endpoints for per-user weekly task email settings and manual trigger."""

import logging
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field

from lee_backend_v2.services.weekly_digest.mailer import WeeklyDigestMailerError
from lee_backend_v2.services.weekly_digest.service import (
    WeeklyDigestCooldownError,
    WeeklyDigestQuotaExceededError,
    WeeklyDigestRecipientError,
    get_user_settings_view,
    send_digest_for_user,
    set_user_enabled,
)
from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.dependencies import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/weekly-digest", tags=["Weekly Digest"])


class WeeklyDigestSettingsResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    enabled: bool
    recipient_email: str | None = Field(default=None, serialization_alias="recipientEmail")
    email_verified: bool = Field(default=False, serialization_alias="emailVerified")
    schedule_day: str = Field(serialization_alias="scheduleDay")
    schedule_hour: int = Field(serialization_alias="scheduleHour")
    schedule_timezone: str = Field(serialization_alias="scheduleTimezone")
    last_sent_at: datetime | None = Field(default=None, serialization_alias="lastSentAt")
    manual_sends_used: int = Field(default=0, serialization_alias="manualSendsUsed")
    manual_sends_limit: int = Field(default=3, serialization_alias="manualSendsLimit")


class WeeklyDigestToggleRequest(BaseModel):
    enabled: bool


class WeeklyDigestSendNowResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: str
    completed_count: int = Field(serialization_alias="completedCount")
    upcoming_count: int = Field(serialization_alias="upcomingCount")
    overdue_count: int = Field(serialization_alias="overdueCount")


@router.get("/settings", response_model=WeeklyDigestSettingsResponse)
async def get_weekly_digest_settings(current_user: dict = Depends(get_current_user)):
    """Return the authenticated user's weekly task email preference and schedule info."""
    user_id = current_user["user_id"]
    async with get_db_read_session() as session:
        return await get_user_settings_view(session, user_id)


@router.put("/settings", response_model=WeeklyDigestSettingsResponse)
async def update_weekly_digest_settings(
    body: WeeklyDigestToggleRequest,
    current_user: dict = Depends(get_current_user),
):
    """Enable or disable weekly task summary emails for the authenticated user."""
    user_id = current_user["user_id"]
    async with get_db_transaction_session() as session:
        await set_user_enabled(session, user_id, body.enabled)
        return await get_user_settings_view(session, user_id)


@router.post("/send-now", response_model=WeeklyDigestSendNowResponse)
async def send_weekly_digest_now(current_user: dict = Depends(get_current_user)):
    """Send the authenticated user's weekly task recap immediately on demand."""
    user_id = current_user["user_id"]
    try:
        outcome = await send_digest_for_user(user_id, is_manual=True)
    except (WeeklyDigestQuotaExceededError, WeeklyDigestCooldownError) as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
            headers={"Retry-After": str(exc.retry_after)},
        )
    except WeeklyDigestRecipientError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )
    except WeeklyDigestMailerError as exc:
        logger.error("Manual weekly digest send failed for user %s: %s", user_id, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Could not send the weekly summary email right now. Please check email server configuration.",
        )

    return {
        "status": outcome.status,
        "completed_count": outcome.completed_count,
        "upcoming_count": outcome.upcoming_count,
        "overdue_count": outcome.overdue_count,
    }
