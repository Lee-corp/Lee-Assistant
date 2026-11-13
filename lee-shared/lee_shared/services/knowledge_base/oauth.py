"""OAuth 2.0 support for remote MCP knowledge base integrations.

The existing ``mcp`` provider historically supported only static headers. This
module adds an ``auth.type = "oauth"`` mode to that same provider, so any
remote MCP server that advertises OAuth (Ringover Empower MCP, Google's Gmail
MCP server, ...) can be connected without introducing a new provider type.

The flow is deliberately server-side and multi-user:

1. The admin stores the MCP server URL and (optionally) a static OAuth client.
2. A user starts the connect flow; we discover the authorization server, do
   DCR when needed, and return an authorization URL to the extension.
3. The provider redirects back to our callback, where the code is exchanged and
   the tokens are stored encrypted per (knowledge base, user).
4. At agent run time the stored access token is injected as a bearer token and
   refreshed proactively / on 401.
"""

from __future__ import annotations

import base64
import hashlib
import json
import logging
import os
import re
import secrets
import time
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import urlencode, urljoin, urlparse, urlsplit, urlunsplit

import httpx
from jose import JWTError, jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from lee_shared.core.config import get_settings
from lee_shared.models import (
    KnowledgeBaseOAuthClient,
    KnowledgeBaseOAuthToken,
    OrganizationKnowledgeBase,
)

from .crypto import decrypt_secret, encrypt_secret

logger = logging.getLogger(__name__)

DEFAULT_TIMEOUT = 20.0
STATE_TTL_SECONDS = 600
REFRESH_SKEW_SECONDS = 60

_CONNECTED = "connected"
_NEEDS_RECONNECT = "needs_reconnect"


class McpOAuthError(Exception):
    """Base class for MCP OAuth failures."""


class McpOAuthNotConfigured(McpOAuthError):
    """The integration is not configured for OAuth or discovery failed."""


class McpOAuthReconnectRequired(McpOAuthError):
    """The user must (re)connect the integration before it can be used."""


def oauth_config(config: dict[str, Any] | None) -> dict[str, Any]:
    """Return the ``auth`` block of an MCP integration config."""
    auth = (config or {}).get("auth")
    return auth if isinstance(auth, dict) else {}


def is_oauth_config(config: dict[str, Any] | None) -> bool:
    return (oauth_config(config).get("type") or "none").strip().lower() == "oauth"


def server_url(config: dict[str, Any] | None) -> str:
    url = (config or {}).get("url")
    if not url:
        raise McpOAuthNotConfigured("MCP integration config requires a 'url'")
    return str(url)


def canonical_resource(url: str) -> str:
    """RFC 8707 resource indicator: absolute URL without a fragment."""
    parsed = urlsplit(url)
    return urlunsplit(
        parsed._replace(
            scheme=parsed.scheme.lower(),
            netloc=parsed.netloc.lower(),
            fragment="",
        )
    )


def resource_for(config: dict[str, Any]) -> str:
    auth = oauth_config(config)
    configured = auth.get("resource")
    return str(configured) if configured else canonical_resource(server_url(config))


def redirect_uri() -> str:
    settings = get_settings()
    configured = getattr(settings.knowledge_base_oauth, "redirect_uri", None)
    if configured:
        return configured
    return f"{settings.app_url.rstrip('/')}/knowledge-base/oauth/callback"


def _timeout() -> float:
    return float(getattr(get_settings().knowledge_base_oauth, "timeout_seconds", DEFAULT_TIMEOUT))


def _state_ttl() -> int:
    return int(getattr(get_settings().knowledge_base_oauth, "state_ttl_seconds", STATE_TTL_SECONDS))


def _refresh_skew() -> int:
    return int(
        getattr(get_settings().knowledge_base_oauth, "refresh_skew_seconds", REFRESH_SKEW_SECONDS)
    )


# ---------------------------------------------------------------------------
# State
# ---------------------------------------------------------------------------


