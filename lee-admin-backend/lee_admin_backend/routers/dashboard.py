from datetime import date, datetime

from fastapi import APIRouter, Query
from sqlalchemy import cast, Date, distinct, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from lee_shared.core.database import get_db_read_session
from lee_shared.models import AgentRun, Conversation, Message, User, UserOpportunity

from lee_admin_backend.schemas.dashboard import (
    CostByDay,
    CostByModel,
    CostByUser,
    CostDashboardResponse,
    CostSummary,
)

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def _base_agent_run_query():
    """Base select joining agent_run → message → conversation."""
    return (
        select(AgentRun)
        .join(Message, AgentRun.message_id == Message.id)
        .join(Conversation, Message.conversation_id == Conversation.id)
    )


def _apply_date_filters(stmt, date_from: date | None, date_to: date | None):
    if date_from:
        stmt = stmt.where(cast(AgentRun.created_at, Date) >= date_from)
    if date_to:
        stmt = stmt.where(cast(AgentRun.created_at, Date) <= date_to)
    return stmt


@router.get("/costs", response_model=CostDashboardResponse)
async def get_cost_dashboard(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
) -> CostDashboardResponse:
    async with get_db_read_session() as session:
        # --- Summary ---
        summary_stmt = (
            select(
                func.coalesce(func.sum(AgentRun.cost), 0).label("total_cost"),
                func.coalesce(func.sum(AgentRun.total_tokens), 0).label("total_tokens"),
                func.coalesce(func.sum(AgentRun.input_tokens), 0).label("total_input_tokens"),
                func.coalesce(func.sum(AgentRun.output_tokens), 0).label("total_output_tokens"),
                func.count(distinct(Conversation.id)).label("total_conversations"),
                func.count(AgentRun.id).label("total_agent_runs"),
            )
            .select_from(AgentRun)
            .join(Message, AgentRun.message_id == Message.id)
            .join(Conversation, Message.conversation_id == Conversation.id)
        )
        summary_stmt = _apply_date_filters(summary_stmt, date_from, date_to)
        row = (await session.execute(summary_stmt)).one()

        total_cost = float(row.total_cost)
        total_conversations = int(row.total_conversations)
        summary = CostSummary(
            total_cost=total_cost,
            total_tokens=int(row.total_tokens),
            total_input_tokens=int(row.total_input_tokens),
            total_output_tokens=int(row.total_output_tokens),
            total_conversations=total_conversations,
            total_agent_runs=int(row.total_agent_runs),
            avg_cost_per_conversation=total_cost / total_conversations if total_conversations > 0 else 0,
        )

        # --- By Model ---
        model_stmt = (
            select(
                AgentRun.model_name,
                func.coalesce(func.sum(AgentRun.cost), 0).label("total_cost"),
                func.coalesce(func.sum(AgentRun.total_tokens), 0).label("total_tokens"),
                func.count(AgentRun.id).label("agent_run_count"),
            )
            .select_from(AgentRun)
            .join(Message, AgentRun.message_id == Message.id)
            .join(Conversation, Message.conversation_id == Conversation.id)
            .group_by(AgentRun.model_name)
            .order_by(func.sum(AgentRun.cost).desc())
        )
        model_stmt = _apply_date_filters(model_stmt, date_from, date_to)
        model_rows = (await session.execute(model_stmt)).all()
        by_model = [
            CostByModel(
                model_name=r.model_name,
                total_cost=float(r.total_cost),
                total_tokens=int(r.total_tokens),
                agent_run_count=int(r.agent_run_count),
            )
            for r in model_rows
        ]

        # --- Top Users ---
        user_stmt = (
            select(
                User.id.label("user_id"),
                func.concat(User.first_name, " ", User.last_name).label("user_name"),
                func.coalesce(func.sum(AgentRun.cost), 0).label("total_cost"),
                func.coalesce(func.sum(AgentRun.total_tokens), 0).label("total_tokens"),
                func.count(distinct(Conversation.id)).label("conversation_count"),
            )
            .select_from(AgentRun)
            .join(Message, AgentRun.message_id == Message.id)
            .join(Conversation, Message.conversation_id == Conversation.id)
            .join(UserOpportunity, UserOpportunity.conversation_id == Conversation.id)
            .join(User, UserOpportunity.user_id == User.id)
            .group_by(User.id, User.first_name, User.last_name)
            .order_by(func.sum(AgentRun.cost).desc())
            .limit(10)
        )
        user_stmt = _apply_date_filters(user_stmt, date_from, date_to)
        user_rows = (await session.execute(user_stmt)).all()
        top_users = [
            CostByUser(
                user_id=r.user_id,
                user_name=r.user_name or "Unknown",
                total_cost=float(r.total_cost),
                total_tokens=int(r.total_tokens),
                conversation_count=int(r.conversation_count),
            )
            for r in user_rows
        ]

        # --- By Day ---
        day_stmt = (
            select(
                cast(AgentRun.created_at, Date).label("date"),
                func.coalesce(func.sum(AgentRun.cost), 0).label("total_cost"),
                func.coalesce(func.sum(AgentRun.total_tokens), 0).label("total_tokens"),
                func.count(distinct(Conversation.id)).label("conversation_count"),
                func.count(AgentRun.id).label("agent_run_count"),
            )
            .select_from(AgentRun)
            .join(Message, AgentRun.message_id == Message.id)
            .join(Conversation, Message.conversation_id == Conversation.id)
            .group_by(cast(AgentRun.created_at, Date))
            .order_by(cast(AgentRun.created_at, Date).desc())
            .limit(30)
        )
        day_stmt = _apply_date_filters(day_stmt, date_from, date_to)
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

    return CostDashboardResponse(
        summary=summary,
        by_model=by_model,
        top_users=top_users,
        by_day=by_day,
    )
