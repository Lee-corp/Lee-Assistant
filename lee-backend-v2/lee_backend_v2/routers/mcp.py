import logging

from fastapi import APIRouter, Depends

from lee_shared.core.config import get_settings
from lee_shared.core.database import get_db_read_session
from lee_shared.dependencies import get_current_user
from lee_shared.schemas.mcp import McpConnectionInfo
from lee_shared.services.integrations import get_enabled_integrations

from lee_backend_v2.services.mcp.auth import mcp_auth_mode, mcp_public_base_url
from lee_backend_v2.services.mcp.server import TOOL_NAMES, is_available

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/mcp", tags=["mcp"])


@router.get("/connection-info", response_model=McpConnectionInfo)
async def connection_info(current_user: dict = Depends(get_current_user)):
    """Return the public MCP endpoint and tool list for the client UI.

    Exposes no secrets: external clients authenticate through the MCP OAuth
    flow, so only the server URL is needed to connect.
    """
    settings = get_settings()
    user_id = current_user["user_id"]

    async with get_db_read_session() as session:
        enabled_integrations = await get_enabled_integrations(session, user_id)

    # Availability is the integration registry (admin kill switch + the user's
    # own preference) AND the server actually being mounted (it is skipped when
    # auth could not be configured). The URL gets a trailing slash to match the
    # mounted endpoint and avoid a redirect on connect.
    is_enabled = is_available() and "mcp" in enabled_integrations

    return McpConnectionInfo(
        enabled=is_enabled,
        server_url=f"{mcp_public_base_url(settings).rstrip('/')}/",
        auth=mcp_auth_mode(settings),
        tools=TOOL_NAMES,
    )