def encode_state(
    *,
    user_id: str,
    knowledge_base_id: str,
    ext_id: str | None,
    code_verifier: str,
    redirect: str | None = None,
) -> str:
    settings = get_settings()
    return jwt.encode(
        {
            "sub": user_id,
            "kb": knowledge_base_id,
            "ext": ext_id,
            "verifier": code_verifier,
            "redirect": redirect,
            "nonce": secrets.token_urlsafe(16),
            "exp": time.time() + _state_ttl(),
        },
        settings.session.secret,
        algorithm="HS256",
    )


def decode_state(state: str) -> dict[str, Any]:
    settings = get_settings()
    try:
        payload = jwt.decode(state, settings.session.secret, algorithms=["HS256"])
    except JWTError as exc:
        raise McpOAuthNotConfigured("Invalid or expired OAuth state") from exc

    for key in ("sub", "kb", "verifier"):
        if not payload.get(key):
            raise McpOAuthNotConfigured("OAuth state is missing required fields")
    return payload


# ---------------------------------------------------------------------------
# Discovery
# ---------------------------------------------------------------------------


def _www_auth_resource_metadata(header: str | None) -> str | None:
    if not header:
        return None
    match = re.search(r'resource_metadata=(?:"([^"]+)"|([^\s,]+))', header)
    if not match:
        return None
    return match.group(1) or match.group(2)


def _prm_candidates(server_url_value: str, www_auth_url: str | None) -> list[str]:
    candidates: list[str] = []
    if www_auth_url:
        candidates.append(www_auth_url)

    parsed = urlparse(server_url_value)
    base = f"{parsed.scheme}://{parsed.netloc}"
    if parsed.path and parsed.path != "/":
        candidates.append(
            urljoin(base, f"/.well-known/oauth-protected-resource{parsed.path}")
        )
    candidates.append(urljoin(base, "/.well-known/oauth-protected-resource"))

    result: list[str] = []
    for candidate in candidates:
        if candidate not in result:
            result.append(candidate)
    return result


async def _get_json(
    client: httpx.AsyncClient, url: str, *, headers: dict[str, str] | None = None
) -> dict[str, Any] | None:
    try:
        response = await client.get(url, headers=headers)
    except httpx.HTTPError as exc:
        logger.debug("OAuth discovery request failed for %s: %s", url, exc)
        return None
    if response.status_code != 200:
        return None
    try:
        payload = response.json()
    except (ValueError, json.JSONDecodeError):
        return None
    return payload if isinstance(payload, dict) else None


async def discover_protected_resource(server_url_value: str) -> dict[str, Any]:
    """Discover the protected resource metadata (RFC 9728).

    Falls back to the server origin when the metadata document is absent, which
    keeps compatibility with MCP servers that only advertise an authorization
    server at their well-known root.
    """
    headers = {"Accept": "application/json, text/event-stream"}
    www_auth_url: str | None = None

    async with httpx.AsyncClient(timeout=_timeout(), follow_redirects=True) as client:
        try:
            response = await client.get(server_url_value, headers=headers)
            if response.status_code in (401, 403):
                www_auth_url = _www_auth_resource_metadata(
                    response.headers.get("www-authenticate")
                )
        except httpx.HTTPError:
            pass

        for url in _prm_candidates(server_url_value, www_auth_url):
            payload = await _get_json(client, url, headers={"Accept": "application/json"})
            if payload and payload.get("authorization_servers"):
                return payload

    parsed = urlparse(server_url_value)
    origin = f"{parsed.scheme}://{parsed.netloc}"
    return {"resource": canonical_resource(server_url_value), "authorization_servers": [origin]}


def _as_metadata_candidates(issuer: str) -> list[str]:
    issuer = issuer.rstrip("/")
    parsed = urlparse(issuer)
    origin = f"{parsed.scheme}://{parsed.netloc}"
    candidates = [
        f"{issuer}/.well-known/oauth-authorization-server",
        f"{issuer}/.well-known/openid-configuration",
    ]
    if parsed.path and parsed.path != "/":
        candidates.append(
            urljoin(origin, f"/.well-known/oauth-authorization-server{parsed.path}")
        )
        candidates.append(
            urljoin(origin, f"/.well-known/openid-configuration{parsed.path}")
        )
    candidates.append(urljoin(origin, "/.well-known/oauth-authorization-server"))

    result: list[str] = []
    for candidate in candidates:
        if candidate not in result:
            result.append(candidate)
    return result


