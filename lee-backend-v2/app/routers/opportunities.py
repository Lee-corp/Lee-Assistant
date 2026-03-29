import base64
import json
import logging
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import String, case, func, select
from sqlalchemy.orm import selectinload

from app.core.database import get_db_read_session, get_db_transaction_session
from app.dependencies import get_current_user
from app.models import Conversation, Message, Opportunity, User, UserOpportunity
from app.schemas.opportunity import (
    CreateStandaloneOpportunityDto,
    GetOpportunitiesQuery,
    OpportunityRead,
    OpportunitySortField,
    OpportunityWithMessageCount,
    PaginatedResponse,
    SortOrder,
    UpdateOpportunityDto,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/opportunities", tags=["opportunities"])

# Map sort field enum values to model columns
SORT_FIELD_MAP = {
    OpportunitySortField.close_date: Opportunity.close_date,
    OpportunitySortField.creation_date: Opportunity.creation_date,
    OpportunitySortField.amount: Opportunity.amount,
    OpportunitySortField.name: Opportunity.name,
    OpportunitySortField.stage: Opportunity.stage,
    OpportunitySortField.probability: Opportunity.probability,
}

# Map sort field enum values to the raw column names used in cursor encoding
SORT_FIELD_ATTR_MAP = {
    OpportunitySortField.close_date: "close_date",
    OpportunitySortField.creation_date: "creation_date",
    OpportunitySortField.amount: "amount",
    OpportunitySortField.name: "name",
    OpportunitySortField.stage: "stage",
    OpportunitySortField.probability: "probability"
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


@router.get("", response_model=PaginatedResponse[OpportunityWithMessageCount])
async def list_opportunities(
    cursor: str | None = Query(None),
    limit: int | None = Query(None),
    search: str | None = Query(None),
    only_mine: bool | None = Query(None, alias="onlyMine"),
    only_closed: bool | None = Query(None, alias="onlyClosed"),
    only_open: bool | None = Query(None, alias="onlyOpen"),
    only_won: bool | None = Query(None, alias="onlyWon"),
    only_discussed: bool | None = Query(None, alias="onlyDiscussed"),
    sort_by: OpportunitySortField | None = Query(None, alias="sortBy"),
    sort_order: SortOrder | None = Query(None, alias="sortOrder"),
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]
    effective_limit = limit or 20
    effective_sort_by = sort_by or OpportunitySortField.close_date
    effective_sort_order = sort_order or SortOrder.desc

    sort_col = SORT_FIELD_MAP[effective_sort_by]

    msg_count = _message_count_subquery(user_id)

    # Main query
    stmt = (
        select(Opportunity, msg_count)
        .join(UserOpportunity, UserOpportunity.opportunity_id == Opportunity.id)
        .where(UserOpportunity.user_id == user_id)
    )

    # Count query (same filters, no pagination)
    count_stmt = (
        select(func.count(Opportunity.id))
        .join(UserOpportunity, UserOpportunity.opportunity_id == Opportunity.id)
        .where(UserOpportunity.user_id == user_id)
    )

    # Apply filters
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
            stmt = stmt.where(
                func.lower(Opportunity.name).like(pattern)
                | func.lower(Opportunity.client_name).like(pattern)
                | func.lower(Opportunity.description).like(pattern)
            )
            count_stmt = count_stmt.where(
                func.lower(Opportunity.name).like(pattern)
                | func.lower(Opportunity.client_name).like(pattern)
                | func.lower(Opportunity.description).like(pattern)
            )

    # Sorting
    if effective_sort_order == SortOrder.desc:
        stmt = stmt.order_by(sort_col.desc(), Opportunity.id.asc())
    else:
        stmt = stmt.order_by(sort_col.asc(), Opportunity.id.asc())

    # Cursor-based pagination
    if cursor:
        try:
            decoded = json.loads(base64.b64decode(cursor).decode("utf-8"))
            last_value = decoded["lastValue"]
            last_id = decoded["lastId"]
        except Exception:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid cursor")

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

    async with get_db_read_session() as session:
        results, total_result = await session.execute(stmt), await session.execute(count_stmt)
        rows = results.all()
        total = total_result.scalar_one()

    opportunities = []
    for row in rows:
        opp = row[0]
        msg_ct = row[1] or 0
        opp_dict = {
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
            "creation_date": opp.creation_date,
            "created_at": opp.created_at,
            "updated_at": opp.updated_at,
            "message_count": msg_ct,
        }
        opportunities.append(opp_dict)

    has_more = len(opportunities) > effective_limit
    data = opportunities[:effective_limit] if has_more else opportunities

    next_cursor = None
    if has_more and data:
        last_item = data[-1]
        sort_attr = SORT_FIELD_ATTR_MAP[effective_sort_by]
        last_val = last_item[sort_attr]
        # Serialize datetime to ISO string for JSON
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


@router.post("", response_model=OpportunityRead, status_code=status.HTTP_201_CREATED)
async def create_opportunity(
    dto: CreateStandaloneOpportunityDto,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]

    async with get_db_transaction_session() as session:
        # Verify user exists
        user = await session.get(User, user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

        # Create standalone opportunity (no source_id)
        opportunity = Opportunity(
            name=dto.name,
            description=dto.description or "",
            stage=dto.stage,
            client_name=dto.client_name,
            close_date=dto.close_date,
            amount=dto.amount,
            type=dto.type,
            probability=dto.probability,
            lead_source=dto.lead_source,
            creation_date=datetime.now(),
        )
        session.add(opportunity)
        await session.flush()

        # Create conversation for the user-opportunity pair
        conversation = Conversation(model="gpt-4o-mini")
        session.add(conversation)
        await session.flush()

        # Link user to opportunity as owner
        user_opportunity = UserOpportunity(
            user_id=user_id,
            opportunity_id=opportunity.id,
            is_owner=True,
            is_deleted_from_source=False,
            conversation_id=conversation.id,
        )
        session.add(user_opportunity)

    logger.info("Created standalone opportunity '%s' for user '%s'.", opportunity.id, user_id)
    return opportunity


@router.get("/sf/{salesforce_id}", response_model=OpportunityWithMessageCount)
async def get_by_salesforce_id(
    salesforce_id: str,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]

    msg_count = _message_count_subquery(user_id)

    stmt = (
        select(Opportunity, msg_count)
        .join(UserOpportunity, UserOpportunity.opportunity_id == Opportunity.id)
        .where(
            UserOpportunity.user_id == user_id,
            Opportunity.source_id == salesforce_id,
        )
    )

    async with get_db_read_session() as session:
        result = await session.execute(stmt)
        row = result.first()

    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found")

    opp = row[0]
    msg_ct = row[1] or 0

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
        "creation_date": opp.creation_date,
        "created_at": opp.created_at,
        "updated_at": opp.updated_at,
        "message_count": msg_ct,
    }


@router.get("/{opportunity_id}", response_model=OpportunityWithMessageCount)
async def get_opportunity(
    opportunity_id: str,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]

    msg_count = _message_count_subquery(user_id)

    stmt = (
        select(Opportunity, msg_count)
        .join(UserOpportunity, UserOpportunity.opportunity_id == Opportunity.id)
        .where(
            UserOpportunity.user_id == user_id,
            Opportunity.id == opportunity_id,
        )
    )

    async with get_db_read_session() as session:
        result = await session.execute(stmt)
        row = result.first()

    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found")

    opp = row[0]
    msg_ct = row[1] or 0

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
        "creation_date": opp.creation_date,
        "created_at": opp.created_at,
        "updated_at": opp.updated_at,
        "message_count": msg_ct,
    }


@router.put("/{opportunity_id}", response_model=OpportunityRead)
async def update_opportunity(
    opportunity_id: str,
    dto: UpdateOpportunityDto,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]

    async with get_db_transaction_session() as session:
        # Fetch opportunity with user link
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
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found")

        opp, user_opp = row

        if not user_opp.is_owner:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the owner can update this opportunity")

        if opp.source_id is not None:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot update Salesforce opportunities")

        # Apply only provided fields
        update_data = dto.model_dump(exclude_unset=True)
        for field, value in update_data.items():
            setattr(opp, field, value)

        session.add(opp)

    logger.info("Updated standalone opportunity '%s' by user '%s'.", opportunity_id, user_id)
    return opp


@router.delete("/{opportunity_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_opportunity(
    opportunity_id: str,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]

    async with get_db_transaction_session() as session:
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
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found")

        opp, user_opp = row

        if not user_opp.is_owner:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the owner can delete this opportunity")

        if opp.source_id is not None:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot delete Salesforce opportunities")

        await session.delete(opp)

    logger.info("Deleted standalone opportunity '%s' by user '%s'.", opportunity_id, user_id)
