"""Runtime bearer auth for OAuth-backed MCP knowledge bases.

FastMCP accepts an ``httpx2.Auth`` implementation on its HTTP transports. This
auth flow injects the user's stored access token and refreshes it once if the
MCP server answers 401 (for example because the token expired or was revoked).
"""

from __future__ import annotations

import logging
from typing import AsyncGenerator

from httpx2 import Auth, Request, Response
from sqlalchemy import select

from lee_shared.core.database import get_db_transaction_session
from lee_shared.models import OrganizationKnowledgeBase
from lee_shared.services.knowledge_base.oauth import (
    McpOAuthReconnectRequired,
    get_valid_access_token,
)

logger = logging.getLogger(__name__)


class McpOAuthAuth(Auth):
    """Inject and refresh a user's OAuth access token for one MCP integration."""

    def __init__(self, knowledge_base_id: str, user_id: str):
        self.knowledge_base_id = knowledge_base_id
        self.user_id = user_id

    async def _access_token(self, *, force_refresh: bool = False) -> str:
        async with get_db_transaction_session() as session:
            integration = (
                await session.execute(
                    select(OrganizationKnowledgeBase).where(
                        OrganizationKnowledgeBase.id == self.knowledge_base_id
                    )
                )
            ).scalar_one_or_none()
            if integration is None:
                raise McpOAuthReconnectRequired(
                    "The knowledge base integration no longer exists"
                )

            token, _ = await get_valid_access_token(
                session,
                integration,
                self.user_id,
                force_refresh=force_refresh,
            )
            return token

    async def async_auth_flow(
        self, request: Request
    ) -> AsyncGenerator[Request, Response]:
        token = await self._access_token()
        request.headers["Authorization"] = f"Bearer {token}"

        response = yield request

        if response.status_code == 401:
            logger.info(
                "MCP OAuth token was rejected for knowledge base %s; refreshing",
                self.knowledge_base_id,
            )
            token = await self._access_token(force_refresh=True)
            request.headers["Authorization"] = f"Bearer {token}"
            yield request