async def discover_authorization_server(prm: dict[str, Any]) -> dict[str, Any]:
    """Fetch authorization-server metadata (RFC 8414 / OIDC discovery)."""
    servers = prm.get("authorization_servers") or []
    issuer = str(servers[0]) if servers else ""

    async with httpx.AsyncClient(timeout=_timeout(), follow_redirects=True) as client:
        for url in _as_metadata_candidates(issuer):
            payload = await _get_json(client, url, headers={"Accept": "application/json"})
            if not payload:
                continue
            if payload.get("authorization_endpoint") and payload.get("token_endpoint"):
                return payload

    raise McpOAuthNotConfigured(
        f"Could not discover OAuth authorization server metadata for issuer '{issuer}'"
    )


async def discover(config: dict[str, Any]) -> dict[str, Any]:
    """Discover protected-resource and authorization-server metadata."""
    auth = oauth_config(config)

    # Fully explicit endpoints are useful for providers whose discovery is
    # incomplete (and make local/testing setups deterministic).
    if auth.get("authorization_endpoint") and auth.get("token_endpoint"):
        metadata: dict[str, Any] = {
            "issuer": auth.get("issuer"),
            "authorization_endpoint": auth["authorization_endpoint"],
            "token_endpoint": auth["token_endpoint"],
            "registration_endpoint": auth.get("registration_endpoint"),
            "revocation_endpoint": auth.get("revocation_endpoint"),
        }
    else:
        if auth.get("authorization_server"):
            prm = {"authorization_servers": [auth["authorization_server"]]}
        else:
            prm = await discover_protected_resource(server_url(config))
        metadata = await discover_authorization_server(prm)

    # Explicit overrides win over discovery.
    for key in (
        "issuer",
        "authorization_endpoint",
        "token_endpoint",
        "registration_endpoint",
        "revocation_endpoint",
    ):
        if auth.get(key):
            metadata[key] = auth[key]

    return metadata


# ---------------------------------------------------------------------------
# Client registration
# ---------------------------------------------------------------------------


def _config_client_credentials(auth: dict[str, Any]) -> tuple[str | None, str | None]:
    client = auth.get("client") if isinstance(auth.get("client"), dict) else {}
    client_id = auth.get("client_id") or client.get("client_id")
    secret_ref = auth.get("client_secret_ref") or client.get("client_secret_ref")
    secret = auth.get("client_secret") or client.get("client_secret")
    if secret_ref:
        secret = os.environ.get(str(secret_ref))
        if secret is None:
            logger.warning("OAuth client secret environment variable '%s' is not set", secret_ref)
    return (str(client_id) if client_id else None, str(secret) if secret else None)


def _config_scopes(auth: dict[str, Any]) -> list[str]:
    scopes = auth.get("scopes")
    if isinstance(scopes, str):
        return scopes.split()
    if isinstance(scopes, list):
        return [str(scope) for scope in scopes]
    return []


def _token_auth_method(auth: dict[str, Any], *, has_secret: bool = False) -> str:
    configured = auth.get("token_endpoint_auth_method")
    if configured:
        return str(configured)
    return "client_secret_post" if has_secret else "none"


async def register_client(
    *,
    metadata: dict[str, Any],
    redirect_uri_value: str,
    auth: dict[str, Any],
) -> dict[str, Any]:
    endpoint = metadata.get("registration_endpoint")
    if not endpoint:
        raise McpOAuthNotConfigured(
            "The MCP server does not advertise a registration endpoint and no "
            "static OAuth client was configured"
        )

    scopes = _config_scopes(auth)
    body: dict[str, Any] = {
        "client_name": auth.get("client_name") or "Lee Assistant",
        "redirect_uris": [redirect_uri_value],
        "grant_types": ["authorization_code", "refresh_token"],
        "response_types": ["code"],
        "token_endpoint_auth_method": "none",
    }
    if scopes:
        body["scope"] = " ".join(scopes)
    if isinstance(auth.get("additional_client_metadata"), dict):
        body.update(auth["additional_client_metadata"])

    async with httpx.AsyncClient(timeout=_timeout()) as client:
        response = await client.post(str(endpoint), json=body)
        response.raise_for_status()
        payload = response.json()

    if not payload.get("client_id"):
        raise McpOAuthNotConfigured("Dynamic client registration returned no client_id")
    return payload


