"""Remote MCP server exposing Lee opportunity context to external AI tools.

The server is built with FastMCP. Tool calls are authenticated by FastMCP's
auth provider (OAuth proxy or a static dev verifier) and this module resolves
the authenticated identity to a Lee user before touching any data, so an MCP
client can only ever see opportunities linked to the user who connected.

Nothing here imports FastMCP at module import time: the ASGI/agent wiring is
built lazily so the module (and its pure helpers) can be unit-tested without a
running server.
"""

from __future__ import annotations

import logging
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from lee_shared.core.config import get_settings
from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.services.integrations import get_enabled_integrations_with_org

from lee_backend_v2.services.mcp import context, identity
from . import auth as mcp_auth

logger = logging.getLogger(__name__)

SERVER_NAME = "lee"

INSTRUCTIONS = (
    "Lee exposes your sales opportunity context. Use these tools to read an "
    "opportunity's details, its chat transcript with Lee, and its documents, "
    "then use your own generation tools (slides, documents, summaries) on that "
    "context. You can only access opportunities assigned to the connected user."
)

# Context-size guards (kept as code constants; they are tuning knobs, not
# per-deployment configuration).
MAX_CONTEXT_CHARS = 60_000
MAX_TRANSCRIPT_MESSAGES = 200
# Upper bound for a single client-written document.
MAX_DOCUMENT_CHARS = 100_000

_TOKENS = {"true", "1", "yes"}


def _is_truthy(value: Any) -> bool:
    """Normalize a boolean-ish claim (bool, int, or string) to a real bool."""
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return value == 1
    if isinstance(value, str):
        return value.strip().lower() in _TOKENS
    return False


# Names of the tools this server advertises, in registration order. Kept as a
# plain list so the connection-info endpoint can describe the server without
# importing FastMCP.
TOOL_NAMES: list[str] = [
    "list_opportunities",
    "get_opportunity",
    "get_opportunity_chat",
    "list_opportunity_documents",
    "get_opportunity_context",
    "save_document",
]

# Whether the ASGI app was mounted successfully at startup. Read by the
# connection-info endpoint so the UI can tell users when the server is
# unavailable (e.g. missing credentials) instead of showing a dead URL.
_available = False


class McpAccessDenied(Exception):
    """Raised when the authenticated identity cannot be scoped to a Lee user."""


def set_available(value: bool) -> None:
    """Record whether the MCP ASGI app is mounted and usable."""
    global _available
    _available = bool(value)


def is_available() -> bool:
    """Whether the MCP server is mounted and usable right now."""
    return _available


def _access_token():
    from fastmcp.server.dependencies import get_access_token

    return get_access_token()


async def _resolve_user_id(session: AsyncSession) -> str:
    """Resolve the authenticated MCP caller to a Lee user id.

    Raises :class:`McpAccessDenied` when the identity is unknown or the
    ``mcp`` integration is not enabled for the account. Accepts an existing
    session so callers reuse the same one for the following query.
    """
    token = _access_token()
    claims = getattr(token, "claims", None) or {}
    subject = getattr(token, "subject", None) or claims.get("sub")
    email = claims.get("email")
    email_verified = _is_truthy(claims.get("email_verified"))

    user_id = await identity.resolve_lee_user_id(
        session, subject=subject, email=email, email_verified=email_verified
    )
    if not user_id:
        raise McpAccessDenied(
            "No Lee account is linked to this identity. Sign in to Lee with "
            "the same email or connect your Google account first."
        )

    enabled, _org_id = await get_enabled_integrations_with_org(session, user_id)
    if "mcp" not in enabled:
        raise McpAccessDenied(
            "The External AI Tools (MCP) integration is not enabled for this "
            "account."
        )

    return user_id


