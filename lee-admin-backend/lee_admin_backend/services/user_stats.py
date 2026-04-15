"""Helpers for building user-scoped stats (conversation count, total cost)."""

from sqlalchemy import distinct, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from lee_shared.models import AgentRun, Conversation, Message, User, UserOpportunity


def conversation_count_subquery():
    """Correlated scalar subquery: count a User's conversations that have >=1 message."""
    return (
        select(func.count(distinct(Conversation.id)))
        .select_from(UserOpportunity)
        .join(Conversation, Conversation.id == UserOpportunity.conversation_id)
        .join(Message, Message.conversation_id == Conversation.id)
        .where(UserOpportunity.user_id == User.id)
        .correlate(User)
        .scalar_subquery()
        .label("conversation_count")
    )


def total_cost_subquery():
    """Correlated scalar subquery: total AgentRun cost across a User's conversations."""
    return (
        select(func.coalesce(func.sum(AgentRun.cost), 0))
        .select_from(AgentRun)
        .join(Message, Message.id == AgentRun.message_id)
        .join(UserOpportunity, UserOpportunity.conversation_id == Message.conversation_id)
        .where(UserOpportunity.user_id == User.id)
        .correlate(User)
        .scalar_subquery()
        .label("total_cost")
    )


async def fetch_stats_for_user_ids(
    session: AsyncSession, user_ids: list[str]
) -> dict[str, tuple[int, float]]:
    """Return a mapping of user_id -> (conversation_count, total_cost)."""
    if not user_ids:
        return {}
    stmt = (
        select(User.id, conversation_count_subquery(), total_cost_subquery())
        .where(User.id.in_(user_ids))
    )
    rows = (await session.execute(stmt)).all()
    return {
        user_id: (int(cc or 0), float(tc or 0))
        for (user_id, cc, tc) in rows
    }
