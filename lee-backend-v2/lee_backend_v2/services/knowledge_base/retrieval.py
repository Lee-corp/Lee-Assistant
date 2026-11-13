import logging
from typing import Any

from lee_shared.schemas import KnowledgeBaseDocument
from lee_shared.services.knowledge_base import (
    get_knowledge_base_configs,
    http_retrieve,
    provider_type_value,
)

from .builder import load_opportunity_context
from .recording import record_retrieval

logger = logging.getLogger(__name__)


async def retrieve_context(
    session: Any,
    org_id: str | None,
    opportunity_id: str | None,
    query: str,
    user_id: str | None = None,
) -> list[KnowledgeBaseDocument]:
    """Run an on-demand retrieval for HTTP-backed integrations.

    MCP integrations expose their tools directly to the agent, so they are not
    queried here; this endpoint is used for the HTTP prompt provider and for the
    manual "fetch context" action in the UI.
    """
    configs = await get_knowledge_base_configs(session, org_id)
    if not configs:
        return []

    opportunity_ctx = await load_opportunity_context(session, opportunity_id)
    docs: list[KnowledgeBaseDocument] = []

    for integration in configs:
        if provider_type_value(integration) != "http_prompt":
            continue
        try:
            results = await http_retrieve(integration.config or {}, query, opportunity_ctx)
            await record_retrieval(
                opportunity_id,
                integration.name,
                "query_knowledge_base",
                {"query": query},
                results,
            )
            docs.extend(results)
        except Exception as e:  # noqa: BLE001 - one integration must not break the rest
            logger.exception("Knowledge base retrieve failed for %s: %s", integration.name, e)

    return docs
