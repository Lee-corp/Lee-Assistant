import asyncio
import base64
import hashlib
import logging
import secrets
from collections import defaultdict
from urllib.parse import urlencode

import httpx

from lee_shared.core.config import get_settings

logger = logging.getLogger(__name__)

SF_LOGIN_URL = "https://login.salesforce.com"
SF_AUTH_ENDPOINT = f"{SF_LOGIN_URL}/services/oauth2/authorize"
SF_TOKEN_ENDPOINT = f"{SF_LOGIN_URL}/services/oauth2/token"


def generate_pkce_pair() -> tuple[str, str]:
    """Generate a PKCE code_verifier and code_challenge pair."""
    code_verifier = secrets.token_urlsafe(64)
    digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
    code_challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return code_verifier, code_challenge


def get_authorization_url(state: str, code_challenge: str) -> str:
    """Build the Salesforce OAuth2 authorization URL with PKCE."""
    settings = get_settings()
    params = {
        "response_type": "code",
        "client_id": settings.salesforce.client_id,
        "redirect_uri": settings.salesforce.redirect_uri,
        "scope": "api refresh_token offline_access",
        "state": state,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
    }
    return f"{SF_AUTH_ENDPOINT}?{urlencode(params)}"


async def exchange_code_for_tokens(code: str, code_verifier: str) -> dict:
    """Exchange an authorization code for access/refresh tokens with PKCE."""
    settings = get_settings()
    async with httpx.AsyncClient() as client:
        response = await client.post(
            SF_TOKEN_ENDPOINT,
            data={
                "grant_type": "authorization_code",
                "code": code,
                "client_id": settings.salesforce.client_id,
                "client_secret": settings.salesforce.client_secret,
                "redirect_uri": settings.salesforce.redirect_uri,
                "code_verifier": code_verifier,
            },
        )
        response.raise_for_status()
        return response.json()


async def refresh_access_token(refresh_token: str) -> dict:
    """Exchange a Salesforce refresh token for a fresh access token."""
    settings = get_settings()
    async with httpx.AsyncClient(timeout=15) as client:
        response = await client.post(
            SF_TOKEN_ENDPOINT,
            data={
                "grant_type": "refresh_token",
                "refresh_token": refresh_token,
                "client_id": settings.salesforce.client_id,
                "client_secret": settings.salesforce.client_secret,
            },
        )
        response.raise_for_status()
        return response.json()


# In-memory store for PKCE code verifiers, keyed by user_id.
# Short-lived: entries are created at /auth/salesforce and consumed at the callback.
_pkce_store: dict[str, str] = {}


def store_code_verifier(user_id: str, code_verifier: str):
    _pkce_store[user_id] = code_verifier


def pop_code_verifier(user_id: str) -> str | None:
    return _pkce_store.pop(user_id, None)


class SFConnectionEventEmitter:
    """Simple async event emitter for SF connection events."""

    def __init__(self):
        self._listeners: dict[str, list[asyncio.Future]] = defaultdict(list)

    def wait_for_connection(self, user_id: str) -> asyncio.Future:
        """Return a future that resolves when the given user connects to SF."""
        loop = asyncio.get_event_loop()
        future = loop.create_future()
        self._listeners[user_id].append(future)
        return future

    def emit_connected(self, user_id: str):
        """Signal that a user has connected to SF."""
        futures = self._listeners.pop(user_id, [])
        for future in futures:
            if not future.done():
                future.set_result(True)


sf_connection_events = SFConnectionEventEmitter()
