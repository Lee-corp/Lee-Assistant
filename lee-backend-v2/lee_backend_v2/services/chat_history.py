"""
Chat history persistence service.

Saves messages, agent runs, and the full pydantic-ai message log so
users can resume conversations and we can track costs/usage.
"""

import json
import logging
import uuid
from dataclasses import asdict
from decimal import Decimal
from typing import Any, Dict, List, Optional

from pydantic_ai import AgentRunResult, ModelMessage
from pydantic_ai.messages import ModelMessagesTypeAdapter
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from datetime import datetime, timezone

from lee_shared.models import (
    AgentRun,
    AgentRunMessage,
    Conversation,
    Message,
)

logger = logging.getLogger(__name__)


# ------------------------------------------------------------------
# Conversation
# ------------------------------------------------------------------

async def touch_conversation(
    session: AsyncSession,
    conversation_id: str,
    last_response_id: str | None = None,
) -> None:
    """Update last_message_timestamp (and optionally last_response_id) on a conversation."""
    values: dict = {"last_message_timestamp": datetime.now(timezone.utc).replace(tzinfo=None)}
    if last_response_id is not None:
        values["last_response_id"] = last_response_id
    await session.execute(
        update(Conversation)
        .where(Conversation.id == conversation_id)
        .values(**values)
    )


# ------------------------------------------------------------------
# Messages
# ------------------------------------------------------------------

async def _add_chat_message(
    session: AsyncSession,
    *,
    conversation_id: str,
    role: str,
    content: str | None,
) -> Message:
    """Create a Message row and return the ORM instance (for FK chaining)."""
    msg = Message(
        id=str(uuid.uuid4()),
        conversation_id=conversation_id,
        role=role,
        content=content,
    )
    session.add(msg)
    await session.flush()
    return msg


def deserialize_message_history(raw_messages: list[dict]) -> list[ModelMessage]:
    """Convert stored JSON dicts back into pydantic-ai ModelMessage objects."""
    return ModelMessagesTypeAdapter.validate_python(raw_messages)


async def get_conversation_messages(
    session: AsyncSession,
    conversation_id: str,
) -> List[Message]:
    result = await session.execute(
        select(Message)
        .where(Message.conversation_id == conversation_id)
        .order_by(Message.created_at)
    )
    return list(result.scalars().all())


# ------------------------------------------------------------------
# Response agent message history (for multi-turn context)
# ------------------------------------------------------------------

async def get_response_agent_messages(
    session: AsyncSession,
    conversation_id: str,
) -> List[Dict]:
    """
    Load the response_agent's full pydantic-ai message log for a
    conversation, ordered chronologically.

    Returns a list of parsed JSON dicts (one per ModelMessage) that can
    be deserialized back into pydantic-ai ModelMessage objects.
    """
    stmt = (
        select(AgentRunMessage.message_json)
        .join(AgentRun, AgentRunMessage.agent_run_id == AgentRun.id)
        .join(Message, AgentRun.message_id == Message.id)
        .where(
            Message.conversation_id == conversation_id,
            AgentRun.agent_name == "default_agent",
        )
        .order_by(Message.created_at.asc(), AgentRunMessage.seq.asc())
    )
    result = await session.execute(stmt)
    rows = result.scalars().all()
    return [json.loads(row) for row in rows if row]


# ------------------------------------------------------------------
# Agent runs
# ------------------------------------------------------------------

def _safe_cost(result: AgentRunResult) -> Optional[Decimal]:
    """Extract cost from an agent run result, returning None on failure."""
    try:
        price = result.response.cost()
        return price.total_price if price else None
    except Exception:
        return None


async def _save_agent_run(
    session: AsyncSession,
    *,
    message_id: str,
    agent_name: str,
    result: AgentRunResult,
    model_name: str,
    duration_ms: int,
) -> AgentRun:
    """Persist an agent run and its message log."""
    usage = result.usage()

    run = AgentRun(
        id=uuid.uuid4(),
        message_id=uuid.UUID(message_id),
        agent_name=agent_name,
        model_name=model_name,
        output=result.output if isinstance(result.output, str) else str(result.output),
        input_tokens=usage.input_tokens,
        output_tokens=usage.output_tokens,
        total_tokens=usage.total_tokens,
        cost=_safe_cost(result),
        duration_ms=duration_ms,
    )
    session.add(run)
    await session.flush()

    # Save only the newly generated or processed messages in this turn
    for seq, msg in enumerate(result.new_messages()):
        arm = AgentRunMessage(
            id=uuid.uuid4(),
            agent_run_id=run.id,
            kind=msg.kind,
            message_json=json.dumps(asdict(msg), default=str),
            seq=seq,
        )
        session.add(arm)

    await session.flush()
    return run


# ------------------------------------------------------------------
# High-level: persist a full chat turn
# ------------------------------------------------------------------

async def persist_chat_turn(
    session: AsyncSession,
    *,
    conversation_id: str,
    user_text: str | None,
    assistant_text: str,
    agent_results: List[Dict[str, Any]],
    last_response_id: str | None = None,
) -> Message:
    """
    Persist a complete chat turn (user message + assistant response +
    all agent runs).

    `agent_results` is a list of dicts, each with:
      - "name":        str  (e.g. "evidence_agent")
      - "result":      AgentRunResult
      - "model_name":  str
      - "duration_ms": int
    """
    # 1. User message
    await _add_chat_message(
        session,
        conversation_id=conversation_id,
        role="user",
        content=user_text,
    )

    # 2. Assistant message
    assistant_msg = await _add_chat_message(
        session,
        conversation_id=conversation_id,
        role="assistant",
        content=assistant_text,
    )

    # 3. Agent runs linked to the assistant message
    for ar in agent_results:
        await _save_agent_run(
            session,
            message_id=assistant_msg.id,
            agent_name=ar["name"],
            result=ar["result"],
            model_name=ar["model_name"],
            duration_ms=ar["duration_ms"],
        )

    # 4. Update last_message_timestamp (and last_response_id if provided)
    await touch_conversation(session, conversation_id, last_response_id)

    return assistant_msg
