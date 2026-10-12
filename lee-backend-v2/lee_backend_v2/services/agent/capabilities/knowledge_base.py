from .base import BaseCapability
from ..dependencies import AgentContext, AgentDeps


class KnowledgeBaseCapability(BaseCapability[AgentDeps]):
    """Tells the agent about the organization's knowledge base tools.

    This capability deliberately exposes no tool of its own: MCP servers
    advertise their own tools, and the HTTP provider exposes a generated query
    tool. Both are attached to the run as toolsets (see
    ``services/knowledge_base/builder.py``).
    """

    @staticmethod
    def is_used(deps: AgentDeps) -> bool:
        return bool(getattr(deps, "has_knowledge_base", False))

    @BaseCapability.instructions
    async def knowledge_base_instructions(self, ctx: AgentContext) -> str:
        return (
            "You have access to the organization's internal knowledge base, exposed as "
            "tools whose names start with 'kb_'. Call the relevant knowledge base tool "
            "whenever you need internal or company-specific context (products, processes, "
            "documentation, prior knowledge). Prefer the knowledge base over guessing, and "
            "base your answer on the retrieved content."
        )
