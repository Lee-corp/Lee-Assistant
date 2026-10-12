import json
import logging
from dataclasses import dataclass
from typing import Any

from pydantic_ai import WrapperToolset
from sqlalchemy import select

from lee_shared.core.database import get_db_transaction_session
from lee_shared.models import Document

logger = logging.getLogger(__name__)

MAX_RECORDED_CONTENT = 8000
MAX_QUERY_SNIPPET = 60

_QUERY_ARG_KEYS = ("query", "q", "question", "search", "prompt")


def _stringify(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    if isinstance(value, (dict, list)):
        try:
            return json.dumps(value, ensure_ascii=False)
        except TypeError:
            return str(value)
    return str(value)


def _query_from_args(args: Any) -> str:
    if isinstance(args, dict):
        for key in _QUERY_ARG_KEYS:
            value = args.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()
    return ""


def _title(integration_name: str, tool_name: str, args: Any) -> str:
    """Build a title that distinguishes different queries against the same tool."""
    base = f"{integration_name}: {tool_name}"
    query = _query_from_args(args)
    if query:
        return f"{base} — {query[:MAX_QUERY_SNIPPET]}"
    return base


async def record_retrieval(
    opportunity_id: str | None,
    integration_name: str,
    tool_name: str,
    args: Any,
    result: Any,
) -> None:
    """Persist a knowledge base retrieval so it can be shown in the UI.

    Uses its own short-lived transaction session instead of the agent run's
    session, which is not safe to use concurrently when the model issues several
    knowledge base tool calls in one step. Distinct queries against the same
    tool produce distinct rows; identical queries are de-duplicated (bounded
    storage).
    """
    if not opportunity_id:
        return

    content = _stringify(result).strip()
    if not content:
        return
    content = content[:MAX_RECORDED_CONTENT]

    title = _title(integration_name, tool_name, args)

    async with get_db_transaction_session() as session:
        existing = await session.execute(
            select(Document).where(
                Document.opportunity_id == opportunity_id,
                Document.document_type == "knowledge_base",
                Document.title == title,
            )
        )
        doc = existing.scalar_one_or_none()
        if doc:
            doc.content = content
        else:
            session.add(
                Document(
                    document_type="knowledge_base",
                    title=title,
                    content=content,
                    opportunity_id=opportunity_id,
                )
            )
        await session.flush()


@dataclass
class RecordingToolset(WrapperToolset):
    """Wrap a knowledge base toolset and record the results of its tool calls.

    Recording is best-effort: a failure to persist must never break the agent
    run.
    """

    opportunity_id: str | None
    integration_name: str

    async def call_tool(self, name, tool_args, ctx, tool):  # type: ignore[override]
        result = await super().call_tool(name, tool_args, ctx, tool)
        try:
            await record_retrieval(
                self.opportunity_id,
                self.integration_name,
                name,
                tool_args,
                result,
            )
        except Exception:  # noqa: BLE001 - recording must never break the run
            logger.exception("Failed to record knowledge base retrieval for %s", name)
        return result
