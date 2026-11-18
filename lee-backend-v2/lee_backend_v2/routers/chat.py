import logging
import uuid
from enum import Enum
from typing import Any, cast

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
import httpx
from openai import AsyncOpenAI
from pydantic import BaseModel
from pydantic_ai import DeferredToolRequests
from pydantic_ai.tools import DeferredToolResults, ToolApproved, ToolDenied
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.core.config import get_settings
from lee_shared.dependencies import get_current_user
from lee_shared.models import Conversation, Message, User, Opportunity, UserOpportunity
from lee_shared.schemas.message import EventMessageRead, MessageRead
from lee_shared.services.integrations import get_enabled_integrations_with_org

from lee_backend_v2.services.reminder import get_reminders_after_last_message

from lee_backend_v2.services.modjo_sync import get_modjo_sync_service
from lee_backend_v2.services.email_context.service import sync_email_context

from lee_backend_v2.services.agent import handle_user_query, PipelineResult, AgentDeps
from lee_backend_v2.services.agent.confirmations import ConfirmationRequest, build_confirmation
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
    query: str
    mode: str = "discuss"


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
    resolution = "resolution"
    finish = "finish"


class CreateOppRequest(BaseModel):
    type: CreateOppMessageType
    message: str | None = None
    # For 'resolution' type: mapping of tool_call_id -> approved (true/false)
    decisions: dict[str, bool] | None = None


class _InMemoryConversation:
    """Holds the state for a single in-memory create_opp conversation."""
    def __init__(self) -> None:
        self.message_history: list[Any] = []
        self.last_deferred: DeferredToolRequests | None = None


# keyed by user_id -> conversation_id -> _InMemoryConversation
_opp_sessions: dict[str, dict[str, _InMemoryConversation]] = {}

# In-memory store for deferred tool requests on opportunity chats
# keyed by (user_id, opportunity_id) -> DeferredToolRequests
_chat_deferred: dict[tuple[str, str], DeferredToolRequests] = {}



# this ChatResolutionRequest has been done in order to resolve the pending confirmation in opportunity chat
# it is used in the /messages/create_opp endpoint
# TODO refactor it to be simpler with the used lib
class ChatResolutionRequest(BaseModel):
    """Request body for resolving a pending confirmation in opportunity chat."""
    decisions: dict[str, bool]
    mode: str = "discuss"


def _is_tool_call_part(part: Any) -> bool:
    """Check if a message part is an unresolved ToolCallPart."""
    return getattr(part, 'kind', '') == 'ToolCallPart' or type(part).__name__ == 'ToolCallPart'


def _is_tool_return_part(part: Any) -> bool:
    """Check if a message part is a ToolReturnPart."""
    return getattr(part, 'kind', '') == 'ToolReturnPart' or type(part).__name__ == 'ToolReturnPart'


def _sanitize_history(history: list[Any], keep_last_unresolved: bool = False) -> list[Any]:
    """
    Scan the FULL message history and remove any assistant messages whose
    ToolCallParts were never followed by a tool-return. This handles cases
    where a deferred confirmation was ignored across multiple subsequent turns.

    For each unresolved tool call we also remove the preceding ModelRequest
    (the user message that triggered it) to keep the history internally consistent.
    """
    if not history:
        return history

    clean: list[Any] = []
    i = 0
    while i < len(history):
        msg = history[i]
        parts = getattr(msg, 'parts', [])
        has_tool_call = any(_is_tool_call_part(p) for p in parts)

        if has_tool_call:
            # Resolved = next message contains tool returns
            if i + 1 < len(history):
                next_parts = getattr(history[i + 1], 'parts', [])
                has_tool_return = any(_is_tool_return_part(p) for p in next_parts)
                if has_tool_return:
                    clean.append(msg)  # OK — tool was responded to
                    i += 1
                    continue
            
            # If this is the very last message in the history, and we want to keep it
            if keep_last_unresolved and i == len(history) - 1:
                clean.append(msg)
                i += 1
                continue

            # Unresolved — drop this message and its preceding ModelRequest
            logger.info("Sanitizing unresolved ToolCallPart at history index %d", i)
            if clean and type(clean[-1]).__name__ == 'ModelRequest':
                clean.pop()
            i += 1
            continue

        clean.append(msg)
        i += 1

    return clean


