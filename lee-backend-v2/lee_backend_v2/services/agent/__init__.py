
from dataclasses import dataclass, field
from typing import List, Any, Sequence
import logging
import time

from pydantic_ai import Agent, RunContext, AgentRunResult, DeferredToolRequests
from sqlalchemy import select

from .dependencies import AgentDeps, get_model, model_name
from .capabilities import get_capabilities


logger = logging.getLogger(__name__)


@dataclass
class AgentRunInfo:
    name: str
    result: AgentRunResult[str | DeferredToolRequests]
    model_name: str
    duration_ms: int


@dataclass
class PipelineResult:
    output: str | DeferredToolRequests
    last_response_id: str | None = None
    agent_runs: List[AgentRunInfo] = field(default_factory=list)


agent: Agent[AgentDeps, str | DeferredToolRequests] = Agent(  # type: ignore[no-matching-overload]
    deps_type=AgentDeps,
    output_type=[str, DeferredToolRequests],
    capabilities=get_capabilities()
)


async def _resolve_knowledge_base_toolsets(deps: AgentDeps) -> list[Any]:
    """Resolve the organization's knowledge base toolsets for this run.

    Best-effort: any failure falls back to no knowledge base tools so the
    conversation is never blocked.
    """
    try:
        # Only attach knowledge base tools when the user (and org, and the
        # global kill switch) have the integration active.
        if "knowledge_base" not in deps.enabled_integrations:
            return []

        org_id = deps.org_id
        if not org_id and deps.user_id:
            from lee_shared.models import User

            org_id = (
                await deps.session.execute(select(User.org_id).where(User.id == deps.user_id))
            ).scalar_one_or_none()

        if not org_id:
            return []

        from ..knowledge_base import build_knowledge_base_toolsets

        return await build_knowledge_base_toolsets(
            deps.session, org_id, deps.opportunity_id
        )
    except Exception:  # noqa: BLE001 - knowledge base must never break the run
        logger.exception("Failed to resolve knowledge base toolsets")
        return []


async def handle_user_query(
    user_text: str,
    deps: AgentDeps,
    message_history: Sequence[Any] | None = None,
    deferred_tool_results: Any | None = None,
) -> PipelineResult:
    """
    Process a user query through the AI agent pipeline.

    Args:
        user_text: The user's message text.
        deps: The agent deps
        message_history: Optional sequence of previous pydantic-ai ModelMessage
            objects for multi-turn context.

    Returns:
        PipelineResult with the assistant's output and agent run metadata.
    """

    agent_runs: List[AgentRunInfo] = []
    t0 = time.perf_counter()

    # Attach the organization's knowledge base tools (MCP tools / HTTP query
    # tool) for this run only. Context is therefore retrieved on the fly while
    # the conversation is happening, not up front.
    knowledge_base_toolsets = await _resolve_knowledge_base_toolsets(deps)
    deps.has_knowledge_base = bool(knowledge_base_toolsets)

    agent_result = await agent.run(  # type: ignore[invalid-argument-type]
        user_text,
        model=get_model(),
        deps=deps,
        message_history=message_history,
        deferred_tool_results=deferred_tool_results,
        toolsets=knowledge_base_toolsets or None,
    )
    agent_ms = int((time.perf_counter() - t0) * 1000)
    agent_runs.append(AgentRunInfo(
        name="default_agent",
        result=agent_result,
        model_name=model_name,
        duration_ms=agent_ms,
    ))

    total_ms = agent_ms

    return PipelineResult(output=agent_result.output, agent_runs=agent_runs)
