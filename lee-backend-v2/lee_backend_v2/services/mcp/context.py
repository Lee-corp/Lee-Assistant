"""Read/write layer that backs the MCP server tools.

Every function resolves the caller's Lee ``user_id`` and verifies that the
requested opportunity is linked to that user via ``UserOpportunity`` (the same
ownership check used by ``GET /chat/messages/{opportunity_id}``). This module is
deliberately free of any MCP/FastMCP imports so it can be unit-tested in
isolation and reused elsewhere.
"""

from __future__ import annotations

import re
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from lee_shared.models import (
    Document,
    Message,
    Opportunity,
    UserOpportunity,
)

# Assistant turns that only carry an internal confirmation payload are replaced
# with a short, human-readable placeholder instead of leaking tool-call JSON.
_CONFIRMATION_REQUESTED_RE = re.compile(r"^\[confirmation_requested:.*\]$", re.DOTALL)
_CONFIRMATION_RESOLVED = "[confirmation_resolved]"

# Document types an external MCP client is allowed to write back into Lee.
ALLOWED_MCP_DOCUMENT_TYPES = frozenset({"mcp_export"})

# The MEDDIC analysis is a free-text field that can be large; cap it so it does
# not bypass the context-size guards applied to transcript/documents.
MAX_MEDDIC_ANALYSIS_CHARS = 8_000


def _escape_like(term: str) -> str:
    """Escape LIKE/ILIKE wildcards so a search term is treated literally."""
    return (
        term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    )


class McpError(Exception):
    """Base class for MCP context errors."""


class OpportunityAccessError(McpError):
    """Raised when the opportunity is not linked to the requesting user.

    Also used when the opportunity does not exist at all, so callers cannot
    distinguish "someone else's opportunity" from "no such opportunity".
    """

    def __init__(self, opportunity_id: str):
        self.opportunity_id = opportunity_id
        super().__init__(
            f"Opportunity '{opportunity_id}' is not accessible for this user."
        )


def sanitize_message_content(content: str | None) -> str:
    """Return a transcript-safe version of a stored message body.

    Strips the internal confirmation markers the chat backend uses to persist
    deferred tool requests so external clients only ever see user-facing text.
    """
    if not content:
        return ""
    if content == _CONFIRMATION_RESOLVED:
        return "(confirmation resolved)"
    if _CONFIRMATION_REQUESTED_RE.match(content):
        return "(confirmation requested)"
    return content


def truncate(text: str, max_chars: int) -> str:
    if max_chars <= 0 or len(text) <= max_chars:
        return text
    return text[: max_chars - 1] + "…"


def _opportunity_to_dict(opp: Opportunity) -> dict[str, Any]:
    return {
        "id": opp.id,
        "name": opp.name,
        "description": opp.description,
        "stage": opp.stage,
        "client_name": opp.client_name,
        "amount": str(opp.amount) if opp.amount is not None else None,
        "probability": opp.probability,
        "close_date": opp.close_date.isoformat() if opp.close_date else None,
        "link": opp.link,
        "type": opp.type,
        "lead_source": opp.lead_source,
        # Free-text field; capped so it cannot bypass the context-size guards.
        "meddic_analysis": truncate(
            opp.meddic_analysis or "", MAX_MEDDIC_ANALYSIS_CHARS
        )
        or None,
        "creation_date": opp.creation_date.isoformat() if opp.creation_date else None,
    }


async def _linked_user_opportunity(
    session: AsyncSession, user_id: str, opportunity_id: str
) -> UserOpportunity:
    row = (
        await session.execute(
            select(UserOpportunity).where(
                UserOpportunity.user_id == user_id,
                UserOpportunity.opportunity_id == opportunity_id,
                UserOpportunity.is_deleted_from_source.is_(False),
            )
        )
    ).scalar_one_or_none()
    if row is None:
        raise OpportunityAccessError(opportunity_id)
    return row


async def list_user_opportunities(
    session: AsyncSession,
    user_id: str,
    search: str | None = None,
    limit: int = 25,
) -> list[dict[str, Any]]:
    """List opportunities linked to the user (most recently updated first)."""
    limit = max(1, min(limit, 100))
    stmt = (
        select(Opportunity)
        .join(UserOpportunity, UserOpportunity.opportunity_id == Opportunity.id)
        .where(
            UserOpportunity.user_id == user_id,
            UserOpportunity.is_deleted_from_source.is_(False),
        )
        .order_by(Opportunity.updated_at.desc())
        .limit(limit)
    )
    if search:
        stmt = stmt.where(
            Opportunity.name.ilike(f"%{_escape_like(search)}%", escape="\\")
        )
    rows = (await session.execute(stmt)).scalars().all()
    return [_opportunity_to_dict(o) for o in rows]


async def get_opportunity(
    session: AsyncSession, user_id: str, opportunity_id: str
) -> dict[str, Any]:
    # Single join: ownership check and fetch in one query.
    opp = (
        await session.execute(
            select(Opportunity)
            .join(UserOpportunity, UserOpportunity.opportunity_id == Opportunity.id)
            .where(
                UserOpportunity.user_id == user_id,
                UserOpportunity.is_deleted_from_source.is_(False),
                Opportunity.id == opportunity_id,
            )
        )
    ).scalar_one_or_none()
    if opp is None:
        raise OpportunityAccessError(opportunity_id)
    return _opportunity_to_dict(opp)


