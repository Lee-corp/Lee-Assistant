import json
import logging
from dataclasses import dataclass
from typing import Any

from pydantic_ai import WrapperToolset
from sqlalchemy import select

from lee_shared.models import Document

logger = logging.getLogger(__name__)

MAX_RECORDED_CONTENT = 8000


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


async def record_retrieval(
    session: Any,
    opportunity_id: str | None,
    integration_name: str,
    tool_name: str,
    args: Any,
    result: Any,
) -> None:
    """Persist a knowledge base retrieval so it can be shown in the UI."""
    if not opportunity_id:
        return

    content = _stringify(result).strip()
    if not content:
        return
    content = content[:MAX_RECORDED_CONTENT]

    title = f"{integration_name}: {tool_name}"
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

    session: Any
    opportunity_id: str | None
    integration_name: str

    async def call_tool(self, name, tool_args, ctx, tool):  # type: ignore[override]
        result = await super().call_tool(name, tool_args, ctx, tool)
        try:
            await record_retrieval(
                self.session,
                self.opportunity_id,
                self.integration_name,
                name,
                tool_args,
                result,
            )
        except Exception:  # noqa: BLE001 - recording must never break the run
            logger.exception("Failed to record knowledge base retrieval for %s", name)
        return result
