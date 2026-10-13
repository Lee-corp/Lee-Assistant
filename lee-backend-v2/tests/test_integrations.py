import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from lee_backend_v2.routers.integrations import router as integrations_router
from lee_backend_v2.routers.modjo import router as modjo_router
from lee_backend_v2.routers.chat_attachments import router as attachments_router
from lee_shared.dependencies import get_current_user
from lee_shared.models import IntegrationFlag, IntegrationKey
from lee_shared.services.integrations import (
    INTEGRATIONS,
    IntegrationUnavailableError,
    UnknownIntegrationError,
    UserNotFoundError,
    _build_view,
    is_globally_enabled,
    set_integration_enabled,
)


def _mock_ctx(session):
    ctx = MagicMock()
    ctx.__aenter__ = AsyncMock(return_value=session)
    ctx.__aexit__ = AsyncMock(return_value=False)
    return ctx


def _authenticated_client(router) -> TestClient:
    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[get_current_user] = lambda: {
        "user_id": "user-1",
        "username": "user@example.com",
    }
    return TestClient(app)


@pytest.fixture(autouse=True)
def _stub_settings(monkeypatch):
    """Provide a settings stub so availability checks don't need load_settings().

    Individual tests can re-patch ``get_settings`` to exercise other flag values.
    """
    from lee_shared.services import integrations as svc

    monkeypatch.setattr(
        svc, "get_settings",
        lambda: SimpleNamespace(chat_attachments=SimpleNamespace(enabled=True)),
    )


# ---------------------------------------------------------------------------
# Registry / pure logic
# ---------------------------------------------------------------------------

def test_registry_covers_all_integration_keys():
    assert set(INTEGRATIONS.keys()) == set(IntegrationKey)


def test_registry_availability_flags():
    assert INTEGRATIONS[IntegrationKey.modjo].coming_soon is False
    assert INTEGRATIONS[IntegrationKey.attachments].coming_soon is False
    assert INTEGRATIONS[IntegrationKey.ringover].coming_soon is True
    assert INTEGRATIONS[IntegrationKey.email].coming_soon is True


def test_global_flag_defaults_to_enabled_when_absent():
    assert is_globally_enabled({}, "modjo") is True


def test_build_view_global_disable_wins_over_user_preference():
    flag = IntegrationFlag(integration_key="modjo", is_enabled=False)
    view = _build_view({"modjo": flag}, {}, set(), None)

    modjo = next(item for item in view if item["key"] == "modjo")
    assert modjo["is_enabled"] is True  # user default (no row)
    assert modjo["is_available"] is False  # global kill switch off


def test_build_view_coming_soon_is_never_available():
    view = _build_view({}, {}, set(), None)
    ringover = next(item for item in view if item["key"] == "ringover")
    assert ringover["is_available"] is False
    assert ringover["coming_soon"] is True


def test_attachments_unavailable_when_platform_flag_off(monkeypatch):
    from lee_shared.services import integrations as svc

    monkeypatch.setattr(
        svc, "get_settings",
        lambda: SimpleNamespace(chat_attachments=SimpleNamespace(enabled=False)),
    )
    view = _build_view({}, {}, set(), None)
    attachments = next(item for item in view if item["key"] == "attachments")
    assert attachments["is_available"] is False


def test_attachments_available_when_platform_flag_on(monkeypatch):
    from lee_shared.services import integrations as svc

    monkeypatch.setattr(
        svc, "get_settings",
        lambda: SimpleNamespace(chat_attachments=SimpleNamespace(enabled=True)),
    )
    view = _build_view({}, {}, set(), None)
    attachments = next(item for item in view if item["key"] == "attachments")
    assert attachments["is_available"] is True


def test_set_integration_enabled_rejects_unknown_key():
    with pytest.raises(UnknownIntegrationError):
        asyncio.run(set_integration_enabled(None, "user-1", "bogus", True))