async def ensure_client(
    session: AsyncSession,
    integration: OrganizationKnowledgeBase,
) -> KnowledgeBaseOAuthClient:
    """Load or create the OAuth client registration for an integration."""
    config = integration.config or {}
    auth = oauth_config(config)
    if not is_oauth_config(config):
        raise McpOAuthNotConfigured("Integration is not configured for OAuth")

    url = server_url(config)
    existing = (
        await session.execute(
            select(KnowledgeBaseOAuthClient).where(
                KnowledgeBaseOAuthClient.knowledge_base_id == integration.id
            )
        )
    ).scalar_one_or_none()

    if (
        existing is not None
        and existing.server_url == url
        and existing.client_id
        and (existing.authorization_endpoint and existing.token_endpoint)
    ):
        return existing

    client_id, client_secret = _config_client_credentials(auth)
    metadata: dict[str, Any] = {}
    registered: dict[str, Any] = {}

    if client_id:
        metadata = await discover(config)
    else:
        metadata = await discover(config)
        registered = await register_client(
            metadata=metadata,
            redirect_uri_value=redirect_uri(),
            auth=auth,
        )
        client_id = str(registered["client_id"])
        client_secret = registered.get("client_secret")

    scopes = _config_scopes(auth)
    if not scopes and metadata.get("scopes_supported"):
        scopes = [str(scope) for scope in metadata["scopes_supported"]]

    row = existing or KnowledgeBaseOAuthClient(knowledge_base_id=integration.id)
    row.server_url = url
    row.issuer = metadata.get("issuer")
    row.authorization_endpoint = metadata.get("authorization_endpoint")
    row.token_endpoint = metadata.get("token_endpoint")
    row.registration_endpoint = metadata.get("registration_endpoint")
    row.revocation_endpoint = metadata.get("revocation_endpoint")
    row.client_id = client_id
    # The admin API strips plaintext secrets from ``config`` and stores them on
    # this row, so keep the existing encrypted secret when config has none.
    if client_secret:
        row.client_secret_encrypted = encrypt_secret(client_secret)
    elif existing is None or not existing.client_secret_encrypted:
        row.client_secret_encrypted = encrypt_secret(client_secret)

    has_secret = bool(
        client_secret or (existing is not None and existing.client_secret_encrypted)
    )
    row.token_endpoint_auth_method = (
        auth.get("token_endpoint_auth_method")
        or registered.get("token_endpoint_auth_method")
        or (existing.token_endpoint_auth_method if existing is not None else None)
        or _token_auth_method(auth, has_secret=has_secret)
    )
    row.scopes = scopes
    row.extra_authorization_params = dict(auth.get("extra_authorization_params") or {})
    row.metadata_json = metadata

    session.add(row)
    await session.flush()
    return row


async def reset_client(session: AsyncSession, knowledge_base_id: str) -> None:
    """Drop a cached client registration (e.g. after the config URL changed)."""
    row = (
        await session.execute(
            select(KnowledgeBaseOAuthClient).where(
                KnowledgeBaseOAuthClient.knowledge_base_id == knowledge_base_id
            )
        )
    ).scalar_one_or_none()
    if row is not None:
        await session.delete(row)


# ---------------------------------------------------------------------------
# Authorization / token exchange
# ---------------------------------------------------------------------------


def _pkce_pair() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(64)[:96]
    digest = hashlib.sha256(verifier.encode()).digest()
    challenge = base64.urlsafe_b64encode(digest).decode().rstrip("=")
    return verifier, challenge


