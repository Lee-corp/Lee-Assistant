import json
import logging
from typing import Any

import httpx

from lee_shared.schemas import KnowledgeBaseDocument
from lee_shared.services.knowledge_base.config import validate_http_url

logger = logging.getLogger(__name__)


def render_prompt(template: str, query: str, opportunity_ctx: dict[str, Any] | None) -> str:
    """Render a prompt template with the query and opportunity fields."""
    data = {"query": query, **(opportunity_ctx or {})}
    try:
        return template.format(**data)
    except (KeyError, IndexError, ValueError):
        # Fall back to a plain query substitution if the template references
        # fields we don't have.
        return template.replace("{query}", query)


def _extract(payload: Any, response_path: str | None) -> Any:
    if not response_path:
        return payload
    current = payload
    for part in response_path.split("."):
        if isinstance(current, dict) and part in current:
            current = current[part]
        else:
            return None
    return current


def _to_documents(raw: Any) -> list[KnowledgeBaseDocument]:
    if raw is None:
        return []
    if isinstance(raw, str):
        return [KnowledgeBaseDocument(title="Knowledge Base", content=raw)] if raw else []
    if isinstance(raw, dict):
        content = raw.get("content") or raw.get("text") or json.dumps(raw, ensure_ascii=False)
        return [
            KnowledgeBaseDocument(
                title=raw.get("title") or "Knowledge Base",
                content=content,
                source=raw.get("source"),
            )
        ]
    if isinstance(raw, list):
        docs: list[KnowledgeBaseDocument] = []
        for item in raw:
            docs.extend(_to_documents(item))
        return docs
    return [KnowledgeBaseDocument(title="Knowledge Base", content=str(raw))]


async def retrieve(
    config: dict[str, Any],
    query: str,
    opportunity_ctx: dict[str, Any] | None = None,
) -> list[KnowledgeBaseDocument]:
    """Run an HTTP + prompt knowledge base query and return the retrieved snippets."""
    url = config.get("url")
    if not url:
        raise ValueError("http_prompt knowledge base config requires a 'url'")
    validate_http_url(url)

    method = (config.get("method") or "POST").upper()
    headers = config.get("headers") or {}
    template = config.get("prompt_template") or "{query}"
    prompt = render_prompt(template, query, opportunity_ctx)

    async with httpx.AsyncClient(timeout=config.get("timeout", 30)) as client:
        if method == "GET":
            response = await client.get(url, headers=headers, params={"query": query})
        else:
            response = await client.request(
                method, url, headers=headers, json={"query": query, "prompt": prompt}
            )
        response.raise_for_status()
        payload = response.json()

    return _to_documents(_extract(payload, config.get("response_path")))
