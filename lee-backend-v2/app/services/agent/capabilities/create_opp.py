import logging
from .base import BaseCapability
from ..dependencies import AgentContext, AgentDeps
from app.core.config import get_settings
from app.services.opportunity import create_opportunity
from app.schemas import OpportunityCreate


class CreateOppCapability(BaseCapability):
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
            return "Opportunity created successfully"
        except Exception as e:
            logger = logging.getLogger(__name__)
            logger.exception("Failed to create opportunity in capability tool: %s", str(e))
            return "Unable to create opportunity"