def build_authorization_url(
    client: KnowledgeBaseOAuthClient,
    *,
    state: str,
    code_verifier: str,
    config: dict[str, Any],
) -> str:
    if not client.authorization_endpoint or not client.client_id:
        raise McpOAuthNotConfigured("OAuth client registration is incomplete")

    challenge = (
        base64.urlsafe_b64encode(hashlib.sha256(code_verifier.encode()).digest())
        .decode()
        .rstrip("=")
    )

    auth = oauth_config(config)
    params: dict[str, Any] = {
        "response_type": "code",
        "client_id": client.client_id,
        "redirect_uri": redirect_uri(),
        "state": state,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        "resource": resource_for(config),
    }
    if client.scopes:
        params["scope"] = " ".join(client.scopes)

    params.update(client.extra_authorization_params or {})
    params.update(auth.get("extra_authorization_params") or {})
    return f"{client.authorization_endpoint}?{urlencode(params)}"


def generate_pkce() -> tuple[str, str]:
    """Return ``(verifier, challenge)`` for the authorization flow."""
    return _pkce_pair()


def _token_auth(
    client: KnowledgeBaseOAuthClient,
) -> tuple[dict[str, str], dict[str, str]]:
    """Build headers/body auth for the token endpoint."""
    method = (client.token_endpoint_auth_method or "none").lower()
    secret = decrypt_secret(client.client_secret_encrypted)
    headers: dict[str, str] = {}
    body: dict[str, str] = {}

    if method == "client_secret_basic" and secret and client.client_id:
        credentials = f"{client.client_id}:{secret}".encode()
        headers["Authorization"] = "Basic " + base64.b64encode(credentials).decode()
    elif method == "client_secret_post" and secret:
        body["client_secret"] = secret

    return headers, body


def _scopes_from_response(token_data: dict[str, Any], fallback: list[str]) -> list[str]:
    scope = token_data.get("scope")
    if isinstance(scope, str) and scope.strip():
        return scope.split()
    if isinstance(scope, list):
        return [str(item) for item in scope]
    return list(fallback or [])


async def _store_token_response(
    session: AsyncSession,
    *,
    knowledge_base_id: str,
    token_data: dict[str, Any],
    config: dict[str, Any],
    user_id: str | None = None,
) -> KnowledgeBaseOAuthToken:
    if user_id is None:
        raise McpOAuthNotConfigured("A user is required to store OAuth tokens")

    row = (
        await session.execute(
            select(KnowledgeBaseOAuthToken).where(
                KnowledgeBaseOAuthToken.knowledge_base_id == knowledge_base_id,
                KnowledgeBaseOAuthToken.user_id == user_id,
            )
        )
    ).scalar_one_or_none()
    if row is None:
        row = KnowledgeBaseOAuthToken(
            knowledge_base_id=knowledge_base_id,
            user_id=user_id,
        )

    expires_in = token_data.get("expires_in")
    expires_at = None
    if expires_in is not None:
        try:
            expires_at = datetime.now(timezone.utc) + timedelta(seconds=int(expires_in))
        except (TypeError, ValueError):
            expires_at = None

    fallback_scopes = []
    client_row = (
        await session.execute(
            select(KnowledgeBaseOAuthClient).where(
                KnowledgeBaseOAuthClient.knowledge_base_id == knowledge_base_id
            )
        )
    ).scalar_one_or_none()
    if client_row is not None:
        fallback_scopes = list(client_row.scopes or [])

    row.access_token_encrypted = encrypt_secret(str(token_data["access_token"]))
    if token_data.get("refresh_token"):
        row.refresh_token_encrypted = encrypt_secret(str(token_data["refresh_token"]))
    row.token_type = str(token_data.get("token_type") or "Bearer")
    row.scopes = _scopes_from_response(token_data, fallback_scopes)
    row.expires_at = expires_at
    row.resource = resource_for(config)
    row.status = _CONNECTED
    row.last_error = None

    session.add(row)
    await session.flush()
    return row


