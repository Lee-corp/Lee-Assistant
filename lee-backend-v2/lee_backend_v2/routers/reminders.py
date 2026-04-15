"""
REST endpoints for Reminder management.
"""

import logging

from fastapi import APIRouter, Depends, HTTPException, status

from lee_backend_v2.core.database import get_db_read_session, get_db_transaction_session
from lee_backend_v2.dependencies import get_current_user
from lee_backend_v2.schemas.reminder import ReminderCreate, ReminderWithOpportunity
from lee_backend_v2.services.reminder import (
    create_reminder as create_reminder_service,
    get_reminders_for_user as get_reminders_service,
    dismiss_reminder as dismiss_reminder_service,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/reminders", tags=["reminders"])


@router.get("", response_model=list[ReminderWithOpportunity])
async def get_reminders(
    current_user: dict = Depends(get_current_user),
):
    """Return all active (non-dismissed) reminders for the authenticated user."""
    user_id = current_user["user_id"]

    async with get_db_read_session() as session:
        reminders = await get_reminders_service(session, user_id)

    return reminders


@router.post("", response_model=ReminderWithOpportunity, status_code=status.HTTP_201_CREATED)
async def create_reminder(
    body: ReminderCreate,
    current_user: dict = Depends(get_current_user),
):
    """Create a new reminder (e.g. after user confirms an agent suggestion)."""
    user_id = current_user["user_id"]

    async with get_db_transaction_session() as session:
        reminder = await create_reminder_service(
            session,
            user_id=user_id,
            opportunity_id=body.opportunity_id,
            title=body.title,
            description=body.description,
            reminder_date=body.date,
        )

    return reminder


@router.patch("/{reminder_id}/dismiss")
async def dismiss_reminder(
    reminder_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Mark a reminder as dismissed."""
    user_id = current_user["user_id"]

    try:
        async with get_db_transaction_session() as session:
            await dismiss_reminder_service(session, reminder_id, user_id)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reminder not found")
    except PermissionError:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your reminder")

    return {"success": True}
