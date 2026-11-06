from pydantic_ai import RunContext
from dataclasses import dataclass

import httpx
from openai import AsyncOpenAI
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic_ai.models.openai import OpenAIResponsesModel
from pydantic_ai.providers.openai import OpenAIProvider

from lee_shared.core.settings import Settings
from lee_shared.core.config import get_settings
from lee_shared.models import IntegrationKey


# Fail-open default: if a call site forgets to load the user's integration
# settings, the agent keeps today's behavior (all integrations active).
_DEFAULT_ENABLED_INTEGRATIONS = frozenset(key.value for key in IntegrationKey)


@dataclass
class AgentDeps:
    session: AsyncSession
    settings: Settings
    user_id: str

    can_create: bool = False
    opportunity_id: str | None = None
    meddic_mode: bool = False
    todo_mode: bool = False
    org_id: str | None = None
    # Set at run time once the organization's knowledge base toolsets have been
    # resolved, so the knowledge base capability only advertises itself when it
    # is actually available.
    has_knowledge_base: bool = False
    enabled_integrations: frozenset[str] = _DEFAULT_ENABLED_INTEGRATIONS


AgentContext = RunContext[AgentDeps]


model_name = "gpt-6-luna"
def get_model():
    settings = get_settings()

    # TODO: when we want to change the model and provider, add the option in the settings and conditions to switch
    client = AsyncOpenAI(
        api_key=settings.llm.api_key,
        timeout=httpx.Timeout(60.0, connect=10.0),
    )
    model = OpenAIResponsesModel(
        model_name,
        provider=OpenAIProvider(openai_client=client),
    )

    return model
