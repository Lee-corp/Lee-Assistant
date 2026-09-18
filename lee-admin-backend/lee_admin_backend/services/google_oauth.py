import asyncio
import secrets
import time

from fastapi import HTTPException, status
from google_auth_oauthlib.flow import Flow
from googleapiclient.discovery import build
from jose import JWTError, jwt

from lee_shared.core.config import get_settings

SCOPES = [
    "openid",
    "https://www.googleapis.com/auth/userinfo.profile",
    "https://www.googleapis.com/auth/userinfo.email",
]

STATE_EXPIRATION_SECONDS = 300


def _get_flow() -> Flow:
    settings = get_settings()
    return Flow.from_client_secrets_file(
        settings.google_oauth.credentials_path,
        scopes=SCOPES,
        redirect_uri=f"{settings.app_url}/auth/google/callback",
    )


def _make_state() -> str:
    settings = get_settings()
    return jwt.encode(
        {
            "nonce": secrets.token_urlsafe(16),
            "code_verifier": secrets.token_urlsafe(16),
            "exp": time.time() + STATE_EXPIRATION_SECONDS,
        },
        settings.session.secret,
        algorithm="HS256",
    )


def _decode_state(state: str) -> str:
    settings = get_settings()
    try:
        payload = jwt.decode(state, settings.session.secret, algorithms=["HS256"])
        return payload["code_verifier"]
    except (JWTError, KeyError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired state parameter",
        )


def authorization_url() -> str:
    flow = _get_flow()
    state = _make_state()
    flow.code_verifier = _decode_state(state)
    url, _ = flow.authorization_url(
        state=state,
        access_type="online",
        prompt="select_account",
    )
    return url


def _exchange_code_sync(url: str, state: str) -> dict:
    flow = _get_flow()
    flow.code_verifier = _decode_state(state)
    try:
        flow.fetch_token(authorization_response=url, state=state)
        return build("oauth2", "v2", credentials=flow.credentials).userinfo().get().execute()
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Google authentication failed: {e}",
        )


async def exchange_code(url: str, state: str) -> dict:
    return await asyncio.to_thread(_exchange_code_sync, url, state)