# TODO: Refactor to use the same function as for Create Opportunity
@router.post("/messages/{opportunity_id}/resolve", response_model=ChatResponse)
async def resolve_confirmation(
    opportunity_id: str,
    body: ChatResolutionRequest,
    current_user: dict = Depends(get_current_user),
):
    """Resolve a pending deferred tool confirmation for an opportunity chat."""
    user_id = current_user["user_id"]
    settings = get_settings()

    deferred_key = (user_id, opportunity_id)
    deferred = _chat_deferred.get(deferred_key)

    # ── Find the conversation ──────────────────────────────────────────────
    async with get_db_read_session() as session:
        stmt = (
            select(UserOpportunity)
            .where(
                UserOpportunity.opportunity_id == opportunity_id,
                UserOpportunity.user_id == user_id,
            )
        )
        result = await session.execute(stmt)
        user_opp = result.scalar_one_or_none()

    if not user_opp or not user_opp.conversation_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active conversation found.",
        )

    conversation_id = user_opp.conversation_id

    # ── Reconstruct tool_call_ids from DB if in-memory state was lost ──────
    # The DB message stores [confirmation_requested:{...json}].
    if deferred is None:
        db_tool_call_ids: list[str] = []
        async with get_db_read_session() as session:
            stmt2 = (
                select(Message.content)
                .where(
                    Message.conversation_id == conversation_id,
                    Message.role == "assistant",
                )
                .order_by(Message.created_at.desc())
                .limit(10)
            )
            rows = (await session.execute(stmt2)).scalars().all()
            for content in rows:
                if content and content.startswith("[confirmation_requested:{"):
                    try:
                        import json as _json
                        payload = _json.loads(content[len("[confirmation_requested:"):].rstrip("]"))
                        db_tool_call_ids = [opt["tool_call_id"] for opt in payload.get("options", [])]
                    except Exception:
                        pass
                    if db_tool_call_ids:
                        break

        # Fall back to the keys in the decisions payload
        if not db_tool_call_ids:
            db_tool_call_ids = list(body.decisions.keys())

        if not db_tool_call_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No pending confirmation found. Please restart the conversation.",
            )

        provided_ids = set(body.decisions.keys())
        if provided_ids != set(db_tool_call_ids):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Decision keys don't match pending tool calls. Expected: {sorted(db_tool_call_ids)}",
            )
    else:
        pending_ids = {call.tool_call_id for call in deferred.approvals}
        provided_ids = set(body.decisions.keys())
        if pending_ids != provided_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Decisions must cover all pending tool calls. Expected: {sorted(pending_ids)}, got: {sorted(provided_ids)}",
            )

    deferred_results = DeferredToolResults(approvals=body.decisions)

    # ── Load message history ───────────────────────────────────────────────
    message_history: list | None = None
    async with get_db_read_session() as session:
        enabled_integrations, org_id = await get_enabled_integrations_with_org(session, user_id)
        raw_agent_msgs = await get_response_agent_messages(session, conversation_id)
        if raw_agent_msgs:
            message_history = list(deserialize_message_history(raw_agent_msgs))

    if message_history:
        message_history = _sanitize_history(message_history, keep_last_unresolved=True)

    # ── Cap history to avoid TPM limits ───────────────────────────────────
    # IMPORTANT: Do NOT remove the trailing ToolCallPart here.
    # pydantic-ai requires it in history when calling with deferred_tool_results.
    MAX_HISTORY_MESSAGES = 40
    if message_history and len(message_history) > MAX_HISTORY_MESSAGES:
        # Always keep the last message (the ToolCallPart) then take the window before it
        last_msg = message_history[-1]
        window = message_history[-(MAX_HISTORY_MESSAGES):-1]
        # Trim to a ModelRequest boundary
        while window and type(window[0]).__name__ != "ModelRequest":
            window = window[1:]
        message_history = window + [last_msg]
        logger.info("Capped resolve history to %d messages for conv %s", len(message_history), conversation_id)


    # ── Run the agent pipeline with deferred results ───────────────────────
    all_rejected = all(approved is False for approved in body.decisions.values())

    async with get_db_transaction_session() as session:
        deps = AgentDeps(
            session=session,
            settings=settings,
            user_id=user_id,
            opportunity_id=opportunity_id,
            can_create=False,
            todo_mode=(body.mode == "todo"),
            org_id=org_id,
            enabled_integrations=enabled_integrations,
        )
        pipeline_result: PipelineResult = await handle_user_query(
            user_text="",
            message_history=message_history,
            deps=deps,
            deferred_tool_results=deferred_results,
        )

    # ── Persist the result ─────────────────────────────────────────────────
    output = pipeline_result.output
    
    # If all were rejected and the agent tries to re-propose them, we suppress it
    if all_rejected and isinstance(output, DeferredToolRequests):
        assistant_text = "Understood, the action has been cancelled."
        # Update output so we return text to frontend
        output = assistant_text
    elif isinstance(output, DeferredToolRequests):
        next_confirmation = build_confirmation(output)
        import json as _json2
        assistant_text = f"[confirmation_requested:{_json2.dumps(next_confirmation.model_dump())}]"
    else:
        assistant_text = output

    async with get_db_transaction_session() as session:
        await persist_chat_turn(
            session,
            conversation_id=conversation_id,
            user_text="[confirmation_resolved]",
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

    # ── Return response ────────────────────────────────────────────────────
    if isinstance(output, DeferredToolRequests):
        _chat_deferred[deferred_key] = output
        return ChatConfirmationResponse(
            confirmation=build_confirmation(output),
            conversation_id=conversation_id,
        )

    _chat_deferred.pop(deferred_key, None)
    return ChatTextResponse(
        content=output,
        conversation_id=conversation_id,
    )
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
        if body.message is not None:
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
        if not body.message:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="'request' type requires a message.",
            )

        # Find or create the session (one active session per user)
        if not user_sessions:
            conv_id = str(uuid.uuid4())
            user_sessions[conv_id] = _InMemoryConversation()
        conv_id = next(iter(user_sessions))
        session_data = user_sessions[conv_id]

        async with get_db_read_session() as session:
            enabled_integrations, org_id = await get_enabled_integrations_with_org(session, user_id)

        async with get_db_transaction_session() as session:
            deps = AgentDeps(
                session=session,
                settings=settings,
                user_id=user_id,
                can_create=True,
                org_id=org_id,
                enabled_integrations=enabled_integrations,
            )
            pipeline_result: PipelineResult = await handle_user_query(
                user_text=body.message,
                message_history=session_data.message_history or None,
                deps=deps,
            )

        # store message history for next turn
        if pipeline_result.agent_runs:
            session_data.message_history = list(
                pipeline_result.agent_runs[-1].result.all_messages()
            )

        output = pipeline_result.output
        if isinstance(output, DeferredToolRequests):
            session_data.last_deferred = output
            return ChatConfirmationResponse(
                confirmation=build_confirmation(output),
                conversation_id=conv_id,
            )

        session_data.last_deferred = None
        return ChatTextResponse(content=output, conversation_id=conv_id)

    # --- resolution: per-option approve/reject for deferred tool requests ---
    if body.type == CreateOppMessageType.resolution:
        if not user_sessions:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No active conversation. Send a 'request' first.",
            )

        conv_id = next(iter(user_sessions))
        session_data = user_sessions[conv_id]

        if session_data.last_deferred is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No pending confirmation to resolve.",
            )

        if not body.decisions:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="'resolution' type requires a 'decisions' mapping of tool_call_id -> bool.",
            )

        deferred = session_data.last_deferred
        pending_ids = {call.tool_call_id for call in deferred.approvals}
        provided_ids = set(body.decisions.keys())

        if pending_ids != provided_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Decisions must cover all pending tool calls. Expected: {sorted(pending_ids)}, got: {sorted(provided_ids)}",
            )

        deferred_results = DeferredToolResults(
            approvals=cast(dict[str, bool | ToolApproved | ToolDenied], body.decisions),
        )

        async with get_db_read_session() as session:
            enabled_integrations, org_id = await get_enabled_integrations_with_org(session, user_id)

        async with get_db_transaction_session() as session:
            deps = AgentDeps(
                session=session,
                settings=settings,
                user_id=user_id,
                can_create=True,
                org_id=org_id,
                enabled_integrations=enabled_integrations,
            )
            pipeline_result = await handle_user_query(
                user_text=body.message or "",
                message_history=session_data.message_history or None,
                deps=deps,
                deferred_tool_results=deferred_results,
            )

        # update message history
        if pipeline_result.agent_runs:
            session_data.message_history = list(
                pipeline_result.agent_runs[-1].result.all_messages()
            )
        session_data.last_deferred = None

        output = pipeline_result.output
        if isinstance(output, DeferredToolRequests):
            session_data.last_deferred = output
            return ChatConfirmationResponse(
                confirmation=build_confirmation(output),
                conversation_id=conv_id,
            )

        return ChatTextResponse(content=output, conversation_id=conv_id)


