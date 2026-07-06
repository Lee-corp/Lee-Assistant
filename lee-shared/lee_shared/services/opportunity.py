"""
Service layer for Opportunity CRUD operations.
"""

import base64
import json
import logging
from typing import Literal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from lee_shared.models import Conversation, Message, Opportunity, OpportunityRawData, UserOpportunity, Document
from lee_shared.schemas.opportunity import (
    OpportunitySortField,
    SortOrder,
)

SourceMode = Literal["salesforce", "standalone"]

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


def _message_count_subquery(user_id: str | None):
    """Correlated subquery: count messages on conversations for an opportunity.

    When ``user_id`` is provided, only that user's conversation is counted
    (the normal per-user view). When ``user_id`` is ``None`` (admin view), all
    conversations attached to the opportunity are counted.
    """
    stmt = (
        select(func.count(Message.id))
        .select_from(UserOpportunity)
        .join(Conversation, UserOpportunity.conversation_id == Conversation.id, isouter=True)
        .join(Message, Message.conversation_id == Conversation.id, isouter=True)
        .where(UserOpportunity.opportunity_id == Opportunity.id)
    )
    if user_id is not None:
        stmt = stmt.where(UserOpportunity.user_id == user_id)
    return stmt.correlate(Opportunity).scalar_subquery().label("message_count")


def _modjo_calls_count_subquery():
    stmt = (
        select(func.count(Document.id))
        .where(
            Document.opportunity_id == Opportunity.id,
            Document.document_type == 'modjo_summary'
        )
    )
    return stmt.correlate(Opportunity).scalar_subquery().label("modjo_calls_count")

def _opp_row_to_dict(opp: Opportunity, msg_ct: int, modjo_calls_ct: int = 0) -> dict:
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
        "modjo_deal_id": opp.modjo_deal_id,
        "has_modjo_calls": bool(modjo_calls_ct > 0),
    }


