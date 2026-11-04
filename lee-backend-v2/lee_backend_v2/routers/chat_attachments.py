"""
Chat file attachments router.

Deliberately duplicates the flow of `send_message` in routers/chat.py so the
existing JSON chat endpoint stays untouched. Availability is governed by the
`attachments` integration gate (global admin flag + the user's preference).
"""

import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import Response
from pydantic import BaseModel
from pydantic_ai import DeferredToolRequests
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from lee_shared.core.config import get_settings
from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.dependencies import get_current_user
from lee_shared.models import (
    ChatAttachment,
    Conversation,
    Opportunity,
    User,
    UserOpportunity,
)
from lee_shared.services.integrations import get_enabled_integrations_with_org

from lee_backend_v2.services.agent import handle_user_query, PipelineResult, AgentDeps
from lee_backend_v2.services.agent.confirmations import build_confirmation
from lee_backend_v2.services.chat_history import (
    get_response_agent_messages,
    deserialize_message_history,
)
from lee_backend_v2.services.chat_attachments import (
    build_agent_text,
    extract_text,
    persist_chat_turn_with_attachments,
    validate_files,
)
from lee_backend_v2.services.modjo_sync import get_modjo_sync_service

# Shared with routers/chat.py so deferred confirmations created here can be
# resolved by the existing /messages/{opportunity_id}/resolve endpoint.
from lee_backend_v2.routers.chat import (
    ChatConfirmationResponse,
    ChatResponse,
    ChatTextResponse,
    _chat_deferred,
    _sanitize_history,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/chat", tags=["chat-attachments"])

MAX_HISTORY_MESSAGES = 40  # ~20 turns of (request + response)


# ------------------------------------------------------------------
# Response schemas
# ------------------------------------------------------------------

class ChatAttachmentRead(BaseModel):
    id: str
    message_id: str
    conversation_id: str | None
    filename: str
    mime_type: str | None
    size_bytes: int
    created_at: datetime | None = None

    model_config = {"from_attributes": True}


# ------------------------------------------------------------------
# Helpers
# ------------------------------------------------------------------

async def _ensure_attachments_enabled(user_id: str) -> None:
    """Block attachment access when the user has the integration disabled."""
    async with get_db_read_session() as session:
        enabled, _ = await get_enabled_integrations_with_org(session, user_id)
    if "attachments" not in enabled:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="File attachments are disabled in your settings.",
        )


# ------------------------------------------------------------------
# Endpoints
# ------------------------------------------------------------------

