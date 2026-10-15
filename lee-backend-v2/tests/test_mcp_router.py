from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from lee_shared.core.settings import McpSettings
from lee_shared.dependencies import get_current_user

import lee_backend_v2.routers.mcp as mcp_router
from lee_backend_v2.routers.mcp import router


def _client() -> TestClient:
    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[get_current_user] = lambda: {
        "user_id": "user-1",
        "username": "user@example.com",
    }
    return TestClient(app)


def _settings(enabled: bool, url: str | None = "https://api.example.com/v2/mcp"):
    return SimpleNamespace(mcp=McpSettings(enabled=enabled, public_base_url=url))


def _db_ctx():
    ctx = MagicMock()
    ctx.__aenter__ = AsyncMock(return_value=MagicMock())
    ctx.__aexit__ = AsyncMock(return_value=False)
    return ctx


def _call(settings, enabled_integrations):
    with patch.object(mcp_router, "get_settings", return_value=settings), patch.object(
        mcp_router, "get_db_read_session", return_value=_db_ctx()
    ), patch.object(
        mcp_router,
        "get_enabled_integrations",
        new=AsyncMock(return_value=enabled_integrations),
    ):
        return _client().get("/mcp/connection-info")


def test_connection_info_reports_enabled_server():
    response = _call(_settings(True), frozenset({"mcp"}))

    assert response.status_code == 200
    body = response.json()
    assert body["enabled"] is True
    assert body["serverUrl"] == "https://api.example.com/v2/mcp"
    assert "list_opportunities" in body["tools"]


def test_connection_info_disabled_when_integration_off():
    response = _call(_settings(True), frozenset())

    assert response.status_code == 200
    assert response.json()["enabled"] is False


def test_connection_info_disabled_when_server_off():
    response = _call(_settings(False), frozenset({"mcp"}))

    assert response.status_code == 200
    assert response.json()["enabled"] is False
