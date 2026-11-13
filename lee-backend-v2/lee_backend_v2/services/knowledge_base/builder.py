import logging
import re
from typing import Any

from pydantic_ai import AbstractToolset, FunctionToolset, PrefixedToolset
from pydantic_ai.toolsets import FilteredToolset
from sqlalchemy import select

from lee_shared.models import Opportunity
from lee_shared.services.knowledge_base import (
    build_mcp_toolset,
    get_knowledge_base_configs,
    has_connection,
    http_retrieve,
    is_oauth_config,
    provider_type_value,
)

from .oauth_auth import McpOAuthAuth
from .recording import RecordingToolset, record_retrieval

logger = logging.getLogger(__name__)


def _slug(name: str | None) -> str:
    slug = re.sub(r"[^a-z0-9]+", "_", (name or "kb").lower()).strip("_")
    return slug or "kb"


def _tool_prefix(integration: Any) -> str:
    """Unique tool-name prefix for an integration.

    Two integrations can share a display name (or slug to the same value), so a
    stable discriminator derived from the config id is appended to avoid tool
    name collisions when several integrations are attached in one run.
    """
    slug = _slug(getattr(integration, "name", None))
    discriminator = _slug(str(getattr(integration, "id", "") or ""))[:8]
    return f"kb_{slug}_{discriminator}" if discriminator else f"kb_{slug}"


async def load_opportunity_context(session: Any, opportunity_id: str | None) -> dict[str, Any]:
    """Load the opportunity fields that can be referenced from a prompt template."""
    if not opportunity_id:
        return {}
    opp = (
        await session.execute(select(Opportunity).where(Opportunity.id == opportunity_id))
    ).scalar_one_or_none()
    if not opp:
        return {}
    return {
        "opportunity_name": opp.name,
        "client_name": opp.client_name,
        "stage": opp.stage,
        "description": opp.description,
        "amount": opp.amount,
        "type": opp.type,
    }


def _build_http_toolset(
    integration: Any,
    opportunity_id: str | None,
    opportunity_ctx: dict[str, Any],
) -> FunctionToolset:
    config = integration.config or {}
    toolset: FunctionToolset = FunctionToolset()

    async def query_knowledge_base(query: str) -> str:
        """Query the organization's internal knowledge base for information relevant to the given query."""
        try:
            docs = await http_retrieve(config, query, opportunity_ctx)
            await record_retrieval(
                opportunity_id, integration.name, "query_knowledge_base", {"query": query}, docs
            )
            if not docs:
                return "No knowledge base results found."
            return "\n\n".join(f"[{doc.title}]\n{doc.content}" for doc in docs)
        except Exception as e:  # noqa: BLE001 - tool failures must not break the run
            logger.exception("Knowledge base HTTP query failed: %s", e)
            return "The knowledge base query failed."

    toolset.add_function(query_knowledge_base, name=_tool_prefix(integration), docstring_format="auto")
    return toolset


def _build_mcp_toolset(
    integration: Any,
    opportunity_id: str | None,
    user_id: str | None,
) -> AbstractToolset | None:
    """Build the toolset for one MCP integration, including OAuth auth."""
    config = integration.config or {}
    auth: Any = None

    if is_oauth_config(config):
        if not user_id:
            logger.debug(
                "Skipping OAuth MCP integration %s: no user_id", integration.name
            )
            return None
        # The auth object refreshes on 401; this check only decides whether the
        # integration is connected enough to advertise its tools.
        auth = McpOAuthAuth(integration.id, user_id)

    base = build_mcp_toolset(config, auth=auth)

    allowed = config.get("allowed_tools") or config.get("allowedTools")
    if isinstance(allowed, list) and allowed:
        allowed_set = {str(name) for name in allowed}
        base = FilteredToolset(
            wrapped=base,
            filter_func=lambda _ctx, tool: tool.name in allowed_set,
        )

    prefixed = PrefixedToolset(wrapped=base, prefix=_tool_prefix(integration))
    return RecordingToolset(
        wrapped=prefixed,
        opportunity_id=opportunity_id,
        integration_name=integration.name,
    )


async def build_knowledge_base_toolsets(
    session: Any,
    org_id: str | None,
    opportunity_id: str | None = None,
    user_id: str | None = None,
) -> list[AbstractToolset]:
    """Build the agent toolsets for an organization's knowledge base integrations.

    - ``mcp`` integrations expose every tool the server advertises (prefixed so
      multiple integrations don't collide and can be identified). Static-header
      and OAuth-backed servers share the same adapter.
    - ``http_prompt`` integrations expose a single generated query tool.

    All toolsets are wrapped so their results are recorded for the details view.
    """
    configs = await get_knowledge_base_configs(session, org_id)
    if not configs:
        return []

    opportunity_ctx = await load_opportunity_context(session, opportunity_id)
    toolsets: list[AbstractToolset] = []

    for integration in configs:
        try:
            provider_type = provider_type_value(integration)
            if provider_type == "mcp":
                config = integration.config or {}
                if is_oauth_config(config):
                    if not user_id:
                        logger.debug(
                            "Skipping OAuth MCP integration %s: no user_id",
                            integration.name,
                        )
                        continue
                    if not await has_connection(session, integration.id, user_id):
                        logger.info(
                            "Skipping OAuth MCP integration %s: user %s is not connected",
                            integration.name,
                            user_id,
                        )
                        continue

                toolset = _build_mcp_toolset(integration, opportunity_id, user_id)
                if toolset is not None:
                    toolsets.append(toolset)
            elif provider_type == "http_prompt":
                toolsets.append(
                    _build_http_toolset(integration, opportunity_id, opportunity_ctx)
                )
            else:
                logger.warning("Unknown knowledge base provider type: %s", provider_type)
        except Exception as e:  # noqa: BLE001 - one bad integration must not break the others
            logger.exception(
                "Failed to build knowledge base toolset for %s: %s", integration.name, e
            )

    return toolsets