async def _transcript_for_conversation(
    session: AsyncSession,
    conversation_id: str | None,
    limit: int | None = None,
    max_chars: int | None = None,
) -> list[dict[str, Any]]:
    """Fetch and shape the transcript for an already-verified conversation."""
    if not conversation_id:
        return []

    stmt = (
        select(Message)
        .where(Message.conversation_id == conversation_id)
        # Newest-first so the cap can be applied in SQL, then reverse to
        # chronological order.
        .order_by(Message.created_at.desc())
    )
    if limit is not None and limit > 0:
        stmt = stmt.limit(limit)
    rows = list((await session.execute(stmt)).scalars().all())
    rows.reverse()

    transcript = [
        {
            "role": m.role,
            "content": sanitize_message_content(m.content),
            "created_at": m.created_at.isoformat() if m.created_at else None,
        }
        for m in rows
    ]

    if max_chars is not None and max_chars > 0:
        # Keep the most recent turns when the full transcript is too large.
        total = sum(len(t["content"]) for t in transcript)
        while transcript and total > max_chars:
            total -= len(transcript[0]["content"])
            transcript.pop(0)
            if transcript:
                transcript[0]["content"] = "…" + transcript[0]["content"]

    return transcript


async def get_transcript(
    session: AsyncSession,
    user_id: str,
    opportunity_id: str,
    limit: int | None = None,
    max_chars: int | None = None,
) -> list[dict[str, Any]]:
    """Return the user-facing chat transcript for an opportunity."""
    linked = await _linked_user_opportunity(session, user_id, opportunity_id)
    return await _transcript_for_conversation(
        session, linked.conversation_id, limit=limit, max_chars=max_chars
    )


async def _documents_for_opportunity(
    session: AsyncSession,
    opportunity_id: str,
    document_type: str | None = None,
    max_chars: int | None = None,
) -> list[dict[str, Any]]:
    stmt = select(Document).where(Document.opportunity_id == opportunity_id)
    if document_type:
        stmt = stmt.where(Document.document_type == document_type)
    stmt = stmt.order_by(Document.created_at.desc())
    rows = (await session.execute(stmt)).scalars().all()
    documents = [
        {
            "id": d.id,
            "document_type": d.document_type,
            "title": d.title,
            "content": d.content,
            "created_at": d.created_at.isoformat() if d.created_at else None,
        }
        for d in rows
    ]

    if max_chars is not None and max_chars > 0:
        # Cap the combined document content so a large document set cannot blow
        # the client's context window (newest documents first).
        remaining = max_chars
        for doc in documents:
            content = doc.get("content") or ""
            if remaining <= 0:
                doc["content"] = ""
                doc["content_truncated"] = bool(content)
                continue
            capped = truncate(content, remaining)
            doc["content_truncated"] = capped != content
            doc["content"] = capped
            remaining -= len(capped)

    return documents


async def get_documents(
    session: AsyncSession,
    user_id: str,
    opportunity_id: str,
    document_type: str | None = None,
    max_chars: int | None = None,
) -> list[dict[str, Any]]:
    await _linked_user_opportunity(session, user_id, opportunity_id)
    return await _documents_for_opportunity(
        session, opportunity_id, document_type=document_type, max_chars=max_chars
    )


async def get_opportunity_context(
    session: AsyncSession,
    user_id: str,
    opportunity_id: str,
    max_chars: int = 60_000,
    max_messages: int = 200,
) -> dict[str, Any]:
    """Full context bundle: opportunity metadata + transcript + documents."""
    # Resolve ownership once and reuse the conversation link for the transcript.
    linked = await _linked_user_opportunity(session, user_id, opportunity_id)
    opp = (
        await session.execute(
            select(Opportunity).where(Opportunity.id == opportunity_id)
        )
    ).scalar_one_or_none()
    if opp is None:
        raise OpportunityAccessError(opportunity_id)

    transcript = await _transcript_for_conversation(
        session, linked.conversation_id, limit=max_messages, max_chars=max_chars
    )
    documents = await _documents_for_opportunity(
        session, opportunity_id, max_chars=max_chars
    )
    return {
        "opportunity": _opportunity_to_dict(opp),
        "transcript": transcript,
        "documents": documents,
    }


async def save_document(
    session: AsyncSession,
    user_id: str,
    opportunity_id: str,
    title: str,
    content: str,
    document_type: str = "mcp_export",
    max_chars: int | None = None,
) -> dict[str, Any]:
    """Persist a document generated by an external client on this opportunity."""
    if document_type not in ALLOWED_MCP_DOCUMENT_TYPES:
        raise ValueError(
            f"Unsupported document_type '{document_type}'. Allowed: "
            f"{sorted(ALLOWED_MCP_DOCUMENT_TYPES)}."
        )
    await _linked_user_opportunity(session, user_id, opportunity_id)
    if max_chars is not None and max_chars > 0:
        content = truncate(content, max_chars)
    doc = Document(
        document_type=document_type,
        title=title,
        content=content,
        opportunity_id=opportunity_id,
        user_id=user_id,
    )
    session.add(doc)
    await session.flush()
    return {
        "id": doc.id,
        "document_type": doc.document_type,
        "title": doc.title,
    }


__all__ = [
    "McpError",
    "OpportunityAccessError",
    "sanitize_message_content",
    "truncate",
    "ALLOWED_MCP_DOCUMENT_TYPES",
    "list_user_opportunities",
    "get_opportunity",
    "get_transcript",
    "get_documents",
    "get_opportunity_context",
    "save_document",
]