async def exchange_code_for_user(
    session: AsyncSession,
    client: KnowledgeBaseOAuthClient,
    *,
    user_id: str,
    code: str,
    code_verifier: str,
    config: dict[str, Any],
) -> KnowledgeBaseOAuthToken:
    """Exchange a code and persist the resulting tokens for a user."""
    if not client.token_endpoint or not client.client_id:
        raise McpOAuthNotConfigured("OAuth client registration is incomplete")

    headers, auth_body = _token_auth(client)
    data = {
        "grant_type": "authorization_code",
        "code": code,
        "redirect_uri": redirect_uri(),
        "client_id": client.client_id,
        "code_verifier": code_verifier,
        "resource": resource_for(config),
        **auth_body,
    }

    async with httpx.AsyncClient(timeout=_timeout()) as http:
        response = await http.post(
            client.token_endpoint,
            data=data,
            headers={"Accept": "application/json", **headers},
        )

    if response.status_code not in (200, 201):
        raise McpOAuthNotConfigured(
            f"OAuth token exchange failed ({response.status_code}): {response.text[:300]}"
        )

    token_data = response.json()
    if not token_data.get("access_token"):
        raise McpOAuthNotConfigured("OAuth token exchange returned no access token")

    return await _store_token_response(
        session,
        knowledge_base_id=client.knowledge_base_id,
        user_id=user_id,
        token_data=token_data,
        config=config,
    )


async def refresh_access_token(
    session: AsyncSession,
    client: KnowledgeBaseOAuthClient,
    token: KnowledgeBaseOAuthToken,
    *,
    config: dict[str, Any],
) -> str:
    refresh = decrypt_secret(token.refresh_token_encrypted)
    if not refresh or not client.token_endpoint or not client.client_id:
        token.status = _NEEDS_RECONNECT
        token.last_error = "No refresh token available"
        session.add(token)
        await session.flush()
        raise McpOAuthReconnectRequired("The integration must be reconnected")

    headers, auth_body = _token_auth(client)
    data = {
        "grant_type": "refresh_token",
        "refresh_token": refresh,
        "client_id": client.client_id,
        "resource": resource_for(config),
        **auth_body,
    }

    async with httpx.AsyncClient(timeout=_timeout()) as http:
        response = await http.post(
            client.token_endpoint,
            data=data,
            headers={"Accept": "application/json", **headers},
        )

    if response.status_code in (400, 401, 403):
        token.status = _NEEDS_RECONNECT
        token.last_error = response.text[:500]
        token.access_token_encrypted = None
        token.refresh_token_encrypted = None
        session.add(token)
        await session.flush()
        raise McpOAuthReconnectRequired(
            f"OAuth refresh failed ({response.status_code}); reconnect required"
        )

    if response.status_code not in (200, 201):
        raise McpOAuthError(
            f"OAuth refresh failed ({response.status_code}): {response.text[:300]}"
        )

    refreshed = response.json()
    if not refreshed.get("access_token"):
        raise McpOAuthError("OAuth refresh returned no access token")

    # Providers may omit the refresh token when it is not rotated.
    if not refreshed.get("refresh_token"):
        refreshed["refresh_token"] = refresh
    if not refreshed.get("scope"):
        refreshed["scope"] = token.scopes

    await _store_token_response(
        session,
        knowledge_base_id=client.knowledge_base_id,
        user_id=token.user_id,
        token_data=refreshed,
        config=config,
    )
    return str(refreshed["access_token"])


async def has_connection(
    session: AsyncSession, knowledge_base_id: str, user_id: str
) -> bool:
    """Whether a user has a usable token row, without refreshing it.

    The agent toolset uses this cheap check before advertising an integration.
    The actual token (and any refresh) is resolved by the runtime auth object,
    which owns its own transaction.
    """
    token = (
        await session.execute(
            select(KnowledgeBaseOAuthToken).where(
                KnowledgeBaseOAuthToken.knowledge_base_id == knowledge_base_id,
                KnowledgeBaseOAuthToken.user_id == user_id,
            )
        )
    ).scalar_one_or_none()
    return bool(
        token is not None
        and token.status == _CONNECTED
        and (token.access_token_encrypted or token.refresh_token_encrypted)
    )


