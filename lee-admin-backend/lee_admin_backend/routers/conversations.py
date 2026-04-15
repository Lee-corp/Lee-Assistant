from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.models import AgentRun, AgentRunMessage, Conversation, Message
from lee_shared.schemas.message import MessageRead

from lee_admin_backend.schemas.agent_runs import AdminAgentRunMessageRead, AdminAgentRunRead
from lee_admin_backend.schemas.common import AdminListResponse
from lee_admin_backend.schemas.conversations import (
    AdminConversationDetail,
    AdminConversationRead,
    AdminMessageWithRuns,
)

router = APIRouter(prefix="/conversations", tags=["conversations"])


@router.get("", response_model=AdminListResponse[AdminConversationRead])
async def list_conversations(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    model: str | None = Query(None),
) -> AdminListResponse[AdminConversationRead]:
    async with get_db_read_session() as session:
        msg_count = (
            select(func.count(Message.id))
            .where(Message.conversation_id == Conversation.id)
            .correlate(Conversation)
            .scalar_subquery()
            .label("message_count")
        )

        stmt = select(Conversation, msg_count)
        count_stmt = select(func.count(Conversation.id))

        if model:
            stmt = stmt.where(Conversation.model == model)
            count_stmt = count_stmt.where(Conversation.model == model)

        total = (await session.execute(count_stmt)).scalar_one()
        rows = (
            await session.execute(
                stmt.order_by(Conversation.created_at.desc()).offset(offset).limit(limit)
            )
        ).all()

    data: list[AdminConversationRead] = []
    for conv, msg_ct in rows:
        data.append(
            AdminConversationRead(
                id=conv.id,
                model=conv.model,
                conversation_start_date=conv.conversation_start_date,
                last_response_id=conv.last_response_id,
                last_message_timestamp=conv.last_message_timestamp,
                created_at=conv.created_at,
                message_count=msg_ct or 0,
            )
        )

    return AdminListResponse(
        data=data,
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{conversation_id}", response_model=AdminConversationDetail)
async def get_conversation(conversation_id: str) -> AdminConversationDetail:
    async with get_db_read_session() as session:
        conv = (
            await session.execute(
                select(Conversation)
                .options(selectinload(Conversation.messages))
                .where(Conversation.id == conversation_id)
            )
        ).scalar_one_or_none()

        if not conv:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")

        sorted_messages = sorted(conv.messages, key=lambda m: m.created_at)

        # Load agent runs for all messages in this conversation
        message_ids = [m.id for m in sorted_messages]
        agent_runs_by_message: dict[str, list[AdminAgentRunRead]] = {}

        if message_ids:
            runs = (
                await session.execute(
                    select(AgentRun).where(AgentRun.message_id.in_(message_ids))
                )
            ).scalars().all()

            for run in runs:
                mid = str(run.message_id)
                if mid not in agent_runs_by_message:
                    agent_runs_by_message[mid] = []
                agent_runs_by_message[mid].append(AdminAgentRunRead.model_validate(run))

    messages_with_runs: list[AdminMessageWithRuns] = []
    for m in sorted_messages:
        messages_with_runs.append(
            AdminMessageWithRuns(
                id=m.id,
                role=m.role,
                content=m.content,
                conversation_id=m.conversation_id,
                created_at=m.created_at,
                agent_runs=agent_runs_by_message.get(m.id, []),
            )
        )

    return AdminConversationDetail(
        id=conv.id,
        model=conv.model,
        conversation_start_date=conv.conversation_start_date,
        last_response_id=conv.last_response_id,
        last_message_timestamp=conv.last_message_timestamp,
        created_at=conv.created_at,
        messages=messages_with_runs,
    )


@router.get(
    "/{conversation_id}/agent-runs/{run_id}/messages",
    response_model=list[AdminAgentRunMessageRead],
)
async def get_agent_run_messages(
    conversation_id: str, run_id: str
) -> list[AdminAgentRunMessageRead]:
    async with get_db_read_session() as session:
        # Verify conversation exists
        conv = (
            await session.execute(
                select(Conversation).where(Conversation.id == conversation_id)
            )
        ).scalar_one_or_none()

        if not conv:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")

        messages = (
            await session.execute(
                select(AgentRunMessage)
                .where(AgentRunMessage.agent_run_id == run_id)
                .order_by(AgentRunMessage.seq)
            )
        ).scalars().all()

    return [AdminAgentRunMessageRead.model_validate(m) for m in messages]


@router.get("/{conversation_id}/messages", response_model=list[MessageRead])
async def list_conversation_messages(conversation_id: str) -> list[MessageRead]:
    async with get_db_read_session() as session:
        conv = (
            await session.execute(
                select(Conversation).where(Conversation.id == conversation_id)
            )
        ).scalar_one_or_none()

        if not conv:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")

        messages = (
            await session.execute(
                select(Message)
                .where(Message.conversation_id == conversation_id)
                .order_by(Message.created_at)
            )
        ).scalars().all()

    return [MessageRead.model_validate(m) for m in messages]


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conversation(conversation_id: str) -> None:
    async with get_db_transaction_session() as session:
        conv = (
            await session.execute(
                select(Conversation).where(Conversation.id == conversation_id)
            )
        ).scalar_one_or_none()

        if not conv:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")

        await session.delete(conv)