@router.get("/messages/{opportunity_id}", response_model=list[MessageRead | EventMessageRead])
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

        # Fetch reminders created/updated after the last message
        event_messages: list[EventMessageRead] = []
        reminders = await get_reminders_after_last_message(
            session, user_id, opportunity_id
        )
        for reminder in reminders:
            event_messages.append(
                EventMessageRead(
                    id=f"event-{reminder.id}",
                    content=f"Todo: {reminder.title}",
                    conversation_id=user_opp.conversation_id,
                    created_at=reminder.updated_at,
                    reminder_title=reminder.title,
                    reminder_description=reminder.description,
                    reminder_date=reminder.reminder_date,
                    dismissed_at=reminder.updated_at if reminder.is_dismissed else None,
                )
            )

    role_priority = {"event": 0, "system": 1, "user": 2, "assistant": 3, "error": 4}
    result_list: list[MessageRead | EventMessageRead] = list(messages)
    if event_messages and skip == 0:
        result_list.extend(event_messages)
    return sorted(result_list, key=lambda m: (m.created_at, role_priority.get(m.role, 5)))


@router.post("/messages/{opportunity_id}", response_model=ChatResponse)
async def send_message(
    opportunity_id: str,
    body: ChatRequest,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]
    settings = get_settings()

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

        enabled_integrations, org_id = await get_enabled_integrations_with_org(session, user_id)

    conversation_id: str | None = user_opp.conversation_id

    # 2. If no conversation exists, create one and link it to the user-opportunity
    if not conversation_id:
        async with get_db_transaction_session() as session:
            conversation = Conversation(
                model="gpt-6-luna",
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

        # Trigger Modjo JIT sync only if this opportunity is already linked to a Modjo deal
        try:
            async with get_db_read_session() as session:
                user = (await session.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
                opp = (await session.execute(select(Opportunity).where(Opportunity.id == opportunity_id))).scalar_one_or_none()

            if opp and opp.modjo_deal_id and "modjo" in enabled_integrations:
                logger.info(f"Triggering JIT Modjo sync for new chat on opportunity_id={opportunity_id} (modjo_deal_id={opp.modjo_deal_id})")
                sync_service = get_modjo_sync_service(user.org_id if user else None)
                await sync_service.sync_single_opportunity_jit(opportunity_id, opp.modjo_deal_id)
            else:
                logger.info(f"Skipping JIT Modjo sync: opportunity has no modjo_deal_id or Modjo is disabled")
        except Exception as e:
            logger.error(f"Failed to run Modjo JIT sync: {e}")

        # Load the latest emails with the opportunity contact (Salesforce first,
        # Gmail as fallback). Non-fatal: the chat must work even if this fails.
        if "email" in enabled_integrations:
            try:
                await sync_email_context(user_id, opportunity_id)
            except Exception as e:
                logger.error(f"Failed to run email context sync: {e}", exc_info=True)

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

    # 3b. Sanitize history — remove ALL unresolved tool call sequences.
    #     Scanning the full history (not just the tail) handles the case where
    #     a user ignored a confirmation several turns ago.
    deferred_key = (user_id, opportunity_id)
    _chat_deferred.pop(deferred_key, None)
    if message_history:
        before = len(message_history)
        message_history = _sanitize_history(message_history)
        if len(message_history) < before:
            logger.info(
                "Sanitized %d unresolved tool-call messages from history (conv %s)",
                before - len(message_history), conversation_id,
            )

    # 3c. Cap history to the last MAX_HISTORY_MESSAGES to avoid TPM limits.
    #     Always trim to a ModelRequest boundary so the sequence stays valid.
    MAX_HISTORY_MESSAGES = 40  # ~20 turns of (request + response)
    if message_history and len(message_history) > MAX_HISTORY_MESSAGES:
        trimmed = message_history[-MAX_HISTORY_MESSAGES:]
        # Ensure we start on a ModelRequest (not mid-response)
        while trimmed and type(trimmed[0]).__name__ != "ModelRequest":
            trimmed = trimmed[1:]
        logger.info(
            "Trimmed history from %d to %d messages for conv %s",
            len(message_history), len(trimmed), conversation_id,
        )
        message_history = trimmed

    # 4. Run the agent pipeline
    async with get_db_transaction_session() as session:
        deps = AgentDeps(
            session=session,
            settings=settings,
            user_id=user_id,
            opportunity_id=opportunity_id,
            can_create=False,
            todo_mode=(body.mode == "todo"),
            org_id=org_id,
            enabled_integrations=enabled_integrations,
        )
        pipeline_result: PipelineResult = await handle_user_query(
            user_text=body.query,
            message_history=message_history,
            deps=deps,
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

    async with get_db_transaction_session() as session:
        await persist_chat_turn(
            session,
            conversation_id=conversation_id,
            user_text=body.query,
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
        # Store deferred state for later resolution
        _chat_deferred[(user_id, opportunity_id)] = output
        return ChatConfirmationResponse(
            confirmation=build_confirmation(output),
            conversation_id=conversation_id,
        )

    # Clear any stale deferred state
    _chat_deferred.pop((user_id, opportunity_id), None)
    return ChatTextResponse(
        content=output,
        conversation_id=conversation_id,
    )

