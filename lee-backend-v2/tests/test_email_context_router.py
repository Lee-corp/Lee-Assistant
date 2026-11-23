"""Tests for /email-context routes and Gmail incremental OAuth endpoints."""

from contextlib import asynccontextmanager
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from lee_backend_v2.routers.auth import router as auth_router
from lee_backend_v2.routers.email_context import router as email_router
from lee_backend_v2.routers.users import router as users_router
from lee_backend_v2.services.email_context.gmail import GMAIL_READONLY_SCOPE
from lee_backend_v2.services.email_context.service import EmailContextState, EmailSyncCooldown
from lee_shared.dependencies import get_current_user


def _client():
    app = FastAPI()
    app.include_router(email_router)
    app.include_router(auth_router)
    app.include_router(users_router)
    app.dependency_overrides[get_current_user] = lambda: {"user_id": "u1", "username": "u1@lee.com"}
    return TestClient(app)


def _ctx(session):
    @asynccontextmanager
    async def cm():
        yield session

    return cm()


def _scalar(val):
    r = MagicMock()
    r.scalar_one_or_none.return_value = val
    return r


# ---------------------------------------------------------------------------
# /email-context/*
# ---------------------------------------------------------------------------


def test_email_context_requires_ownership():
    session = AsyncMock()
    session.execute.return_value = _scalar(None)
    with patch("lee_backend_v2.routers.email_context.get_db_read_session", return_value=_ctx(session)):
        res = _client().get("/email-context/opp-1")
    assert res.status_code == 404


def test_email_context_blocked_when_integration_disabled():
    session = AsyncMock()
    session.execute.return_value = _scalar(SimpleNamespace(user_id="u1", opportunity_id="opp-1"))
    with (
        patch("lee_backend_v2.routers.email_context.get_db_read_session", return_value=_ctx(session)),
        patch("lee_backend_v2.routers.email_context.get_enabled_integrations", AsyncMock(return_value=frozenset({"modjo"}))),
    ):
        res = _client().get("/email-context/opp-1")
    assert res.status_code == 403


def test_email_context_get_and_sync_success():
    session = AsyncMock()
    session.execute.side_effect = [
        _scalar(SimpleNamespace(user_id="u1", opportunity_id="opp-1")),
        _scalar(SimpleNamespace(user_id="u1", opportunity_id="opp-1")),
    ]
    state = EmailContextState(
        source="gmail",
        status="ok",
        synced_at=datetime(2026, 11, 13, 12, 0, tzinfo=timezone.utc),
        count=3,
        contact_emails=["jane@acme.com"],
        salesforce_available=True,
        gmail_available=True,
        gmail_account="me@lee.com",
    )
    with (
        patch("lee_backend_v2.routers.email_context.get_db_read_session", side_effect=lambda: _ctx(session)),
        patch("lee_backend_v2.routers.email_context.get_enabled_integrations", AsyncMock(return_value=frozenset({"email"}))),
        patch("lee_backend_v2.routers.email_context.get_state", AsyncMock(return_value=state)),
        patch("lee_backend_v2.routers.email_context.sync_email_context", AsyncMock(return_value=state)),
    ):
        c = _client()
        r1 = c.get("/email-context/opp-1")
        r2 = c.post("/email-context/sync/opp-1")
    assert r1.status_code == 200 and r1.json()["source"] == "gmail" and r1.json()["count"] == 3
    assert r2.status_code == 200 and r2.json()["gmail_account"] == "me@lee.com"


def test_email_context_sync_cooldown_returns_429():
    session = AsyncMock()
    session.execute.return_value = _scalar(SimpleNamespace(user_id="u1", opportunity_id="opp-1"))
    with (
        patch("lee_backend_v2.routers.email_context.get_db_read_session", return_value=_ctx(session)),
        patch("lee_backend_v2.routers.email_context.get_enabled_integrations", AsyncMock(return_value=frozenset({"email"}))),
        patch("lee_backend_v2.routers.email_context.sync_email_context", AsyncMock(side_effect=EmailSyncCooldown(12))),
    ):
        res = _client().post("/email-context/sync/opp-1")
    assert res.status_code == 429
    assert res.headers["retry-after"] == "12"


# ---------------------------------------------------------------------------
# /auth/google/gmail/*
# ---------------------------------------------------------------------------


def test_gmail_start_requires_google_linked_account():
    session = AsyncMock()
    session.execute.side_effect = [_scalar(SimpleNamespace(id="acc1", email="u@lee.com")), _scalar(None)]
    with (
        patch("lee_backend_v2.routers.auth.is_crypto_configured", return_value=True),
        patch("lee_backend_v2.routers.auth.get_db_read_session", return_value=_ctx(session)),
    ):
        res = _client().post("/auth/google/gmail/start", json={"ext_id": "ext123"})
    assert res.status_code == 400


