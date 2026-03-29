"""
Agent pipeline for lee-backend.

The handle_user_query function is the main entry point for processing
user messages. It should run the AI agent pipeline and return a
PipelineResult with the assistant's response and any agent run metadata.
"""
from dataclasses import dataclass, field
from typing import Any, List, Sequence, Optional
import time

from sqlalchemy import String, case, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic_ai.providers.openai import OpenAIProvider
from pydantic_ai import Agent, RunContext
from pydantic_ai.models.openai import OpenAIChatModel

from app.core.config import get_settings
from app.services.prompting import get_active_prompt
from app.models import Opportunity
from app.core.database import get_db_read_session, disconnect_db
from app.schemas import OpportunityRead, OpportunityCreate


@dataclass
class AgentRunInfo:
    name: str
    result: Any  # pydantic-ai AgentRunResult
    model_name: str
    duration_ms: int


@dataclass
class PipelineResult:
    output: str
    last_response_id: str | None = None
    agent_runs: List[AgentRunInfo] = field(default_factory=list)


@dataclass
class AgentDeps:
    session: AsyncSession
    prompt_id: str
    opportunity_id: str | None = None


agent = Agent(deps_type=AgentDeps)


model_name = "o4-mini"
def get_model():
    settings = get_settings()

    # TODO: when we want to change the model and provider, add the option in the settings and conditions to switch
    model = OpenAIChatModel(
        model_name,
        provider=OpenAIProvider(api_key=settings.llm.api_key),
    )

    return model


@agent.instructions
async def get_prompt(ctx: RunContext[AgentDeps]) -> str:
    prompt = await get_active_prompt(ctx.deps.session, ctx.deps.prompt_id)
    return prompt.content


@agent.instructions
async def get_opportunity_details(ctx: RunContext[AgentDeps]) -> str:
    opportunity_id = ctx.deps.opportunity_id

    if opportunity_id is None:
        return ""

    stmt = select(Opportunity).where(Opportunity.id == opportunity_id)
    # TODO: get the opportunity by id
    return ""


# @agent.tool(requires_approval=True)
# async def create_opportunity(ctx: RunContext[AgentDeps], opportunity: OpportunityCreate) -> str:
#     """
# Required fields:
# - name: The opportunity name/title
# - description: A brief description of the deal
# - amount: Deal value in dollars
# - product sold: Product(s) to be sold. Put this info with the description.

# Rules:
# 1. Extract whatever info you can from the conversation so far into the "extracted" object.
# 2. If you have ALL 3 required fields (name, stage, closeDate) AND you've had a reasonable chance to ask about optional fields, set status to "ready" and followUp to null.
# 3. If required fields are missing OR the user just started and you haven't asked about optional fields yet, set status to "needs_more_info" and provide a friendly followUp message asking about the missing info. Ask about 2-3 fields at a time, not all at once.
# 4. If the user's message is vague (e.g., "I want to create a deal"), don't guess — ask for specifics.
# 5. Set fields to null if not mentioned or inferrable.
# 6. Be conversational and natural in your followUp messages.`,
#     """
#     pass


async def handle_user_query(
    user_text: str,
    deps: AgentDeps,
    message_history: Sequence[Any] | None = None,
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
    agent_result = await agent.run(user_text, model=get_model(), deps=deps, message_history=message_history)
    agent_ms = int((time.perf_counter() - t0) * 1000)
    agent_runs.append(AgentRunInfo(
        name="default_agent",
        result=agent_result,
        model_name=model_name,
        duration_ms=agent_ms,
    ))

    total_ms = agent_ms

    return PipelineResult(output=agent_result.output, agent_runs=agent_runs)


if __name__ == "__main__":
    import asyncio
    import logfire
    from app.core.config import load_settings
    from app.core.database import connect_db
    
    async def main():
        settings = load_settings()

        # logfire.instrument_pydantic_ai()
        connect_db(str(settings.db))

        async with get_db_read_session() as session:
            deps = AgentDeps(
                session=session,
                prompt_id=settings.prompt.single_opp,
                opportunity_id="033bf3c7-d3e2-482b-ac76-bf85ca5943df"
            )

            results = await handle_user_query("Tell me about the opp (give me details) and what to do next", deps)

            print(results.output)

        await disconnect_db()

    asyncio.run(main())
