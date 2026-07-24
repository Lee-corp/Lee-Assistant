"""
Service layer for Reminder CRUD operations.
"""

import logging
from datetime import datetime

from sqlalchemy import select, nullslast
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from lee_shared.models import Conversation, Opportunity as OpportunityModel, Reminder, UserOpportunity

logger = logging.getLogger(__name__)


async def create_reminder(
    session: AsyncSession,
    user_id: str,
    opportunity_id: str,
    title: str,
    description: str,
    reminder_date: str,
) -> Reminder:
    """Create a new reminder for a user on an opportunity."""
    parsed_date = datetime.fromisoformat(reminder_date)
    # DB column is TIMESTAMP WITHOUT TIME ZONE — strip tz info, keeping the UTC value.
    if parsed_date.tzinfo is not None:
        parsed_date = parsed_date.replace(tzinfo=None)

    reminder = Reminder(
        user_id=user_id,
        opportunity_id=opportunity_id,
        title=title,
        description=description,
        reminder_date=parsed_date,
        is_dismissed=False,
    )
    session.add(reminder)
    await session.flush()
    await session.refresh(reminder)

    logger.info(
        "Created reminder '%s' for opportunity '%s' by user '%s': '%s' on %s",
        reminder.id, opportunity_id, user_id, title, reminder_date,
    )
    return reminder


async def update_reminder(
    session: AsyncSession,
    user_id: str,
    reminder_id: str,
    title: str,
    description: str,
    reminder_date: str,
) -> Reminder:
    """Update an existing active reminder."""
    parsed_date = datetime.fromisoformat(reminder_date)
    if parsed_date.tzinfo is not None:
        parsed_date = parsed_date.replace(tzinfo=None)

    stmt = select(Reminder).where(Reminder.id == reminder_id)
    result = await session.execute(stmt)
    reminder = result.scalar_one_or_none()

    if not reminder:
        raise ValueError("Reminder not found")
    if reminder.user_id != user_id:
        raise PermissionError("Not your reminder")
    if reminder.is_dismissed:
        raise ValueError("Cannot update a dismissed reminder")

    reminder.title = title
    reminder.description = description
    reminder.reminder_date = parsed_date
    session.add(reminder)
    await session.flush()
    await session.refresh(reminder)

    logger.info("Updated reminder '%s' by user '%s'", reminder_id, user_id)
    return reminder


async def get_reminders_for_user(
    session: AsyncSession,
    user_id: str,
    sort_by: list[str] | None = None,
) -> list[Reminder]:
    """Return reminders for a user, with optional dynamic sorting.

    Includes both active and dismissed reminders. When sort_by is empty
    or None, no explicit ordering is applied (natural DB order).
    """
    stmt = (
        select(Reminder)
        .options(selectinload(Reminder.opportunity))
        .outerjoin(Reminder.opportunity)
        .where(Reminder.user_id == user_id)
        .order_by(Reminder.is_dismissed.asc())
    )

    if sort_by:
        for field in sort_by:
            if field == "date":
                stmt = stmt.order_by(nullslast(Reminder.reminder_date.desc()))
            elif field == "value":
                stmt = stmt.order_by(nullslast(OpportunityModel.amount.desc()))
            elif field == "probability":
                stmt = stmt.order_by(nullslast(OpportunityModel.probability.desc()))

    result = await session.execute(stmt)
    return list(result.scalars().all())


async def get_reminders_for_opportunity(
    session: AsyncSession,
    user_id: str,
    opportunity_id: str,
) -> list[Reminder]:
    """Return active reminders for a specific opportunity."""
    stmt = (
        select(Reminder)
        .options(selectinload(Reminder.opportunity))
        .where(
            Reminder.user_id == user_id,
            Reminder.opportunity_id == opportunity_id,
            Reminder.is_dismissed == False,
        )
        .order_by(Reminder.reminder_date.asc())
    )
    result = await session.execute(stmt)
    return list(result.scalars().all())


async def dismiss_reminder(
    session: AsyncSession,
    reminder_id: str,
    user_id: str,
) -> None:
    """Mark a reminder as dismissed. Validates ownership."""
    stmt = select(Reminder).where(Reminder.id == reminder_id)
    result = await session.execute(stmt)
    reminder = result.scalar_one_or_none()

    if not reminder:
        raise ValueError("Reminder not found")
    if reminder.user_id != user_id:
        raise PermissionError("Not your reminder")

    reminder.is_dismissed = True
    session.add(reminder)
    await session.flush()

    logger.info("Dismissed reminder '%s' by user '%s'", reminder_id, user_id)


async def undismiss_reminder(
    session: AsyncSession,
    reminder_id: str,
    user_id: str,
) -> None:
    """Mark a dismissed reminder as active again. Validates ownership."""
    stmt = select(Reminder).where(Reminder.id == reminder_id)
    result = await session.execute(stmt)
    reminder = result.scalar_one_or_none()

    if not reminder:
        raise ValueError("Reminder not found")
    if reminder.user_id != user_id:
        raise PermissionError("Not your reminder")

    reminder.is_dismissed = False
    session.add(reminder)
    await session.flush()

    logger.info("Undismissed reminder '%s' by user '%s'", reminder_id, user_id)


async def get_reminders_after_last_message(
    session: AsyncSession,
    user_id: str,
    opportunity_id: str,
) -> list[Reminder]:
    """Return all reminders created or updated since the last message in the conversation."""
    stmt = (
        select(Reminder)
        .join(
            UserOpportunity,
            (UserOpportunity.opportunity_id == Reminder.opportunity_id)
            & (UserOpportunity.user_id == Reminder.user_id),
        )
        .join(Conversation, Conversation.id == UserOpportunity.conversation_id)
        .where(
            Reminder.opportunity_id == opportunity_id,
            Reminder.user_id == user_id,
            Reminder.updated_at > Conversation.last_message_timestamp,
            Reminder.is_dismissed == True
        )
        .order_by(Reminder.updated_at.desc())
    )
    result = await session.execute(stmt)
    return list(result.scalars().all())
