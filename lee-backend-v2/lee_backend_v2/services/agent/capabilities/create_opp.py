import logging
from .base import BaseCapability
from ..dependencies import AgentContext, AgentDeps
from lee_shared.core.config import get_settings
from lee_backend_v2.services.opportunity import create_opportunity
from lee_shared.schemas import OpportunityCreate

logger = logging.getLogger(__name__)

class CreateOppCapability(BaseCapability[AgentDeps]):
    @staticmethod
    def is_used(deps: AgentDeps) -> bool:
        return deps.can_create

    @BaseCapability.tool(requires_approval=True)
    async def create_opportunity(self, ctx: AgentContext, opportunity: OpportunityCreate) -> str:
        """
    Create a new opportunity for the sales similar but not necessarily exact as salesforce.
        """

        try:
            await create_opportunity(ctx.deps.session, opportunity, user_id=ctx.deps.user_id)
            return f"Opportunity '{opportunity.name}' created successfully."
        except Exception as e:
            logger.exception("Failed to create opportunity in capability tool: %s", str(e))
            return "Unable to create opportunity"

