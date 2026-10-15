"""Authentication for the remote MCP server.

Claude, ChatGPT, and other MCP clients expect an OAuth 2.1 authorization server
with Dynamic Client Registration and discovery metadata. Rather than
re-implementing that flow, we let FastMCP's ``GoogleProvider`` act as the
authorization server (DCR + PKCE + discovery + consent) and use the user's
Google identity as the upstream login. FastMCP then issues audience-scoped JWTs
to the client and validates them on every request.

For local development (no Google app configured) a static bearer-token verifier
can be enabled with ``MCP_DEV_TOKENS``.
"""

from __future__ import annotations

import json
import logging

from lee_shared.core.settings import McpSettings

logger = logging.getLogger(__name__)


class McpAuthNotConfigured(RuntimeError):
    """Raised when the MCP server is enabled but has no usable auth provider."""


def _split_csv(value: str | None) -> list[str]:
    if not value:
        return []
    return [part.strip() for part in value.split(",") if part.strip()]


def build_auth(settings: McpSettings):
    """Build the FastMCP auth provider from settings.

    Returns either a ``StaticTokenVerifier`` (development) or a
    ``GoogleProvider`` (OAuth proxy), both accepted by ``FastMCP(auth=...)``.
    """
    if settings.dev_tokens:
        from fastmcp.server.auth.providers.jwt import StaticTokenVerifier

        try:
            tokens = json.loads(settings.dev_tokens)
        except json.JSONDecodeError as exc:  # pragma: no cover - config error
            raise McpAuthNotConfigured(
                "MCP_DEV_TOKENS must be valid JSON."
            ) from exc

        required_scopes = _split_csv(settings.required_scopes) or None
        logger.warning("MCP server using static dev tokens (not for production).")
        return StaticTokenVerifier(tokens=tokens, required_scopes=required_scopes)

    if not (settings.google_client_id and settings.public_base_url):
        raise McpAuthNotConfigured(
            "MCP requires MCP_GOOGLE_CLIENT_ID and MCP_PUBLIC_BASE_URL, "
            "or MCP_DEV_TOKENS for local development."
        )

    from fastmcp.server.auth.providers.google import GoogleProvider

    redirect_hosts = _split_csv(settings.allowed_redirect_hosts)
    if redirect_hosts:
        allowed_redirect_uris = [
            host if "*" in host else f"{host}*" for host in redirect_hosts
        ]
    else:
        allowed_redirect_uris = None

    kwargs: dict = {
        "client_id": settings.google_client_id,
        "base_url": settings.public_base_url,
        "required_scopes": _split_csv(settings.required_scopes) or ["openid", "email"],
    }
    if settings.google_client_secret:
        kwargs["client_secret"] = settings.google_client_secret
    if settings.jwt_signing_key:
        kwargs["jwt_signing_key"] = settings.jwt_signing_key
    if allowed_redirect_uris:
        kwargs["allowed_client_redirect_uris"] = allowed_redirect_uris

    return GoogleProvider(**kwargs)


__all__ = ["build_auth", "McpAuthNotConfigured"]
