"""
Service layer for Opportunity CRUD operations.
"""

import base64
import json
import logging
from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Conversation, Message, Opportunity, OpportunityRawData, User, UserOpportunity
from app.schemas.opportunity import (
    GetOpportunitiesQuery,
    OpportunityCreate,
    OpportunitySortField,
    SortOrder,
    UpdateOpportunityDto,
)

logger = logging.getLogger(__name__)

SORT_FIELD_MAP = {
    OpportunitySortField.close_date: Opportunity.close_date,
    OpportunitySortField.creation_date: Opportunity.creation_date,
    OpportunitySortField.amount: Opportunity.amount,
    OpportunitySortField.name: Opportunity.name,
    OpportunitySortField.stage: Opportunity.stage,
    OpportunitySortField.probability: Opportunity.probability,
}

SORT_FIELD_ATTR_MAP = {
    OpportunitySortField.close_date: "close_date",
    OpportunitySortField.creation_date: "creation_date",
    OpportunitySortField.amount: "amount",
    OpportunitySortField.name: "name",
    OpportunitySortField.stage: "stage",
    OpportunitySortField.probability: "probability",
}


def _message_count_subquery(user_id: str):
    """Correlated subquery: count messages for the user's conversation on an opportunity."""
    return (
        select(func.count(Message.id))
        .select_from(UserOpportunity)
        .join(Conversation, UserOpportunity.conversation_id == Conversation.id, isouter=True)
        .join(Message, Message.conversation_id == Conversation.id, isouter=True)
        .where(
            UserOpportunity.opportunity_id == Opportunity.id,
            UserOpportunity.user_id == user_id,
        )
        .correlate(Opportunity)
        .scalar_subquery()
        .label("message_count")
    )


def _opp_row_to_dict(opp: Opportunity, msg_ct: int) -> dict:
    return {
        "id": opp.id,
        "source_id": opp.source_id,
        "name": opp.name,
        "description": opp.description,
        "stage": opp.stage,
        "client_name": opp.client_name,
        "close_date": opp.close_date,
        "link": opp.link,
        "amount": opp.amount,
        "type": opp.type,
        "probability": opp.probability,
        "lead_source": opp.lead_source,
        "meddic_analysis": opp.meddic_analysis,
        "creation_date": opp.creation_date,
        "created_at": opp.created_at,
        "updated_at": opp.updated_at,
        "message_count": msg_ct,
    }


async def list_opportunities(
    session: AsyncSession,
    user_id: str,
    cursor: str | None = None,
    limit: int | None = None,
    search: str | None = None,
    only_mine: bool | None = None,
    only_closed: bool | None = None,
    only_open: bool | None = None,
    only_won: bool | None = None,
    only_discussed: bool | None = None,
    sort_by: OpportunitySortField | None = None,
    sort_order: SortOrder | None = None,
) -> dict:
    effective_limit = limit or 20
    effective_sort_by = sort_by or OpportunitySortField.close_date
    effective_sort_order = sort_order or SortOrder.desc

    sort_col = SORT_FIELD_MAP[effective_sort_by]
    msg_count = _message_count_subquery(user_id)

    stmt = (
        select(Opportunity, msg_count)
        .join(UserOpportunity, UserOpportunity.opportunity_id == Opportunity.id)
        .where(UserOpportunity.user_id == user_id)
    )

    count_stmt = (
        select(func.count(Opportunity.id))
        .join(UserOpportunity, UserOpportunity.opportunity_id == Opportunity.id)
        .where(UserOpportunity.user_id == user_id)
    )

    if only_mine:
        stmt = stmt.where(UserOpportunity.is_owner.is_(True))
        count_stmt = count_stmt.where(UserOpportunity.is_owner.is_(True))

    if only_closed:
        stmt = stmt.where(func.lower(Opportunity.stage).like("%closed%"))
        count_stmt = count_stmt.where(func.lower(Opportunity.stage).like("%closed%"))

    if only_open:
        stmt = stmt.where(~func.lower(Opportunity.stage).like("%closed%"))
        count_stmt = count_stmt.where(~func.lower(Opportunity.stage).like("%closed%"))

    if only_won:
        stmt = stmt.where(func.lower(Opportunity.stage).like("%won%"))
        count_stmt = count_stmt.where(func.lower(Opportunity.stage).like("%won%"))

    if only_discussed:
        stmt = stmt.where(UserOpportunity.conversation_id.isnot(None))
        count_stmt = count_stmt.where(UserOpportunity.conversation_id.isnot(None))

    if search and search.strip():
        keywords = search.lower().strip().split()
        for kw in keywords:
            pattern = f"%{kw}%"
            filter_ = (
                func.lower(Opportunity.name).like(pattern)
                | func.lower(Opportunity.client_name).like(pattern)
                | func.lower(Opportunity.description).like(pattern)
            )
            stmt = stmt.where(filter_)
            count_stmt = count_stmt.where(filter_)

    if effective_sort_order == SortOrder.desc:
        stmt = stmt.order_by(sort_col.desc(), Opportunity.id.asc())
    else:
        stmt = stmt.order_by(sort_col.asc(), Opportunity.id.asc())

    if cursor:
        decoded = json.loads(base64.b64decode(cursor).decode("utf-8"))
        last_value = decoded["lastValue"]
        last_id = decoded["lastId"]

        if effective_sort_order == SortOrder.desc:
            stmt = stmt.where(
                (sort_col < last_value)
                | ((sort_col == last_value) & (Opportunity.id > last_id))
            )
        else:
            stmt = stmt.where(
                (sort_col > last_value)
                | ((sort_col == last_value) & (Opportunity.id > last_id))
            )

    stmt = stmt.limit(effective_limit + 1)

    results = await session.execute(stmt)
    total_result = await session.execute(count_stmt)
    rows = results.all()
    total = total_result.scalar_one()

    opportunities = [_opp_row_to_dict(row[0], row[1] or 0) for row in rows]

    has_more = len(opportunities) > effective_limit
    data = opportunities[:effective_limit] if has_more else opportunities

    next_cursor = None
    if has_more and data:
        last_item = data[-1]
        sort_attr = SORT_FIELD_ATTR_MAP[effective_sort_by]
        last_val = last_item[sort_attr]
        if hasattr(last_val, "isoformat"):
            last_val = last_val.isoformat()
        elif hasattr(last_val, "__str__") and not isinstance(last_val, str):
            last_val = str(last_val)
        cursor_data = {"lastValue": last_val, "lastId": last_item["id"]}
        next_cursor = base64.b64encode(json.dumps(cursor_data).encode("utf-8")).decode("utf-8")

    return {
        "data": data,
        "next_cursor": next_cursor,
        "has_more": has_more,
        "total": total,
    }


