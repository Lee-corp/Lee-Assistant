"""Authentication for the remote MCP server.

Claude, ChatGPT, and other MCP clients expect an OAuth 2.1 authorization server
with Dynamic Client Registration and discovery metadata. Rather than
re-implementing that flow, we let FastMCP's ``GoogleProvider`` act as the
authorization server (DCR + PKCE + discovery + consent) and use the user's
Google identity as the upstream login. FastMCP then issues audience-scoped JWTs
to the client and validates them on every request.

Configuration is reused from the app's global settings: the public URL comes
from ``app_url``, the upstream login from the shared Google OAuth credentials,
the token-signing key from the session secret, and OAuth state storage from the
database. Only ``MCP_DEV_TOKENS`` (static bearer tokens for local development)
is MCP-specific.
"""

from __future__ import annotations

import base64
import hashlib
import json
import logging
from pathlib import Path

from lee_shared.core.settings import Settings

logger = logging.getLogger(__name__)

# Path the MCP server is mounted at on the API. Used both for mounting and for
# the OAuth discovery metadata (the public URL is ``{app_url}/mcp``).
MCP_MOUNT_PATH = "/mcp"

# The MCP endpoint path inside the mounted FastMCP app. The FastMCP invariant is
# ``base_url + MCP_PATH == external MCP URL``.
MCP_PATH = "/"

# Scopes requested from the upstream Google OAuth app.
REQUIRED_SCOPES = ["openid", "email"]

# Dedicated table for MCP OAuth clients/tokens so state is shared across
# replicas and survives restarts.
_OAUTH_STORAGE_TABLE = "mcp_oauth_storage"


class McpAuthNotConfigured(RuntimeError):
    """Raised when the MCP server is enabled but has no usable auth provider."""


def mcp_public_base_url(settings: Settings) -> str:
    """Public base URL of the MCP server, derived from the global app URL.

    This is the URL FastMCP uses for OAuth operational endpoints and discovery;
    the MCP endpoint itself is ``{mcp_public_base_url}/`` (``MCP_PATH == "/"``).
    """
    return f"{settings.app_url.rstrip('/')}{MCP_MOUNT_PATH}"


def load_google_client_credentials(credentials_path: str) -> tuple[str, str]:
    """Read the client id/secret from the shared Google OAuth credentials file."""
    try:
        data = json.loads(Path(credentials_path).read_text())
    except (OSError, json.JSONDecodeError) as exc:
        raise McpAuthNotConfigured(
            f"Could not read Google OAuth credentials at '{credentials_path}'."
        ) from exc

    section = data.get("web") or data.get("installed") or data
    client_id = section.get("client_id")
    client_secret = section.get("client_secret")
    if not client_id or not client_secret:
        raise McpAuthNotConfigured(
            f"Google OAuth credentials at '{credentials_path}' are missing "
            "client_id/client_secret."
        )
    return client_id, client_secret


def _build_client_storage(settings: Settings):
    """Persistent, encrypted, network-accessible OAuth state storage.

    Reuses the app database so DCR registrations and upstream tokens are shared
    across replicas and survive restarts. Falls back to FastMCP's default store
    if the database settings/dependencies are unavailable.
    """
    db = getattr(settings, "db", None)
    if db is None:
        return None

    try:
        from cryptography.fernet import Fernet
        from key_value.aio.stores.postgresql import PostgreSQLStore
        from key_value.aio.wrappers.encryption import FernetEncryptionWrapper

        # SQLAlchemy's async URL uses the asyncpg driver; asyncpg wants the
        # plain scheme.
        url = str(db).replace("postgresql+asyncpg://", "postgresql://")
        fernet_key = base64.urlsafe_b64encode(
            hashlib.sha256(settings.session.secret.encode()).digest()
        )
        return FernetEncryptionWrapper(
            key_value=PostgreSQLStore(
                url=url,
                table_name=_OAUTH_STORAGE_TABLE,
                auto_create=True,
            ),
            fernet=Fernet(fernet_key),
        )
    except Exception:  # pragma: no cover - defensive; depends on env extras
        logger.exception(
            "Could not configure database-backed MCP OAuth storage; "
            "falling back to FastMCP's default store."
        )
        return None


def build_auth(settings: Settings):
    """Build the FastMCP auth provider from the app settings.

    Returns a ``StaticTokenVerifier`` when ``MCP_DEV_TOKENS`` is set (local
    development) and a ``GoogleProvider`` OAuth proxy otherwise.
    """
    if settings.mcp.dev_tokens:
        from fastmcp.server.auth.providers.jwt import StaticTokenVerifier

        try:
            tokens = json.loads(settings.mcp.dev_tokens)
        except json.JSONDecodeError as exc:
            raise McpAuthNotConfigured(
                "MCP_DEV_TOKENS must be valid JSON."
            ) from exc

        logger.warning("MCP server using static dev tokens (not for production).")
        return StaticTokenVerifier(tokens=tokens, required_scopes=REQUIRED_SCOPES)

    from fastmcp.server.auth.providers.google import GoogleProvider

    client_id, client_secret = load_google_client_credentials(
        settings.google_oauth.credentials_path
    )
    return GoogleProvider(
        client_id=client_id,
        client_secret=client_secret,
        base_url=mcp_public_base_url(settings),
        required_scopes=REQUIRED_SCOPES,
        jwt_signing_key=settings.session.secret,
        client_storage=_build_client_storage(settings),
    )


def mcp_well_known_routes(auth) -> list:
    """Discovery routes to mount at the application root.

    RFC 8414/9728 require OAuth discovery metadata at the origin root, but an
    OAuth-protected MCP app mounted under a prefix only serves them inside the
    mount. Mounting these at the root keeps the URLs the server advertises
    (and returns in the 401 challenge) actually reachable.
    """
    get_routes = getattr(auth, "get_well_known_routes", None)
    if get_routes is None:
        return []
    return list(get_routes(mcp_path=MCP_PATH))


__all__ = [
    "McpAuthNotConfigured",
    "MCP_MOUNT_PATH",
    "MCP_PATH",
    "REQUIRED_SCOPES",
    "build_auth",
    "mcp_public_base_url",
    "mcp_well_known_routes",
    "load_google_client_credentials",
]