def register_tools(mcp) -> None:
    """Register the read/write tools on a FastMCP instance."""

    @mcp.tool
    async def list_opportunities(
        search: str | None = None, limit: int = 25
    ) -> list[dict[str, Any]]:
        """List the opportunities assigned to the connected user.

        Args:
            search: Optional case-insensitive substring to filter by name.
            limit: Maximum number of opportunities to return (1-100).
        """
        async with get_db_read_session() as session:
            user_id = await _resolve_user_id(session)
            return await context.list_user_opportunities(
                session, user_id, search=search, limit=limit
            )

    @mcp.tool
    async def get_opportunity(opportunity_id: str) -> dict[str, Any]:
        """Return the metadata for a single opportunity."""
        async with get_db_read_session() as session:
            user_id = await _resolve_user_id(session)
            return await context.get_opportunity(session, user_id, opportunity_id)

    @mcp.tool
    async def get_opportunity_chat(
        opportunity_id: str,
        limit: int | None = None,
    ) -> list[dict[str, Any]]:
        """Return the chat transcript between the user and Lee for an opportunity.

        Args:
            opportunity_id: The opportunity to fetch the transcript for.
            limit: Optional cap on the number of most recent messages.
        """
        async with get_db_read_session() as session:
            user_id = await _resolve_user_id(session)
            return await context.get_transcript(
                session,
                user_id,
                opportunity_id,
                limit=limit or MAX_TRANSCRIPT_MESSAGES,
                max_chars=MAX_CONTEXT_CHARS,
            )

    @mcp.tool
    async def list_opportunity_documents(
        opportunity_id: str, document_type: str | None = None
    ) -> list[dict[str, Any]]:
        """List documents (call summaries, knowledge base notes, exports) on an opportunity."""
        async with get_db_read_session() as session:
            user_id = await _resolve_user_id(session)
            return await context.get_documents(
                session,
                user_id,
                opportunity_id,
                document_type=document_type,
                max_chars=MAX_CONTEXT_CHARS,
            )

    @mcp.tool
    async def get_opportunity_context(
        opportunity_id: str,
    ) -> dict[str, Any]:
        """Return the full context bundle (metadata + transcript + documents).

        Prefer this when you need everything about an opportunity in one call.
        """
        async with get_db_read_session() as session:
            user_id = await _resolve_user_id(session)
            return await context.get_opportunity_context(
                session,
                user_id,
                opportunity_id,
                max_chars=MAX_CONTEXT_CHARS,
                max_messages=MAX_TRANSCRIPT_MESSAGES,
            )

    @mcp.tool
    async def save_document(
        opportunity_id: str,
        title: str,
        content: str,
        document_type: str = "mcp_export",
    ) -> dict[str, Any]:
        """Save a document you generated (e.g. a deck outline) onto an opportunity.

        Args:
            opportunity_id: The opportunity the document belongs to.
            title: A short title for the document.
            content: The document body (Markdown is fine).
            document_type: Category label; must be ``mcp_export``.
        """
        async with get_db_transaction_session() as session:
            user_id = await _resolve_user_id(session)
            return await context.save_document(
                session,
                user_id,
                opportunity_id,
                title=title,
                content=content,
                document_type=document_type,
                max_chars=MAX_DOCUMENT_CHARS,
            )


def build_mcp_server(auth=None, settings=None):
    """Build and return a configured ``FastMCP`` server instance.

    ``auth`` is injectable so tests can pass a ``StaticTokenVerifier``; when not
    provided it is derived from the app settings via :func:`auth.build_auth`.
    """
    from fastmcp import FastMCP

    if auth is None:
        auth = mcp_auth.build_auth(settings or get_settings())

    mcp = FastMCP(name=SERVER_NAME, auth=auth, instructions=INSTRUCTIONS)
    register_tools(mcp)
    return mcp


__all__ = [
    "SERVER_NAME",
    "INSTRUCTIONS",
    "MAX_CONTEXT_CHARS",
    "MAX_TRANSCRIPT_MESSAGES",
    "TOOL_NAMES",
    "McpAccessDenied",
    "is_available",
    "set_available",
    "register_tools",
    "build_mcp_server",
]
