"""User-scoped create / update for opportunities.

Read-path (list/get) and delete live in ``lee_shared.services.opportunity``.
Creation always establishes a ``UserOpportunity`` ownership link, and
updates enforce ownership + reject salesforce-sourced rows; both are
specific to the user-facing backend.
"""

import logging
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from lee_shared.models import Opportunity, OpportunityRawData, UserOpportunity
from lee_shared.schemas.opportunity import OpportunityCreate, UpdateOpportunityDto

logger = logging.getLogger(__name__)


async def create_opportunity(
    session: AsyncSession,
    data: OpportunityCreate,
    user_id: str,
) -> Opportunity:
    """Create an opportunity and link it to the user as owner."""
    opportunity = Opportunity(
        name=data.name,
        description=data.description or "",
        stage=data.stage,
        client_name=data.client_name,
        close_date=(
            data.close_date.replace(tzinfo=None)
            if data.close_date is not None
            else None
        ),
        link=data.link,
        amount=data.amount,
        type=data.type,
        probability=data.probability,
        lead_source=data.lead_source,
        creation_date=(data.creation_date or datetime.now(timezone.utc)).replace(tzinfo=None),
        raw_data=OpportunityRawData(
            synced_at=datetime.now(timezone.utc).replace(tzinfo=None),
            raw_data=data.raw_data,
        ) if data.raw_data else None,
        users=[
            UserOpportunity(
                user_id=user_id,
                is_owner=True,
                is_deleted_from_source=False,
            )
        ],
    )
    session.add(opportunity)
    await session.flush()

    logger.info("Created opportunity '%s' for user '%s'.", opportunity.id, user_id)
    return opportunity


async def update_opportunity(
    session: AsyncSession,
    opportunity_id: str,
    dto: UpdateOpportunityDto,
    user_id: str,
) -> tuple[Opportunity | None, str | None]:
    """Update a standalone opportunity owned by ``user_id``.

    Returns ``(opportunity, None)`` on success, or ``(None, error)`` where
    ``error`` is one of ``"not_found" | "not_owner" | "is_salesforce"``.
    """
    stmt = (
        select(Opportunity, UserOpportunity)
        .join(UserOpportunity, UserOpportunity.opportunity_id == Opportunity.id)
        .where(
            UserOpportunity.user_id == user_id,
            Opportunity.id == opportunity_id,
        )
    )
    result = await session.execute(stmt)
    row = result.first()

    if not row:
        return None, "not_found"

    opp, user_opp = row

    if not user_opp.is_owner:
        return None, "not_owner"

    if opp.source_id is not None:
        return None, "is_salesforce"

    update_data = dto.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        if isinstance(value, datetime):
            value = value.replace(tzinfo=None)
        setattr(opp, field, value)

    session.add(opp)
    await session.flush()
    await session.refresh(opp)
    logger.info("Updated standalone opportunity '%s' by user '%s'.", opportunity_id, user_id)
    return opp, None
