from datetime import date

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import Date, cast, distinct, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.models import AgentRun, Conversation, Message, User, UserOpportunity

from lee_admin_backend.schemas.common import AdminListResponse
from lee_admin_backend.schemas.dashboard import CostByDay
from lee_admin_backend.schemas.users import (
    AdminUserRead,
    AdminUserUpdate,
    UserStatsResponse,
    UserStatsSummary,
)
from lee_admin_backend.services.user_stats import (
    conversation_count_subquery,
    total_cost_subquery,
)

router = APIRouter(prefix="/users", tags=["users"])


def _row_to_admin_user(user: User, conversation_count: int, total_cost: float) -> AdminUserRead:
    return AdminUserRead(
        id=user.id,
        first_name=user.first_name,
        last_name=user.last_name,
        organization_website=user.organization_website,
        sf_instance_url=user.sf_instance_url,
        created_at=user.created_at,
        updated_at=user.updated_at,
        conversation_count=int(conversation_count or 0),
        total_cost=float(total_cost or 0),
    )


@router.get("", response_model=AdminListResponse[AdminUserRead])
async def list_users(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    search: str | None = Query(None),
) -> AdminListResponse[AdminUserRead]:
    async with get_db_read_session() as session:
        conv_count = conversation_count_subquery()
        total_cost = total_cost_subquery()

        stmt = select(User, conv_count, total_cost)
        count_stmt = select(func.count(User.id))

        if search:
            pattern = f"%{search.lower()}%"
            filter_ = (
                func.lower(User.first_name).like(pattern)
                | func.lower(User.last_name).like(pattern)
                | func.lower(User.organization_website).like(pattern)
            )
            stmt = stmt.where(filter_)
            count_stmt = count_stmt.where(filter_)

        total = (await session.execute(count_stmt)).scalar_one()
        rows = (
            await session.execute(
                stmt.order_by(User.created_at.desc()).offset(offset).limit(limit)
            )
        ).all()

    return AdminListResponse(
        data=[_row_to_admin_user(u, cc, tc) for (u, cc, tc) in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{user_id}", response_model=AdminUserRead)
async def get_user(user_id: str) -> AdminUserRead:
    async with get_db_read_session() as session:
        row = (
            await session.execute(
                select(
                    User,
                    conversation_count_subquery(),
                    total_cost_subquery(),
                ).where(User.id == user_id)
            )
        ).one_or_none()

    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    user, cc, tc = row
    return _row_to_admin_user(user, cc, tc)


@router.put("/{user_id}", response_model=AdminUserRead)
async def update_user(user_id: str, body: AdminUserUpdate) -> AdminUserRead:
    async with get_db_transaction_session() as session:
        user = (
            await session.execute(select(User).where(User.id == user_id))
        ).scalar_one_or_none()

        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

        for field, value in body.model_dump(exclude_unset=True).items():
            setattr(user, field, value)

        session.add(user)
        await session.flush()
        await session.refresh(user)

        return await _fetch_user_with_stats(session, user.id)


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(user_id: str) -> None:
    async with get_db_transaction_session() as session:
        user = (
            await session.execute(select(User).where(User.id == user_id))
        ).scalar_one_or_none()

        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

        await session.delete(user)


async def _fetch_user_with_stats(session: AsyncSession, user_id: str) -> AdminUserRead:
    row = (
        await session.execute(
            select(
                User,
                conversation_count_subquery(),
                total_cost_subquery(),
            ).where(User.id == user_id)
        )
    ).one()
    user, cc, tc = row
    return _row_to_admin_user(user, cc, tc)


@router.get("/{user_id}/stats", response_model=UserStatsResponse)
async def get_user_stats(
    user_id: str,
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
) -> UserStatsResponse:
    async with get_db_read_session() as session:
        user_exists = (
            await session.execute(select(User.id).where(User.id == user_id))
        ).scalar_one_or_none()
        if not user_exists:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

        # --- Summary: aggregates over this user's conversations ---
        summary_stmt = (
            select(
                func.count(distinct(Conversation.id)).label("conversation_count"),
                func.count(distinct(Message.id)).label("message_count"),
                func.coalesce(func.sum(AgentRun.cost), 0).label("total_cost"),
                func.coalesce(func.sum(AgentRun.total_tokens), 0).label("total_tokens"),
                func.count(AgentRun.id).label("total_agent_runs"),
            )
            .select_from(UserOpportunity)
            .join(Conversation, Conversation.id == UserOpportunity.conversation_id)
            .join(Message, Message.conversation_id == Conversation.id)
            .outerjoin(AgentRun, AgentRun.message_id == Message.id)
            .where(UserOpportunity.user_id == user_id)
        )
        if date_from:
            summary_stmt = summary_stmt.where(cast(AgentRun.created_at, Date) >= date_from)
        if date_to:
            summary_stmt = summary_stmt.where(cast(AgentRun.created_at, Date) <= date_to)

        row = (await session.execute(summary_stmt)).one()
        total_cost = float(row.total_cost)
        conversation_count = int(row.conversation_count)
        summary = UserStatsSummary(
            conversation_count=conversation_count,
            message_count=int(row.message_count),
            total_cost=total_cost,
            total_tokens=int(row.total_tokens),
            total_agent_runs=int(row.total_agent_runs),
            avg_cost_per_conversation=total_cost / conversation_count if conversation_count > 0 else 0.0,
        )

        # --- By day ---
        day_stmt = (
            select(
                cast(AgentRun.created_at, Date).label("date"),
                func.coalesce(func.sum(AgentRun.cost), 0).label("total_cost"),
                func.coalesce(func.sum(AgentRun.total_tokens), 0).label("total_tokens"),
                func.count(distinct(Conversation.id)).label("conversation_count"),
                func.count(AgentRun.id).label("agent_run_count"),
            )
            .select_from(AgentRun)
            .join(Message, Message.id == AgentRun.message_id)
            .join(Conversation, Conversation.id == Message.conversation_id)
            .join(UserOpportunity, UserOpportunity.conversation_id == Conversation.id)
            .where(UserOpportunity.user_id == user_id)
            .group_by(cast(AgentRun.created_at, Date))
            .order_by(cast(AgentRun.created_at, Date).desc())
            .limit(60)
        )
        if date_from:
            day_stmt = day_stmt.where(cast(AgentRun.created_at, Date) >= date_from)
        if date_to:
            day_stmt = day_stmt.where(cast(AgentRun.created_at, Date) <= date_to)

        day_rows = (await session.execute(day_stmt)).all()
        by_day = [
            CostByDay(
                date=r.date,
                total_cost=float(r.total_cost),
                total_tokens=int(r.total_tokens),
                conversation_count=int(r.conversation_count),
                agent_run_count=int(r.agent_run_count),
            )
            for r in day_rows
        ]

    return UserStatsResponse(summary=summary, by_day=by_day)
