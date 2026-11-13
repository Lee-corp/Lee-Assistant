from unittest.mock import AsyncMock, MagicMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from lee_admin_backend.routers.integrations import router
from lee_shared.dependencies import get_current_user
from lee_shared.services.integrations import UnknownIntegrationError


def _mock_ctx(session):
    ctx = MagicMock()
    ctx.__aenter__ = AsyncMock(return_value=session)
    ctx.__aexit__ = AsyncMock(return_value=False)
    return ctx


def _client() -> TestClient:
    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[get_current_user] = lambda: {
        "user_id": "admin-1",
        "username": "admin@example.com",
    }
    return TestClient(app)


@patch(
    "lee_admin_backend.routers.integrations.get_global_flag_rows",
    new_callable=AsyncMock,
)
@patch("lee_admin_backend.routers.integrations.get_db_read_session")
def test_list_integrations_defaults_to_enabled(mock_read, mock_flags):
    mock_read.return_value = _mock_ctx(AsyncMock())
    mock_flags.return_value = {}  # no flag rows => fail-open enabled

    response = _client().get("/integrations")

    assert response.status_code == 200
    body = response.json()
    by_key = {item["key"]: item for item in body}
    assert set(by_key) == {"modjo", "attachments", "ringover", "email", "knowledge_base"}
    assert by_key["modjo"]["is_enabled"] is True
    assert by_key["modjo"]["coming_soon"] is False
    assert by_key["attachments"]["coming_soon"] is False
    assert by_key["knowledge_base"]["coming_soon"] is False
    assert by_key["email"]["coming_soon"] is False
    assert by_key["ringover"]["coming_soon"] is True


@patch(
    "lee_admin_backend.routers.integrations.set_global_flag",
    new_callable=AsyncMock,
)
@patch("lee_admin_backend.routers.integrations.get_db_transaction_session")
def test_put_integration_flag_persists_with_audit(mock_tx, mock_set):
    mock_tx.return_value = _mock_ctx(AsyncMock())
    flag = MagicMock()
    flag.is_enabled = False
    flag.updated_by = "admin@example.com"
    flag.updated_at = None
    mock_set.return_value = flag

    response = _client().put("/integrations/modjo", json={"enabled": False})

    assert response.status_code == 200
    body = response.json()
    assert body["is_enabled"] is False
    assert body["updated_by"] == "admin@example.com"
    assert mock_set.await_args.kwargs["updated_by"] == "admin@example.com"


@patch(
    "lee_admin_backend.routers.integrations.set_global_flag",
    new_callable=AsyncMock,
)
@patch("lee_admin_backend.routers.integrations.get_db_transaction_session")
def test_put_unknown_integration_returns_400(mock_tx, mock_set):
    mock_tx.return_value = _mock_ctx(AsyncMock())
    mock_set.side_effect = UnknownIntegrationError("bogus")

    response = _client().put("/integrations/bogus", json={"enabled": True})

    assert response.status_code == 400


def test_admin_integrations_requires_auth():
    from fastapi import Depends

    from lee_shared.dependencies import require_role
    from lee_shared.models import UserRole

    # Mirror main.py, which registers the router behind require_role(admin).
    app = FastAPI()
    app.include_router(router, dependencies=[Depends(require_role(UserRole.admin))])
    response = TestClient(app).get("/integrations")
    assert response.status_code == 401