def test_gmail_start_returns_auth_url():
    session = AsyncMock()
    session.execute.side_effect = [
        _scalar(SimpleNamespace(id="acc1", email="u@lee.com")),
        _scalar(SimpleNamespace(id="oa1", google_email="me@gmail.com")),
    ]
    oauth_svc = MagicMock()
    oauth_svc.gmail_authorization_url.return_value = "https://accounts.google.com/o/oauth2/auth?x=1"
    with (
        patch("lee_backend_v2.routers.auth.is_crypto_configured", return_value=True),
        patch("lee_backend_v2.routers.auth.get_db_read_session", return_value=_ctx(session)),
        patch("lee_backend_v2.routers.auth.get_oauth_service", return_value=oauth_svc),
    ):
        res = _client().post("/auth/google/gmail/start", json={"ext_id": "ext123"})
    assert res.status_code == 200
    assert res.json()["url"].startswith("https://accounts.google.com/")


def test_gmail_callback_stores_encrypted_token_and_rejects_mismatch():
    oauth_svc = MagicMock()
    oauth_svc.peek_state.return_value = {"purpose": "gmail", "ext_id": "ext1", "account_id": "acc1"}

    oauth_row = SimpleNamespace(
        provider_account_id="sub-1",
        refresh_token_enc=None,
        granted_scopes=None,
        google_email=None,
        gmail_status=None,
        gmail_connected_at=None,
    )
    session = AsyncMock()
    session.execute.return_value = _scalar(oauth_row)

    # 1) Denied scope
    oauth_svc.complete_gmail = AsyncMock(
        return_value={"user_info": {"id": "sub-1"}, "refresh_token": "rt", "scopes": ["openid"]}
    )
    with patch("lee_backend_v2.routers.auth.get_oauth_service", return_value=oauth_svc):
        res = _client().get("/auth/google/callback?state=st", follow_redirects=False)
    assert res.status_code == 307 and res.headers["location"].endswith("status=denied")

    # 2) Wrong Google user
    oauth_svc.complete_gmail = AsyncMock(
        return_value={"user_info": {"id": "other-sub"}, "refresh_token": "rt", "scopes": [GMAIL_READONLY_SCOPE]}
    )
    with (
        patch("lee_backend_v2.routers.auth.get_oauth_service", return_value=oauth_svc),
        patch("lee_backend_v2.routers.auth.get_db_transaction_session", return_value=_ctx(session)),
    ):
        res = _client().get("/auth/google/callback?state=st", follow_redirects=False)
    assert res.headers["location"].endswith("status=mismatch")

    # 3) Happy path
    session.execute.return_value = _scalar(oauth_row)
    oauth_svc.complete_gmail = AsyncMock(
        return_value={
            "user_info": {"id": "sub-1", "email": "me@gmail.com"},
            "refresh_token": "plain-refresh",
            "scopes": ["openid", GMAIL_READONLY_SCOPE],
        }
    )
    with (
        patch("lee_backend_v2.routers.auth.get_oauth_service", return_value=oauth_svc),
        patch("lee_backend_v2.routers.auth.get_db_transaction_session", return_value=_ctx(session)),
        patch("lee_backend_v2.routers.auth.encrypt_token", return_value="CIPHERTEXT"),
    ):
        res = _client().get("/auth/google/callback?state=st", follow_redirects=False)
    assert res.headers["location"].endswith("status=connected")
    assert oauth_row.refresh_token_enc == "CIPHERTEXT"
    assert oauth_row.gmail_status == "connected"
    assert oauth_row.google_email == "me@gmail.com"


def test_gmail_disconnect_wipes_token_and_revokes():
    oauth_row = SimpleNamespace(
        refresh_token_enc="CIPHER",
        granted_scopes=GMAIL_READONLY_SCOPE,
        gmail_status="connected",
        gmail_connected_at=datetime.now(timezone.utc),
    )
    session = AsyncMock()
    session.execute.side_effect = [
        _scalar(SimpleNamespace(id="acc1")),
        _scalar(oauth_row),
        MagicMock(),  # DELETE OpportunityEmailContext
    ]
    revoke = AsyncMock()
    with (
        patch("lee_backend_v2.routers.auth.get_db_transaction_session", return_value=_ctx(session)),
        patch("lee_backend_v2.routers.auth.decrypt_token", return_value="plain-refresh"),
        patch("lee_backend_v2.routers.auth.revoke_gmail_token", revoke),
    ):
        res = _client().delete("/auth/google/gmail")
    assert res.status_code == 200
    assert oauth_row.refresh_token_enc is None
    assert oauth_row.gmail_status is None
    revoke.assert_awaited_once_with("plain-refresh")


