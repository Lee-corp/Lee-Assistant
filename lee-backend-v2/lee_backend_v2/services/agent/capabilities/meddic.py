from .base import BaseCapability
from ..dependencies import AgentContext, AgentDeps
from sqlalchemy import select
from lee_backend_v2.models import Opportunity

class MeddicCapability(BaseCapability):
    def __init__(self, prompt_id: str | None = None):
        super().__init__(prompt_id)

    @staticmethod
    def is_used(deps: AgentDeps) -> bool:
        return deps.opportunity_id is not None

    @BaseCapability.tool(requires_approval=False)
    async def update_meddic_analysis(self, ctx: AgentContext, meddic_analysis: str) -> str:
        """
        Updates the MEDDIC Analysis field for the current opportunity.
        Use this to maintain and update the MEDDIC health assessment when you learn new strategic information.
        The meddic_analysis string should be formatted in Markdown.

        Args:
            meddic_analysis: The complete markdown-formatted MEDDIC analysis string to save.
        """
        opportunity_id = ctx.deps.opportunity_id
        if not opportunity_id:
            return "Failed to update MEDDIC analysis: No active opportunity."

        async with ctx.deps.session.begin_nested() if ctx.deps.session.in_transaction() else ctx.deps.session.begin():
            stmt = select(Opportunity).where(Opportunity.id == opportunity_id)
            result = await ctx.deps.session.execute(stmt)
            opp = result.scalar_one_or_none()
            
            if not opp:
                return "Failed to update MEDDIC analysis: Opportunity not found."
                
            opp.meddic_analysis = meddic_analysis
            ctx.deps.session.add(opp)
            
        return f"Successfully updated the MEDDIC analysis for opportunity {opportunity_id}."
