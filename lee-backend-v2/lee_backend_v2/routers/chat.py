import logging
import uuid
from enum import Enum
from typing import List, Literal

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
import httpx
from openai import AsyncOpenAI
from pydantic import BaseModel
from pydantic_ai import DeferredToolRequests
from pydantic_ai.tools import DeferredToolResults, ToolApproved, ToolDenied
from pydantic_ai.messages import ModelMessage, ToolCallPart, ToolReturnPart
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.core.config import get_settings
from lee_shared.dependencies import get_current_user
from lee_shared.models import Conversation, Message, UserOpportunity
from lee_shared.schemas.message import MessageRead

from lee_backend_v2.services.agent import handle_user_query, PipelineResult, AgentDeps
from lee_backend_v2.services.agent.confirmations import ConfirmationRequest, build_confirmation, handle_pending_deferred_tool_requests
from lee_backend_v2.services.chat_history import (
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
    query: str | None = None
    # mapping of tool_call_id -> approved (true/false)
    decisions: dict[str, bool] | None = None


class ChatTextResponse(BaseModel):
    type: str = "text"
    content: str
    conversation_id: str


class ChatConfirmationResponse(BaseModel):
    type: str = "confirmation"
    confirmation: ConfirmationRequest
    conversation_id: str


ChatResponse = ChatTextResponse | ChatConfirmationResponse


# ------------------------------------------------------------------
# In-memory conversation store for /messages/create_opp
# ------------------------------------------------------------------

class CreateOppMessageType(str, Enum):
    request = "request"
    finish = "finish"


class CreateOppRequest(ChatRequest):
    type: CreateOppMessageType


# keyed by user_id -> conversation_id -> message_history
_opp_sessions: dict[str, dict[str, list[ModelMessage]]] = {}


class TranscribeResponse(BaseModel):
    transcript: str


# ------------------------------------------------------------------
# Endpoints
# ------------------------------------------------------------------

@router.post("/transcribe", response_model=TranscribeResponse)
async def transcribe_audio(
    audio: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
):
    settings = get_settings()
    client = AsyncOpenAI(
        api_key=settings.llm.api_key,
        timeout=httpx.Timeout(60.0, connect=10.0),
    )

    extension = audio.content_type.split("/")[1].split(";")[0] if audio.content_type else "webm"
    audio_bytes = await audio.read()

    transcription = await client.audio.transcriptions.create(
        model="whisper-1",
        file=(f"audio.{extension}", audio_bytes, audio.content_type or "audio/webm"),
    )

    return TranscribeResponse(transcript=transcription.text)


@router.post("/messages/create_opp", response_model=ChatResponse)
async def create_opp_message(
    body: CreateOppRequest,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]
    settings = get_settings()

    user_sessions = _opp_sessions.setdefault(user_id, {})

    # --- finish: clean up and return ---
    if body.type == CreateOppMessageType.finish:
        if body.query is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="'finish' type cannot have a message.",
            )
        # clean up all sessions for user (there should only be one active)
        user_sessions.clear()
        return ChatTextResponse(
            content="Conversation ended.",
            conversation_id="",
        )

    # --- request: start or continue a conversation ---
    if body.type == CreateOppMessageType.request:
        if not body.query and not body.decisions:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="'request' type requires a message or decisions.",
            )

        # Find or create the session (one active session per user)
        if not user_sessions:
            conv_id = str(uuid.uuid4())
            user_sessions[conv_id] = []
        conv_id = next(iter(user_sessions))
        history = user_sessions[conv_id]

        deferred_results = handle_pending_deferred_tool_requests(
            history,
            body.decisions,
        )

        async with get_db_transaction_session() as session:
            deps = AgentDeps(
                session=session,
                settings=settings,
                user_id=user_id,
                can_create=True,
            )
            pipeline_result: PipelineResult = await handle_user_query(
                user_text=body.query,
                message_history=history or None,
                deps=deps,
                deferred_tool_results=deferred_results,
            )

        # store message history for next turn
        if pipeline_result.agent_runs:
            user_sessions[conv_id] = list(
                pipeline_result.agent_runs[-1].result.all_messages()
            )

        output = pipeline_result.output
        if isinstance(output, DeferredToolRequests):
            return ChatConfirmationResponse(
                confirmation=build_confirmation(output),
                conversation_id=conv_id,
            )

        return ChatTextResponse(content=output, conversation_id=conv_id)


@router.get("/messages/{opportunity_id}", response_model=list[MessageRead])
async def get_messages(
    opportunity_id: str,
    skip: int = 0,
    limit: int = 20,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]

    async with get_db_read_session() as session:
        # Find the user-opportunity link to get conversation_id
        stmt = (
            select(UserOpportunity)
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

        if not user_opp.conversation_id:
            return []

        msg_stmt = (
            select(Message)
            .where(Message.conversation_id == user_opp.conversation_id)
            .order_by(Message.created_at.desc())
            .offset(skip)
            .limit(limit)
        )
        msg_result = await session.execute(msg_stmt)
        messages = msg_result.scalars().all()

    role_priority = {"system": 0, "user": 1, "assistant": 2, "error": 3}
    return sorted(messages, key=lambda m: (m.created_at, role_priority.get(m.role, 4)))


@router.post("/messages/{opportunity_id}", response_model=ChatResponse)
async def send_message(
    opportunity_id: str,
    body: ChatRequest,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]
    settings = get_settings()

    if not body.query and not body.decisions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Request requires a 'query' or 'decisions' payload.",
        )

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
                conversation_start_date=datetime.now(timezone.utc).replace(tzinfo=None),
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
            message_history = list(deserialize_message_history(raw_agent_msgs))
            logger.info(
                "Loaded %d message(s) for default_agent history (conv %s)",
                len(message_history), conversation_id,
            )

    # 3.1 Handle possible pending tools
    deferred_results = handle_pending_deferred_tool_requests(
        message_history or [],
        body.decisions,
    )

    # 4. Run the agent pipeline
    async with get_db_read_session() as session:
        deps = AgentDeps(
            session=session,
            settings=settings,
            user_id=user_id,
            opportunity_id=opportunity_id,
            can_create=False,
        )
        pipeline_result: PipelineResult = await handle_user_query(
            user_text=body.query,
            message_history=message_history,
            deps=deps,
            deferred_tool_results=deferred_results,
        )

    # 5. Persist the chat turn (user message + assistant response + agent runs)
    output = pipeline_result.output
    if isinstance(output, DeferredToolRequests):
        # Store the full confirmation payload in the DB message so the
        # frontend can reconstruct the ConfirmationMessage UI on reload.
        confirmation = build_confirmation(output)
        import json as _json
        assistant_text = f"[confirmation_requested:{_json.dumps(confirmation.model_dump())}]"
    else:
        assistant_text = output

    # When the turn is an approval-only resolution (no new user text),
    # persist a sentinel so the conversation log renders something readable.
    persisted_user_text = body.query if body.query else "[confirmation_resolved]"

    async with get_db_transaction_session() as session:
        await persist_chat_turn(
            session,
            conversation_id=conversation_id,
            user_text=persisted_user_text,
            assistant_text=assistant_text,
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

    if isinstance(output, DeferredToolRequests):
        return ChatConfirmationResponse(
            confirmation=build_confirmation(output),
            conversation_id=conversation_id,
        )

    return ChatTextResponse(
        content=output,
        conversation_id=conversation_id,
    )

