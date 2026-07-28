from .base import BaseCapability
from ..dependencies import AgentContext, AgentDeps
from sqlalchemy import select
from lee_shared.models import Opportunity
from lee_shared.services.opportunity import get_opportunity
import json

class MeddicCapability(BaseCapability[AgentDeps]):
    def __init__(self, prompt_id: str | None = None):
        super().__init__(prompt_id)

    @staticmethod
    def is_used(deps: AgentDeps) -> bool:
        return deps.opportunity_id is not None and deps.meddic_mode

    @BaseCapability.instructions
    async def get_meddic_full_context(self, ctx: AgentContext) -> str:
        opportunity_id = ctx.deps.opportunity_id
        if not opportunity_id:
            return ""

        opp = await get_opportunity(ctx.deps.session, opportunity_id, ctx.deps.user_id)
        if not opp:
            return ""

        raw_data = opp.get("raw_data") or {}
        
        # Provide the full raw data for deep analysis
        raw_data_json = json.dumps(raw_data, indent=2)
        
        return f"""
        To perform a comprehensive MEDDIC analysis, use the following complete raw data from Salesforce/the system.
        This data contains custom fields that are highly relevant to identifying MEDDIC components (Metrics, Economic Buyer, Decision Criteria, etc.).
        
        FULL OPPORTUNITY JSON DATA:
        {raw_data_json}
        """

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
