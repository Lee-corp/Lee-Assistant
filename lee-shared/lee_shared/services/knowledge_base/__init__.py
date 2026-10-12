"""Provider adapters for per-organization knowledge base integrations.

These adapters are shared by the API backend (which exposes them to the agent)
and the admin backend (which uses them to test an integration), so the
provider-specific logic lives in one place.
"""

from .config import get_knowledge_base_configs, provider_type_value, validate_http_url
from .http_provider import retrieve as http_retrieve
from .mcp_toolsets import build_mcp_toolset, discover_tools

__all__ = [
    "get_knowledge_base_configs",
    "provider_type_value",
    "validate_http_url",
    "http_retrieve",
    "build_mcp_toolset",
    "discover_tools",
]
