"""Tests for the remote MCP server wiring (tools, auth resolution, scoping)."""

from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastmcp import Client
from fastmcp.server.auth.providers.jwt import StaticTokenVerifier

from lee_shared.core.settings import McpSettings

import lee_backend_v2.services.mcp.server as server_module
from lee_backend_v2.services.mcp.server import TOOL_NAMES, build_mcp_server


def _static_auth():
    return StaticTokenVerifier(
        tokens={
            "dev-token": {
                "client_id": "dev",
                "scopes": ["openid"],
                "email": "user@example.com",
            }
        }
    )


def _server():
    return build_mcp_server(auth=_static_auth(), settings=SimpleNamespace(mcp=McpSettings()))


def _session_ctx(session):
    ctx = MagicMock()
    ctx.__aenter__ = AsyncMock(return_value=session)
    ctx.__aexit__ = AsyncMock(return_value=False)
    return ctx


class _FakeToken:
    subject = None
    claims = {"email": "user@example.com"}


async def test_server_lists_expected_tools():
    tools = await _server().list_tools()
    assert sorted(t.name for t in tools) == sorted(TOOL_NAMES)


async def test_list_opportunities_scopes_to_resolved_user():
    session = MagicMock()
    with patch.object(server_module, "_access_token", return_value=_FakeToken()), patch.object(
        server_module, "get_db_read_session", return_value=_session_ctx(session)
    ), patch.object(
        server_module.identity,
        "resolve_lee_user_id",
        new=AsyncMock(return_value="user-1"),
    ), patch.object(
        server_module,
        "get_enabled_integrations_with_org",
        new=AsyncMock(return_value=(frozenset({"mcp"}), None)),
    ), patch.object(
        server_module.context,
        "list_user_opportunities",
        new=AsyncMock(return_value=[{"id": "opp-1", "name": "Acme"}]),
    ) as list_mock:
        async with Client(_server()) as client:
            result = await client.call_tool("list_opportunities", {})

    assert result.structured_content["result"] == [{"id": "opp-1", "name": "Acme"}]
    # The tool must pass the resolved Lee user id, never a caller-supplied one.
    assert list_mock.await_args.args[1] == "user-1"


async def test_tool_rejects_unknown_identity():
    session = MagicMock()
    with patch.object(server_module, "_access_token", return_value=_FakeToken()), patch.object(
        server_module, "get_db_read_session", return_value=_session_ctx(session)
    ), patch.object(
        server_module.identity,
        "resolve_lee_user_id",
        new=AsyncMock(return_value=None),
    ):
        async with Client(_server()) as client:
            with pytest.raises(Exception, match="No Lee account"):
                await client.call_tool("list_opportunities", {})


async def test_tool_rejects_disabled_integration():
    session = MagicMock()
    with patch.object(server_module, "_access_token", return_value=_FakeToken()), patch.object(
        server_module, "get_db_read_session", return_value=_session_ctx(session)
    ), patch.object(
        server_module.identity,
        "resolve_lee_user_id",
        new=AsyncMock(return_value="user-1"),
    ), patch.object(
        server_module,
        "get_enabled_integrations_with_org",
        new=AsyncMock(return_value=(frozenset(), None)),
    ):
        async with Client(_server()) as client:
            with pytest.raises(Exception, match="not enabled"):
                await client.call_tool("list_opportunities", {})
