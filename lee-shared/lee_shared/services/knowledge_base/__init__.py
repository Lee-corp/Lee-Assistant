"""Provider adapters for per-organization knowledge base integrations.

These adapters are shared by the API backend (which exposes them to the agent)
and the admin backend (which uses them to test an integration), so the
provider-specific logic lives in one place.
"""

from .config import get_knowledge_base_configs, provider_type_value, validate_http_url
from .http_provider import retrieve as http_retrieve
from .mcp_toolsets import build_mcp_toolset, discover_tools
from .oauth import (
    McpOAuthError,
    McpOAuthNotConfigured,
    McpOAuthReconnectRequired,
    build_authorization_url,
    connection_status,
    decode_state,
    discover,
    encode_state,
    ensure_client,
    exchange_code_for_user,
    generate_pkce,
    get_valid_access_token,
    has_connection,
    is_oauth_config,
    oauth_config,
    redirect_uri,
    refresh_access_token,
    reset_client,
    resource_for,
    revoke_and_delete,
    server_url,
)

__all__ = [
    "get_knowledge_base_configs",
    "provider_type_value",
    "validate_http_url",
    "http_retrieve",
    "build_mcp_toolset",
    "discover_tools",
    "McpOAuthError",
    "McpOAuthNotConfigured",
    "McpOAuthReconnectRequired",
    "build_authorization_url",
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