@router.post("/messages/{opportunity_id}/attachments", response_model=ChatResponse)
async def send_message_with_attachments(
    opportunity_id: str,
    query: str = Form(""),
    mode: str = Form("discuss"),
    files: list[UploadFile] = File(...),
    current_user: dict = Depends(get_current_user),
):
    """Send a chat message with file attachments (multipart).

    Duplicates the flow of `send_message` in routers/chat.py, with two
    differences: the agent receives the query enriched with extracted file
    text, while the persisted user message stays the clean query text plus
    `ChatAttachment` rows.
    """
    settings = get_settings()
    user_id = current_user["user_id"]

    query_text = (query or "").strip()
    if not query_text and not files:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Provide a message and/or at least one file.",
        )

    # 0. Validate files and extract text (server-side limits, never trust the client)
    validated = await validate_files(files, settings.chat_attachments)

    attachment_rows: list[dict] = []
    extracted_for_agent: list[dict] = []
    for att in validated:
        text = extract_text(att, settings.chat_attachments.max_extract_chars_per_file)
        attachment_rows.append({
            "filename": att.filename,
            "mime_type": att.mime_type,
            "size_bytes": att.size_bytes,
            "extracted_text": text,
            "data": att.data,
        })
        extracted_for_agent.append({
            "filename": att.filename,
            "size_bytes": att.size_bytes,
            "text": text,
        })

    agent_text = build_agent_text(
        query_text, extracted_for_agent, settings.chat_attachments.max_extract_chars_total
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

    # Per-user integration gate: file attachments may be enabled platform-wide
    # but disabled by this specific user in their settings.
    async with get_db_read_session() as session:
        enabled_integrations, org_id = await get_enabled_integrations_with_org(session, user_id)

    if "attachments" not in enabled_integrations:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="File attachments are disabled in your settings.",
        )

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

        # Trigger Modjo JIT sync only if this opportunity is already linked
        # to a Modjo deal (best-effort, never fails the request)
        try:
            async with get_db_read_session() as session:
                user = (await session.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
                opp = (await session.execute(select(Opportunity).where(Opportunity.id == opportunity_id))).scalar_one_or_none()

            if opp and opp.modjo_deal_id and "modjo" in enabled_integrations:
                logger.info(
                    f"Triggering JIT Modjo sync for new chat on opportunity_id={opportunity_id} "
                    f"(modjo_deal_id={opp.modjo_deal_id})"
                )
                sync_service = get_modjo_sync_service(user.org_id if user else None)
                await sync_service.sync_single_opportunity_jit(opportunity_id, opp.modjo_deal_id)
            else:
                logger.info("Skipping JIT Modjo sync: opportunity has no modjo_deal_id or Modjo is disabled")
        except Exception as e:
            logger.error(f"Failed to run Modjo JIT sync: {e}")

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
    if message_history and len(message_history) > MAX_HISTORY_MESSAGES:
        trimmed = message_history[-MAX_HISTORY_MESSAGES:]
        while trimmed and type(trimmed[0]).__name__ != "ModelRequest":
            trimmed = trimmed[1:]
        logger.info(
            "Trimmed history from %d to %d messages for conv %s",
            len(message_history), len(trimmed), conversation_id,
        )
        message_history = trimmed

    # 4. Run the agent pipeline with the enriched text (attachments included)
    async with get_db_transaction_session() as session:
        deps = AgentDeps(
            session=session,
            settings=settings,
            user_id=user_id,
            opportunity_id=opportunity_id,
            can_create=False,
            todo_mode=(mode == "todo"),
            org_id=org_id,
            enabled_integrations=enabled_integrations,
        )
        pipeline_result: PipelineResult = await handle_user_query(
            user_text=agent_text,
            message_history=message_history,
            deps=deps,
        )

    # 5. Persist the chat turn (clean user text + attachment rows)
    output = pipeline_result.output
    if isinstance(output, DeferredToolRequests):
        confirmation = build_confirmation(output)
        import json as _json
        assistant_text = f"[confirmation_requested:{_json.dumps(confirmation.model_dump())}]"
    else:
        assistant_text = output

    async with get_db_transaction_session() as session:
        await persist_chat_turn_with_attachments(
            session,
            conversation_id=conversation_id,
            user_text=query_text,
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
            attachments=attachment_rows,
            last_response_id=pipeline_result.last_response_id,
        )

    # 6. Return response (same contract as the JSON endpoint)
    if isinstance(output, DeferredToolRequests):
        # Store deferred state for later resolution by the existing endpoint
        _chat_deferred[(user_id, opportunity_id)] = output
        return ChatConfirmationResponse(
            confirmation=build_confirmation(output),
            conversation_id=conversation_id,
        )

    _chat_deferred.pop((user_id, opportunity_id), None)
    return ChatTextResponse(
        content=output,
        conversation_id=conversation_id,
    )


@router.get("/attachments/{opportunity_id}", response_model=list[ChatAttachmentRead])
async def get_conversation_attachments(
    opportunity_id: str,
    current_user: dict = Depends(get_current_user),
):
    """List all attachments for a conversation (joined client-side with messages)."""
    user_id = current_user["user_id"]
    await _ensure_attachments_enabled(user_id)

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

        if not user_opp:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="The current opportunity is not assigned to the current user.",
            )

        if not user_opp.conversation_id:
            return []

        att_stmt = (
            select(ChatAttachment)
            .where(ChatAttachment.conversation_id == user_opp.conversation_id)
            .order_by(ChatAttachment.created_at.asc())
        )
        att_result = await session.execute(att_stmt)
        attachments = att_result.scalars().all()

    return [ChatAttachmentRead.model_validate(a) for a in attachments]


@router.get("/attachments/file/{attachment_id}")
async def download_attachment(
    attachment_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Download the raw bytes of an attachment (ownership-checked)."""
    user_id = current_user["user_id"]
    await _ensure_attachments_enabled(user_id)

    async with get_db_read_session() as session:
        stmt = (
            select(ChatAttachment)
            .join(UserOpportunity, UserOpportunity.conversation_id == ChatAttachment.conversation_id)
            .where(
                ChatAttachment.id == attachment_id,
                UserOpportunity.user_id == user_id,
            )
        )
        result = await session.execute(stmt)
        attachment = result.scalars().first()

    if not attachment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Attachment not found.",
        )

    if not attachment.data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Raw file content is not stored for this attachment.",
        )

    return Response(
        content=attachment.data,
        media_type=attachment.mime_type or "application/octet-stream",
        headers={"Content-Disposition": f'attachment; filename="{attachment.filename}"'},
    )