def test_users_info_exposes_google_and_gmail_flags():
    from lee_shared.services.integrations import IntegrationKey

    user = SimpleNamespace(
        id="u1",
        sf_connection_token="sf-tok",
        sf_instance_url="https://acme.my.salesforce.com",
        org_id="org1",
        modjo_account_id=None,
        onboarding_completed_at=datetime.now(timezone.utc),
        created_at=datetime.now(timezone.utc),
        account=SimpleNamespace(id="acc1"),
    )
    oauth = SimpleNamespace(
        gmail_status="connected",
        refresh_token_enc="enc",
        granted_scopes=GMAIL_READONLY_SCOPE,
        google_email="me@gmail.com",
    )
    session = AsyncMock()
    session.execute.side_effect = [_scalar(user), _scalar(oauth)]
    view = [
        {"key": k.value, "is_enabled": True, "is_available": True, "coming_soon": False}
        for k in IntegrationKey
    ]
    with (
        patch("lee_backend_v2.routers.users.get_db_read_session", return_value=_ctx(session)),
        patch("lee_backend_v2.routers.users.resolve_integration_view", AsyncMock(return_value=view)),
    ):
        res = _client().get("/users/info")

    assert res.status_code == 200
    body = res.json()
    assert body["isConnectedToSF"] is True
    assert body["hasGoogleAccount"] is True
    assert body["hasGmailAccess"] is True
    assert body["gmailReauthRequired"] is False
    assert body["gmailAccount"] == "me@gmail.com"


def test_google_login_callback_activates_gmail_for_new_and_existing_users():
    from lee_backend_v2.services.oauth import OAuthService

    assert GMAIL_READONLY_SCOPE in OAuthService.SCOPES

    # 1) Existing Google-linked user signing in gets Gmail activated automatically
    existing_oauth = SimpleNamespace(
        id="oa-existing",
        account=SimpleNamespace(id="acc1", email="me@gmail.com"),
        refresh_token_enc=None,
        granted_scopes=None,
        google_email=None,
        gmail_status=None,
        gmail_connected_at=None,
    )
    oauth_svc = MagicMock()
    oauth_svc.peek_state.return_value = {"ext_id": "ext1"}
    oauth_svc.get_userinfo = AsyncMock(
        return_value=(
            "ext1",
            {
                "id": "sub-1",
                "email": "me@gmail.com",
                "given_name": "Jane",
                "family_name": "Doe",
                "refresh_token": "login-refresh-token",
                "scopes": ["openid", GMAIL_READONLY_SCOPE],
            },
        )
    )
    oauth_svc.get_linked_account = AsyncMock(return_value=existing_oauth)

    auth_svc = MagicMock()
    auth_svc.generate_tokens = AsyncMock(
        return_value={"access_token": "at", "refresh_token": "rt"}
    )

    session = AsyncMock()
    session.add = MagicMock()
    session.execute.return_value = _scalar(existing_oauth)

    with (
        patch("lee_backend_v2.routers.auth.get_oauth_service", return_value=oauth_svc),
        patch("lee_backend_v2.routers.auth.get_auth_service", return_value=auth_svc),
        patch("lee_backend_v2.routers.auth.get_db_transaction_session", return_value=_ctx(session)),
        patch("lee_backend_v2.routers.auth.encrypt_token", return_value="ENC-LOGIN-RT"),
    ):
        res = _client().get("/auth/google/callback?state=st", follow_redirects=False)

    assert res.status_code == 307
    assert "oauth-complete" in res.headers["location"]
    assert existing_oauth.refresh_token_enc == "ENC-LOGIN-RT"
    assert existing_oauth.gmail_status == "connected"
    assert existing_oauth.google_email == "me@gmail.com"
    assert GMAIL_READONLY_SCOPE in (existing_oauth.granted_scopes or "")

    # 2) First-time Google login creates OAuthAccount with Gmail already connected
    oauth_svc.get_linked_account = AsyncMock(return_value=None)
    account = SimpleNamespace(id="acc-new", email="me@gmail.com", email_verified=False)
    auth_svc.get_user = AsyncMock(return_value=account)
    added_objects = []
    session2 = AsyncMock()
    session2.add = MagicMock(side_effect=added_objects.append)

    with (
        patch("lee_backend_v2.routers.auth.get_oauth_service", return_value=oauth_svc),
        patch("lee_backend_v2.routers.auth.get_auth_service", return_value=auth_svc),
        patch("lee_backend_v2.routers.auth.get_db_transaction_session", return_value=_ctx(session2)),
        patch("lee_backend_v2.routers.auth.encrypt_token", return_value="ENC-NEW-RT"),
    ):
        res2 = _client().get("/auth/google/callback?state=st", follow_redirects=False)

    assert res2.status_code == 307
    created_oauth = next(obj for obj in added_objects if hasattr(obj, "gmail_status"))
    assert created_oauth.refresh_token_enc == "ENC-NEW-RT"
    assert created_oauth.gmail_status == "connected"
    assert created_oauth.google_email == "me@gmail.com"
    assert GMAIL_READONLY_SCOPE in (created_oauth.granted_scopes or "")