async def get_opportunity(
    session: AsyncSession,
    opportunity_id: str,
    user_id: str,
) -> dict | None:
    msg_count = _message_count_subquery(user_id)

    stmt = (
        select(Opportunity, OpportunityRawData, msg_count)
        .outerjoin(OpportunityRawData, OpportunityRawData.opportunity_id == Opportunity.id)
        .join(UserOpportunity, UserOpportunity.opportunity_id == Opportunity.id)
        .where(
            UserOpportunity.user_id == user_id,
            Opportunity.id == opportunity_id,
        )
    )

    result = await session.execute(stmt)
    row = result.first()

    if not row:
        return None

    opp, raw, msg_ct = row
    d = _opp_row_to_dict(opp, msg_ct or 0)
    d["raw_data"] = raw.raw_data if raw else None
    return d


async def get_opportunity_by_salesforce_id(
    session: AsyncSession,
    salesforce_id: str,
    user_id: str,
) -> dict | None:
    msg_count = _message_count_subquery(user_id)

    stmt = (
        select(Opportunity, OpportunityRawData, msg_count)
        .outerjoin(OpportunityRawData, OpportunityRawData.opportunity_id == Opportunity.id)
        .join(UserOpportunity, UserOpportunity.opportunity_id == Opportunity.id)
        .where(
            UserOpportunity.user_id == user_id,
            Opportunity.source_id == salesforce_id,
        )
    )

    result = await session.execute(stmt)
    row = result.first()

    if not row:
        return None

    opp, raw, msg_ct = row
    d = _opp_row_to_dict(opp, msg_ct or 0)
    d["raw_data"] = raw.raw_data if raw else None
    return d


async def create_opportunity(
    session: AsyncSession,
    data: OpportunityCreate,
    user_id: str,
) -> Opportunity:
    """Create an opportunity with optional raw data and user link."""
    opportunity = Opportunity(
        name=data.name,
        description=data.description or "",
        stage=data.stage,
        client_name=data.client_name,
        close_date=data.close_date,
        link=data.link,
        amount=data.amount,
        type=data.type,
        probability=data.probability,
        lead_source=data.lead_source,
        creation_date=data.creation_date or datetime.now(timezone.utc).replace(tzinfo=None),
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

    logger.info("Created opportunity.")
    return opportunity


async def update_opportunity(
    session: AsyncSession,
    opportunity_id: str,
    dto: UpdateOpportunityDto,
    user_id: str,
) -> tuple[Opportunity | None, str | None]:
    """
    Update a standalone opportunity.
    Returns (opportunity, error_message). error_message is None on success.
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
        setattr(opp, field, value)

    session.add(opp)
    await session.flush()
    await session.refresh(opp)
    logger.info("Updated standalone opportunity '%s' by user '%s'.", opportunity_id, user_id)
    return opp, None


async def delete_opportunity(
    session: AsyncSession,
    opportunity_id: str,
    user_id: str,
) -> str | None:
    """
    Delete a standalone opportunity.
    Returns None on success, or an error string.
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
        return "not_found"

    opp, user_opp = row

    if not user_opp.is_owner:
        return "not_owner"

    if opp.source_id is not None:
        return "is_salesforce"

    await session.delete(opp)
    logger.info("Deleted standalone opportunity '%s' by user '%s'.", opportunity_id, user_id)
    return None
