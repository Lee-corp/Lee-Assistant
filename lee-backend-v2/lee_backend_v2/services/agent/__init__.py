
from dataclasses import dataclass, field
from typing import List, Any, Sequence
import time

from pydantic_ai import Agent, RunContext, AgentRunResult, DeferredToolRequests

from .dependencies import AgentDeps, get_model, model_name
from .capabilities import get_capabilities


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


async def handle_user_query(
    user_text: str | None,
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

    agent_result = await agent.run(  # type: ignore[invalid-argument-type]
        user_text,
        model=get_model(),
        deps=deps,
        message_history=message_history,
        deferred_tool_results=deferred_tool_results,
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