def test_agent_deps_default_is_fail_open():
    from lee_backend_v2.services.agent.dependencies import AgentDeps

    deps = AgentDeps(session=None, settings=None, user_id="user-1")
    assert deps.enabled_integrations == frozenset(
        key.value for key in IntegrationKey
    )


# ---------------------------------------------------------------------------
# GET /integrations
# ---------------------------------------------------------------------------

@patch(
    "lee_backend_v2.routers.integrations.resolve_integration_view",
    new_callable=AsyncMock,
)
@patch("lee_backend_v2.routers.integrations.get_db_read_session")
def test_list_integrations(mock_read, mock_resolve):
    mock_read.return_value = _mock_ctx(AsyncMock())
    mock_resolve.return_value = [
        {"key": "modjo", "is_enabled": True, "is_available": True, "coming_soon": False},
        {"key": "ringover", "is_enabled": True, "is_available": False, "coming_soon": True},
    ]

    response = _authenticated_client(integrations_router).get("/integrations")

    assert response.status_code == 200
    body = response.json()
    assert body[0] == {
        "key": "modjo",
        "isEnabled": True,
        "isAvailable": True,
        "comingSoon": False,
    }
    assert body[1]["comingSoon"] is True


def test_list_integrations_requires_auth():
    app = FastAPI()
    app.include_router(integrations_router)
    response = TestClient(app).get("/integrations")
    assert response.status_code == 401


# ---------------------------------------------------------------------------
# PUT /integrations/{key}
# ---------------------------------------------------------------------------

@patch(
    "lee_backend_v2.routers.integrations.resolve_integration_view",
    new_callable=AsyncMock,
)
@patch(
    "lee_backend_v2.routers.integrations.set_integration_enabled",
    new_callable=AsyncMock,
)
@patch("lee_backend_v2.routers.integrations.get_db_transaction_session")
def test_toggle_integration_persists(mock_tx, mock_set, mock_resolve):
    mock_tx.return_value = _mock_ctx(AsyncMock())
    mock_resolve.return_value = [
        {"key": "modjo", "is_enabled": False, "is_available": True, "coming_soon": False}
    ]

    response = _authenticated_client(integrations_router).put(
        "/integrations/modjo", json={"enabled": False}
    )

    assert response.status_code == 200
    assert response.json()["isEnabled"] is False
    mock_set.assert_awaited_once()
    _, user_id, key, enabled = mock_set.await_args.args
    assert user_id == "user-1"
    assert key == "modjo"
    assert enabled is False


@patch(
    "lee_backend_v2.routers.integrations.set_integration_enabled",
    new_callable=AsyncMock,
)
@patch("lee_backend_v2.routers.integrations.get_db_transaction_session")
def test_toggle_unknown_integration_returns_400(mock_tx, mock_set):
    mock_tx.return_value = _mock_ctx(AsyncMock())
    mock_set.side_effect = UnknownIntegrationError("bogus")

    response = _authenticated_client(integrations_router).put(
        "/integrations/bogus", json={"enabled": True}
    )

    assert response.status_code == 400


@patch(
    "lee_backend_v2.routers.integrations.set_integration_enabled",
    new_callable=AsyncMock,
)
@patch("lee_backend_v2.routers.integrations.get_db_transaction_session")
def test_toggle_unavailable_integration_returns_403(mock_tx, mock_set):
    mock_tx.return_value = _mock_ctx(AsyncMock())
    mock_set.side_effect = IntegrationUnavailableError("ringover")

    response = _authenticated_client(integrations_router).put(
        "/integrations/ringover", json={"enabled": True}
    )

    assert response.status_code == 403


# ---------------------------------------------------------------------------
# Modjo endpoint gating
# ---------------------------------------------------------------------------

