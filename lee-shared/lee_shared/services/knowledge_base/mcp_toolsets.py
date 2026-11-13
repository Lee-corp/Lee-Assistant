import logging
from typing import Any

from lee_shared.schemas import KnowledgeBaseToolInfo
from lee_shared.services.knowledge_base.config import validate_http_url

logger = logging.getLogger(__name__)


def _build_client(config: dict[str, Any], auth: Any = None):
    """Build a FastMCP client for an MCP integration config.

    Supports the streamable-HTTP transport (default) and SSE. Raises when the
    config is missing a URL. ``auth`` is passed through to the transport; it can
    be a bearer-token string or an ``httpx2.Auth`` implementation used by the
    OAuth mode.
    """
    url = config.get("url")
    if not url:
        raise ValueError("mcp knowledge base config requires a 'url'")
    validate_http_url(url)

    transport = (config.get("transport") or "streamable_http").lower()
    headers = config.get("headers") or None

    from fastmcp.client import Client

    if transport == "sse":
        from fastmcp.client.transports import SSETransport

        return Client(SSETransport(url, headers=headers, auth=auth))

    from fastmcp.client.transports import StreamableHttpTransport

    return Client(StreamableHttpTransport(url, headers=headers, auth=auth))


def build_mcp_toolset(config: dict[str, Any], auth: Any = None):
    """Build a pydantic-ai ``MCPToolset`` for an MCP integration.

    The resulting toolset exposes every tool the server advertises, so the
    agent can call them natively. Static-header and OAuth-backed MCP servers use
    the same adapter; only the transport auth differs.
    """
    from pydantic_ai.mcp import MCPToolset

    return MCPToolset(_build_client(config, auth=auth))


async def discover_tools(toolset: Any) -> list[KnowledgeBaseToolInfo]:
    """Return the tools advertised by an MCP server."""
    tools = await toolset.list_tools()
    infos: list[KnowledgeBaseToolInfo] = []
    for tool in tools:
        infos.append(
            KnowledgeBaseToolInfo(
                name=getattr(tool, "name", None) or str(tool),
                description=getattr(tool, "description", None),
            )
        )
    return infos