async def get_valid_access_token(
    session: AsyncSession,
    integration: OrganizationKnowledgeBase,
    user_id: str,
    *,
    force_refresh: bool = False,
) -> tuple[str, KnowledgeBaseOAuthToken]:
    """Return a usable access token for a user, refreshing when needed."""
    token = (
        await session.execute(
            select(KnowledgeBaseOAuthToken).where(
                KnowledgeBaseOAuthToken.knowledge_base_id == integration.id,
                KnowledgeBaseOAuthToken.user_id == user_id,
            )
        )
    ).scalar_one_or_none()

    if token is None or token.status != _CONNECTED:
        raise McpOAuthReconnectRequired("The integration is not connected for this user")

    client = (
        await session.execute(
            select(KnowledgeBaseOAuthClient).where(
                KnowledgeBaseOAuthClient.knowledge_base_id == integration.id
            )
        )
    ).scalar_one_or_none()
    if client is None:
        token.status = _NEEDS_RECONNECT
        token.last_error = "OAuth client registration is missing"
        session.add(token)
        await session.flush()
        raise McpOAuthReconnectRequired("The integration must be reconnected")

    now = datetime.now(timezone.utc)
    expires_at = token.expires_at
    if expires_at is not None and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    needs_refresh = force_refresh or (
        expires_at is not None and expires_at <= now + timedelta(seconds=_refresh_skew())
    )

    access = decrypt_secret(token.access_token_encrypted)
    if needs_refresh or not access:
        access = await refresh_access_token(
            session, client, token, config=integration.config or {}
        )

    if not access:
        raise McpOAuthReconnectRequired("The integration must be reconnected")
    return access, token


async def connection_status(
    session: AsyncSession, integration: OrganizationKnowledgeBase, user_id: str
) -> dict[str, Any]:
    token = (
        await session.execute(
            select(KnowledgeBaseOAuthToken).where(
                KnowledgeBaseOAuthToken.knowledge_base_id == integration.id,
                KnowledgeBaseOAuthToken.user_id == user_id,
            )
        )
    ).scalar_one_or_none()

    if token is None:
        return {
            "connected": False,
            "status": "not_connected",
            "expires_at": None,
            "scopes": [],
        }

    return {
        "connected": token.status == _CONNECTED and bool(
            token.access_token_encrypted or token.refresh_token_encrypted
        ),
        "status": token.status,
        "expires_at": token.expires_at.isoformat() if token.expires_at else None,
        "scopes": list(token.scopes or []),
    }


async def revoke_and_delete(
    session: AsyncSession, integration: OrganizationKnowledgeBase, user_id: str
) -> None:
    token = (
        await session.execute(
            select(KnowledgeBaseOAuthToken).where(
                KnowledgeBaseOAuthToken.knowledge_base_id == integration.id,
                KnowledgeBaseOAuthToken.user_id == user_id,
            )
        )
    ).scalar_one_or_none()
    if token is None:
        return

    client = (
        await session.execute(
            select(KnowledgeBaseOAuthClient).where(
                KnowledgeBaseOAuthClient.knowledge_base_id == integration.id
            )
        )
    ).scalar_one_or_none()

    refresh = decrypt_secret(token.refresh_token_encrypted)
    if client is not None and client.revocation_endpoint and refresh:
        headers, auth_body = _token_auth(client)
        try:
            async with httpx.AsyncClient(timeout=_timeout()) as http:
                await http.post(
                    client.revocation_endpoint,
                    data={
                        "token": refresh,
                        "token_type_hint": "refresh_token",
                        "client_id": client.client_id,
                        **auth_body,
                    },
                    headers={"Accept": "application/json", **headers},
                )
        except httpx.HTTPError:
            logger.exception("OAuth token revocation failed for knowledge base %s", integration.id)

    await session.delete(token)


__all__ = [
    "McpOAuthError",
    "McpOAuthNotConfigured",
    "McpOAuthReconnectRequired",
    "build_authorization_url",
    "canonical_resource",
    "connection_status",
    "decode_state",
    "discover",
    "encode_state",
    "ensure_client",
    "exchange_code_for_user",
    "generate_pkce",
    "get_valid_access_token",
    "has_connection",
    "is_oauth_config",
    "oauth_config",
    "redirect_uri",
    "refresh_access_token",
    "reset_client",
    "resource_for",
    "revoke_and_delete",
    "server_url",
]
