import logging

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.database import get_db_read_session, get_db_transaction_session
from app.dependencies import get_current_user
from app.models import Conversation, Message, UserOpportunity
from app.schemas.message import MessageRead
from app.services.agent import handle_user_query, PipelineResult
from app.services.chat_history import (
    get_response_agent_messages,
    persist_chat_turn,
    deserialize_message_history,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/chat", tags=["chat"])


# ------------------------------------------------------------------
# Request / Response schemas
# ------------------------------------------------------------------

class ChatRequest(BaseModel):
    query: str


class ChatResponse(BaseModel):
    content: str
    conversation_id: str


# ------------------------------------------------------------------
# Endpoints
# ------------------------------------------------------------------

@router.get("/messages/{opportunity_id}", response_model=list[MessageRead])
async def get_messages(
    opportunity_id: str,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]

    async with get_db_read_session() as session:
        # Find the user-opportunity link with conversation
        stmt = (
            select(UserOpportunity)
            .options(selectinload(UserOpportunity.conversation).selectinload(Conversation.messages))
            .where(
                UserOpportunity.opportunity_id == opportunity_id,
                UserOpportunity.user_id == user_id,
            )
        )
        result = await session.execute(stmt)
        user_opp = result.scalar_one_or_none()

    if not user_opp:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="The current opportunity is not assigned to the current user.",
        )

    if not user_opp.conversation:
        return []

    messages = sorted(user_opp.conversation.messages, key=lambda m: m.created_at)
    return messages


@router.post("/messages/{opportunity_id}", response_model=ChatResponse)
async def send_message(
    opportunity_id: str,
    body: ChatRequest,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]

    # 1. Find user-opportunity link and load conversation if it exists
    async with get_db_read_session() as session:
        stmt = (
            select(UserOpportunity)
            .options(selectinload(UserOpportunity.conversation))
            .where(
                UserOpportunity.opportunity_id == opportunity_id,
                UserOpportunity.user_id == user_id,
            )
        )
        result = await session.execute(stmt)
        user_opp = result.scalar_one_or_none()

    if not user_opp:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="The current opportunity is not assigned to the current user.",
        )

    conversation_id: str | None = user_opp.conversation_id

    # 2. If no conversation exists, create one and link it to the user-opportunity
    if not conversation_id:
        async with get_db_transaction_session() as session:
            conversation = Conversation(
                model="o4-mini",
                conversation_start_date=datetime.now(timezone.utc),
            )
            session.add(conversation)
            await session.flush()
            conversation_id = conversation.id

            # Link conversation to user-opportunity
            stmt = (
                select(UserOpportunity)
                .where(
                    UserOpportunity.opportunity_id == opportunity_id,
                    UserOpportunity.user_id == user_id,
                )
            )
            result = await session.execute(stmt)
            user_opp_row = result.scalar_one()
            user_opp_row.conversation_id = conversation_id

    # 3. Load message history for multi-turn context
    message_history = None
    async with get_db_read_session() as session:
        raw_agent_msgs = await get_response_agent_messages(session, conversation_id)
        if raw_agent_msgs:
            message_history = deserialize_message_history(raw_agent_msgs)
            logger.info(
                "Loaded %d message(s) for response_agent history (conv %s)",
                len(message_history), conversation_id,
            )

    # 4. Run the agent pipeline
    pipeline_result: PipelineResult = await handle_user_query(
        user_text=body.query,
        message_history=message_history,
    )

    # 5. Persist the chat turn (user message + assistant response + agent runs)
    async with get_db_transaction_session() as session:
        await persist_chat_turn(
            session,
            conversation_id=conversation_id,
            user_text=body.query,
            assistant_text=pipeline_result.output,
            agent_results=[
                {
                    "name": ar.name,
                    "result": ar.result,
                    "model_name": ar.model_name,
                    "duration_ms": ar.duration_ms,
                }
                for ar in pipeline_result.agent_runs
            ],
            last_response_id=pipeline_result.last_response_id,
        )

    return ChatResponse(
        content=pipeline_result.output,
        conversation_id=conversation_id,
    )