@patch(
    "lee_backend_v2.routers.modjo.get_enabled_integrations",
    new_callable=AsyncMock,
)
@patch("lee_backend_v2.routers.modjo.get_db_read_session")
def test_modjo_summary_forbidden_when_disabled(mock_read, mock_enabled):
    mock_enabled.return_value = frozenset()  # modjo disabled / unavailable

    session = AsyncMock()
    ownership = MagicMock()
    ownership.scalar_one_or_none.return_value = MagicMock()  # user owns the opp
    session.execute = AsyncMock(return_value=ownership)
    mock_read.return_value = _mock_ctx(session)

    response = _authenticated_client(modjo_router).get("/modjo/summary/opp-1")

    assert response.status_code == 403
    assert "disabled" in response.json()["detail"].lower()


@patch(
    "lee_backend_v2.routers.modjo.get_enabled_integrations",
    new_callable=AsyncMock,
)
@patch("lee_backend_v2.routers.modjo.get_db_read_session")
def test_modjo_sync_forbidden_when_disabled(mock_read, mock_enabled):
    mock_enabled.return_value = frozenset()

    session = AsyncMock()
    ownership = MagicMock()
    ownership.scalar_one_or_none.return_value = MagicMock()
    session.execute = AsyncMock(return_value=ownership)
    mock_read.return_value = _mock_ctx(session)

    response = _authenticated_client(modjo_router).post("/modjo/sync/opp-1")

    assert response.status_code == 403


# ---------------------------------------------------------------------------
# Chat attachments endpoint gating
# ---------------------------------------------------------------------------

@patch(
    "lee_backend_v2.routers.chat_attachments.get_enabled_integrations_with_org",
    new_callable=AsyncMock,
)
@patch("lee_backend_v2.routers.chat_attachments.get_db_read_session")
@patch("lee_backend_v2.routers.chat_attachments.get_settings")
def test_attachments_forbidden_when_user_disabled(mock_settings, mock_read, mock_enabled):
    from lee_shared.core.settings import ChatAttachmentsSettings

    mock_settings.return_value = SimpleNamespace(
        chat_attachments=ChatAttachmentsSettings(enabled=True)
    )
    mock_enabled.return_value = (frozenset({"modjo"}), "org-1")  # attachments disabled for user

    # Explicit result mock (rather than a bare AsyncMock) so no unawaited
    # coroutine is left behind when the request finishes.
    session = MagicMock()
    ownership = MagicMock()
    ownership.scalar_one_or_none.return_value = MagicMock()
    session.execute = AsyncMock(return_value=ownership)
    mock_read.return_value = _mock_ctx(session)

    response = _authenticated_client(attachments_router).post(
        "/chat/messages/opp-1/attachments",
        data={"query": "hello"},
        files={"files": ("note.txt", b"hello world", "text/plain")},
    )

    assert response.status_code == 403
    assert "disabled" in response.json()["detail"].lower()


# ---------------------------------------------------------------------------
# MEDDIC endpoint passes the integration gate
# ---------------------------------------------------------------------------

@patch("lee_backend_v2.routers.opportunities.handle_user_query", new_callable=AsyncMock)
@patch(
    "lee_backend_v2.routers.opportunities.get_enabled_integrations_with_org",
    new_callable=AsyncMock,
)
@patch("lee_backend_v2.routers.opportunities.get_settings")
@patch("lee_backend_v2.routers.opportunities.get_db_transaction_session")
def test_meddic_passes_enabled_integrations(
    mock_tx, mock_settings, mock_enabled, mock_handle
):
    from lee_backend_v2.routers.opportunities import router as opportunities_router

    session = MagicMock()
    result_row = MagicMock()
    result_row.scalar_one.return_value = MagicMock()
    session.execute = AsyncMock(return_value=result_row)
    mock_tx.return_value = _mock_ctx(session)

    mock_settings.return_value = SimpleNamespace()
    mock_enabled.return_value = (frozenset({"modjo"}), "org-1")  # e.g. attachments disabled

    result = MagicMock()
    result.output = "analysis"
    mock_handle.return_value = result

    response = _authenticated_client(opportunities_router).post(
        "/opportunities/opp-1/meddic"
    )

    assert response.status_code == 200
    # handle_user_query(prompt, deps) — the deps must carry the user's gate.
    deps = mock_handle.await_args.args[1]
    assert deps.enabled_integrations == frozenset({"modjo"})
    assert deps.org_id == "org-1"
    assert deps.meddic_mode is True


