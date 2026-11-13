from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from lee_backend_v2.routers import auth as auth_router_module
from lee_backend_v2.routers.auth import router as auth_router
from lee_backend_v2.services.auth import AuthService
from lee_shared.models import TokenKind


def _account(refresh_token: str) -> SimpleNamespace:
    return SimpleNamespace(
        username="user@example.com",
        user=SimpleNamespace(refresh_token=refresh_token),
    )


@pytest.mark.asyncio
async def test_refresh_returns_rotated_token_pair():
    service = AuthService()
    tokens = {"access_token": "new-access", "refresh_token": "new-refresh"}

    with (
        patch(
            "lee_backend_v2.services.auth.decode_token",
            return_value={"username": "user@example.com"},
        ),
        patch.object(service, "get_user", AsyncMock(return_value=_account("old-refresh"))),
        patch.object(service, "generate_tokens", AsyncMock(return_value=tokens)),
    ):
        result = await service.refresh_token("old-refresh")

    assert result == tokens


@pytest.mark.asyncio
async def test_refresh_rejects_a_token_that_was_rotated():
    service = AuthService()

    with (
        patch(
            "lee_backend_v2.services.auth.decode_token",
            return_value={"username": "user@example.com"},
        ),
        patch.object(service, "get_user", AsyncMock(return_value=_account("new-refresh"))),
    ):
        with pytest.raises(HTTPException) as exc:
            await service.refresh_token("old-refresh")

    assert exc.value.status_code == 401


def test_refresh_endpoint_returns_both_tokens():
    app = FastAPI()
    app.include_router(auth_router)
    fake_service = SimpleNamespace(
        refresh_token=AsyncMock(
            return_value={"access_token": "new-access", "refresh_token": "new-refresh"}
        )
    )

    with patch(
        "lee_backend_v2.routers.auth.get_auth_service", return_value=fake_service
    ):
        response = TestClient(app).post(
            "/auth/refresh", json={"refresh_token": "old-refresh"}
        )

    assert response.status_code == 200
    assert response.json() == {
        "access_token": "new-access",
        "refresh_token": "new-refresh",
    }


class _SessionContext:
    def __init__(self, session):
        self.session = session

    async def __aenter__(self):
        return self.session

    async def __aexit__(self, *_args):
        return False


@pytest.mark.asyncio
async def test_reset_password_emits_the_normalized_email():
    session = MagicMock()
    verification_service = SimpleNamespace(
        get_pending_verification_token=AsyncMock(
            return_value=SimpleNamespace(account_id="account-1", used_at=None)
        ),
        emit_event=AsyncMock(),
    )
    auth_service = SimpleNamespace(
        hash_password=lambda _password: "new-hash",
        get_account_by_id=AsyncMock(
            return_value=SimpleNamespace(
                email="User@Example.com",
                username="user@example.com",
                hashed_password="old-hash",
            )
        ),
    )
    body = SimpleNamespace(token="reset-token", new_password="Abcdef12")

    with (
        patch.object(auth_router_module, "get_auth_service", return_value=auth_service),
        patch.object(
            auth_router_module, "get_verification_service", return_value=verification_service
        ),
        patch.object(
            auth_router_module,
            "get_db_transaction_session",
            return_value=_SessionContext(session),
        ),
    ):
        await auth_router_module.reset_password(body)

    verification_service.emit_event.assert_awaited_once()
    kind, payload = verification_service.emit_event.await_args.args
    assert kind == TokenKind.password_reset
    assert payload["account_id"] == "user@example.com"


@pytest.mark.asyncio
async def test_password_reset_stream_emits_a_named_event():
    async def events(kind, key):
        assert kind == TokenKind.password_reset
        assert key == "user@example.com"
        yield SimpleNamespace(
            model_dump_json=lambda: '{"account_id":"user@example.com"}'
        )

    fake_service = SimpleNamespace(verification_events=events)

    with patch.object(
        auth_router_module, "get_verification_service", return_value=fake_service
    ):
        response = await auth_router_module.reset_password_stream("User@Example.com")

    chunks = []
    async for chunk in response.body_iterator:
        chunks.append(chunk)

    events = [chunk for chunk in chunks if isinstance(chunk, dict)]
    assert events
    assert events[0]["event"] == "password_reset"
    assert events[0]["data"] == '{"account_id":"user@example.com"}'
