"""Authentication for the remote MCP server.

Claude, ChatGPT, and other MCP clients expect an OAuth 2.1 authorization server
with Dynamic Client Registration and discovery metadata. Rather than
re-implementing that flow, we let FastMCP's ``GoogleProvider`` act as the
authorization server (DCR + PKCE + discovery + consent) and use the user's
Google identity as the upstream login. FastMCP then issues audience-scoped JWTs
to the client and validates them on every request.

Configuration is reused from the app's global settings: the public URL comes
from ``app_url``, the upstream login from the shared Google OAuth credentials,
and the token-signing key from the session secret. Only ``MCP_DEV_TOKENS``
(static bearer tokens for local development) is MCP-specific.
"""

from __future__ import annotations

import json
import logging
from pathlib import Path

from lee_shared.core.settings import Settings

logger = logging.getLogger(__name__)

# Path the MCP server is mounted at on the API. Used both for mounting and for
# the OAuth discovery metadata (the public URL is ``{app_url}/mcp``).
MCP_MOUNT_PATH = "/mcp"

# Scopes requested from the upstream Google OAuth app.
REQUIRED_SCOPES = ["openid", "email"]


class McpAuthNotConfigured(RuntimeError):
    """Raised when the MCP server is enabled but has no usable auth provider."""


def mcp_public_base_url(settings: Settings) -> str:
    """Public URL of the MCP endpoint, derived from the global app URL."""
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
    )


__all__ = [
    "McpAuthNotConfigured",
    "MCP_MOUNT_PATH",
    "REQUIRED_SCOPES",
    "build_auth",
    "mcp_public_base_url",
    "load_google_client_credentials",
]