# ---------------------------------------------------------------------------
# Missing-user handling (review points 1 & 2)
# ---------------------------------------------------------------------------

def test_set_integration_enabled_missing_user_raises_on_disable():
    """The disable path must validate the user too (not just the enable path)."""
    session = MagicMock()
    result = MagicMock()
    result.scalar_one_or_none.return_value = None  # User row missing
    session.execute = AsyncMock(return_value=result)

    with pytest.raises(UserNotFoundError):
        asyncio.run(set_integration_enabled(session, "ghost", "modjo", False))


@patch(
    "lee_backend_v2.routers.integrations.set_integration_enabled",
    new_callable=AsyncMock,
)
@patch("lee_backend_v2.routers.integrations.get_db_transaction_session")
def test_toggle_disable_missing_user_returns_404(mock_tx, mock_set):
    mock_tx.return_value = _mock_ctx(AsyncMock())
    mock_set.side_effect = UserNotFoundError("ghost")

    response = _authenticated_client(integrations_router).put(
        "/integrations/modjo", json={"enabled": False}
    )

    assert response.status_code == 404


def test_missing_user_maps_to_404():
    """A gating call that hits a missing user returns 404, not 500."""
    from lee_backend_v2.errors import user_not_found_handler
    from lee_backend_v2.routers.opportunities import router as opportunities_router

    app = FastAPI()
    app.include_router(opportunities_router)
    app.dependency_overrides[get_current_user] = lambda: {"user_id": "ghost"}
    app.add_exception_handler(UserNotFoundError, user_not_found_handler)

    with (
        patch(
            "lee_backend_v2.routers.opportunities.get_enabled_integrations_with_org",
            new=AsyncMock(side_effect=UserNotFoundError("ghost")),
        ),
        patch(
            "lee_backend_v2.routers.opportunities.get_db_transaction_session",
            return_value=_mock_ctx(AsyncMock()),
        ),
        patch(
            "lee_backend_v2.routers.opportunities.get_settings",
            return_value=SimpleNamespace(),
        ),
    ):
        response = TestClient(app).post("/opportunities/opp-1/meddic")

    assert response.status_code == 404


# ---------------------------------------------------------------------------
# Modjo secrets file is cached (review finding 1)
# ---------------------------------------------------------------------------

def test_modjo_keys_file_is_read_once(monkeypatch, tmp_path):
    import json as _json

    from lee_shared.services import integrations as svc

    secrets = tmp_path / "modjo_keys.json"
    secrets.write_text(_json.dumps({"org-1": "secret"}))

    monkeypatch.setattr(
        svc, "get_settings", lambda: SimpleNamespace(modjo_secrets_path=str(secrets))
    )
    svc._modjo_keys_cache.clear()

    reads = {"n": 0}
    real_load = _json.load

    def counting_load(f):
        reads["n"] += 1
        return real_load(f)

    monkeypatch.setattr(svc.json, "load", counting_load)

    assert svc._org_has_modjo_api_key("org-1") is True
    assert svc._org_has_modjo_api_key("org-1") is True
    assert reads["n"] == 1  # second call served from the mtime-keyed cache

    # Unknown orgs and a missing file are handled without re-reading.
    assert svc._org_has_modjo_api_key("org-unknown") is False
    monkeypatch.setattr(
        svc, "get_settings", lambda: SimpleNamespace(modjo_secrets_path=str(tmp_path / "nope.json"))
    )
    assert svc._org_has_modjo_api_key("org-1") is False
    assert reads["n"] == 1