async def list_opportunities(
    session: AsyncSession,
    user_id: str | None = None,
    cursor: str | None = None,
    offset: int | None = None,
    limit: int | None = None,
    search: str | None = None,
    stage: str | None = None,
    source_mode: SourceMode | None = None,
    only_mine: bool | None = None,
    only_closed: bool | None = None,
    only_open: bool | None = None,
    only_won: bool | None = None,
    only_discussed: bool | None = None,
    only_modjo_synced: bool | None = None,
    only_modjo_calls_available: bool | None = None,
    sort_by: OpportunitySortField | None = None,
    sort_order: SortOrder | None = None,
) -> dict:
    """List opportunities.

    When ``user_id`` is provided the result is scoped to opportunities linked
    to that user via ``UserOpportunity``. When ``user_id`` is ``None`` (admin
    view) all opportunities are returned and user-scoped filters
    (``only_mine``, ``only_discussed``) are ignored.

    Pagination: pass ``cursor`` for keyset pagination (returns ``next_cursor``),
    or pass ``offset`` for offset pagination (returns ``offset`` echoed back).
    """
    effective_limit = limit or 20
    effective_sort_by = sort_by or OpportunitySortField.close_date
    effective_sort_order = sort_order or SortOrder.desc

    sort_col = SORT_FIELD_MAP[effective_sort_by]
    msg_count = _message_count_subquery(user_id)
    modjo_calls_count = _modjo_calls_count_subquery()

    stmt = select(Opportunity, msg_count, modjo_calls_count)
    count_stmt = select(func.count(Opportunity.id))

    if user_id is not None:
        stmt = (
            stmt.join(UserOpportunity, UserOpportunity.opportunity_id == Opportunity.id)
            .where(UserOpportunity.user_id == user_id)
        )
        count_stmt = (
            count_stmt.join(UserOpportunity, UserOpportunity.opportunity_id == Opportunity.id)
            .where(UserOpportunity.user_id == user_id)
        )

        if only_mine:
            stmt = stmt.where(UserOpportunity.is_owner.is_(True))
            count_stmt = count_stmt.where(UserOpportunity.is_owner.is_(True))

        if only_discussed:
            stmt = stmt.where(UserOpportunity.conversation_id.isnot(None))
            count_stmt = count_stmt.where(UserOpportunity.conversation_id.isnot(None))

    if only_closed:
        stmt = stmt.where(func.lower(Opportunity.stage).like("%closed%"))
        count_stmt = count_stmt.where(func.lower(Opportunity.stage).like("%closed%"))

    if only_modjo_synced:
        stmt = stmt.where(
            Opportunity.modjo_deal_id.isnot(None),
            Opportunity.modjo_deal_id != "",
            Opportunity.modjo_deal_id != "null",
            Opportunity.modjo_deal_id != "None"
        )
        count_stmt = count_stmt.where(
            Opportunity.modjo_deal_id.isnot(None),
            Opportunity.modjo_deal_id != "",
            Opportunity.modjo_deal_id != "null",
            Opportunity.modjo_deal_id != "None"
        )

    if only_modjo_calls_available:
        calls_sq = (
            select(func.count(Document.id))
            .where(
                Document.opportunity_id == Opportunity.id,
                Document.document_type == 'modjo_summary'
            )
        ).correlate(Opportunity).scalar_subquery()
        stmt = stmt.where(calls_sq > 0)
        count_stmt = count_stmt.where(calls_sq > 0)

    if only_open:
        stmt = stmt.where(~func.lower(Opportunity.stage).like("%closed%"))
        count_stmt = count_stmt.where(~func.lower(Opportunity.stage).like("%closed%"))

    if only_won:
        stmt = stmt.where(func.lower(Opportunity.stage).like("%won%"))
        count_stmt = count_stmt.where(func.lower(Opportunity.stage).like("%won%"))

    if stage:
        stage_pattern = f"%{stage.lower()}%"
        stmt = stmt.where(func.lower(Opportunity.stage).like(stage_pattern))
        count_stmt = count_stmt.where(func.lower(Opportunity.stage).like(stage_pattern))

    if source_mode == "salesforce":
        stmt = stmt.where(Opportunity.source_id.isnot(None))
        count_stmt = count_stmt.where(Opportunity.source_id.isnot(None))
    elif source_mode == "standalone":
        stmt = stmt.where(Opportunity.source_id.is_(None))
        count_stmt = count_stmt.where(Opportunity.source_id.is_(None))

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

    if offset is not None:
        stmt = stmt.offset(offset).limit(effective_limit)

        results = await session.execute(stmt)
        total_result = await session.execute(count_stmt)
        rows = results.all()
        total = total_result.scalar_one()

        data = [_opp_row_to_dict(row[0], row[1] or 0, row[2] or 0) for row in rows]
        has_more = offset + len(data) < total

        return {
            "data": data,
            "offset": offset,
            "limit": effective_limit,
            "has_more": has_more,
            "total": total,
        }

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

    opportunities = [_opp_row_to_dict(row[0], row[1] or 0, row[2] or 0) for row in rows]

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
    user_id: str | None = None,
) -> dict | None:
    """Fetch a single opportunity.

    When ``user_id`` is provided, only opportunities the user is linked to are
    visible. When ``user_id`` is ``None`` (admin view) any opportunity is
    returned.
    """
    msg_count = _message_count_subquery(user_id)
    modjo_calls_count = _modjo_calls_count_subquery()

    stmt = (
        select(Opportunity, OpportunityRawData, msg_count, modjo_calls_count)
        .outerjoin(OpportunityRawData, OpportunityRawData.opportunity_id == Opportunity.id)
        .where(Opportunity.id == opportunity_id)
    )

    if user_id is not None:
        stmt = (
            stmt.join(UserOpportunity, UserOpportunity.opportunity_id == Opportunity.id)
            .where(UserOpportunity.user_id == user_id)
        )

    result = await session.execute(stmt)
    row = result.first()

    if not row:
        return None

    opp, raw, msg_ct, modjo_calls_ct = row
    d = _opp_row_to_dict(opp, msg_ct or 0, modjo_calls_ct or 0)
    d["raw_data"] = raw.raw_data if raw else None
    return d


async def get_opportunity_by_salesforce_id(
    session: AsyncSession,
    salesforce_id: str,
    user_id: str,
) -> dict | None:
    msg_count = _message_count_subquery(user_id)
    modjo_calls_count = _modjo_calls_count_subquery()

    stmt = (
        select(Opportunity, OpportunityRawData, msg_count, modjo_calls_count)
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

    opp, raw, msg_ct, modjo_calls_ct = row
    d = _opp_row_to_dict(opp, msg_ct or 0, modjo_calls_ct or 0)
    d["raw_data"] = raw.raw_data if raw else None
    return d


async def delete_opportunity(
    session: AsyncSession,
    opportunity: Opportunity,
) -> None:
    """Delete an opportunity. Callers are responsible for any authorization
    or business-rule checks (e.g. ownership, salesforce-source)."""
    await session.delete(opportunity)
    logger.info("Deleted opportunity '%s'.", opportunity.id)
