import re
from datetime import datetime

from .base import BaseCapability
from ..dependencies import AgentContext, AgentDeps
from lee_shared.core.config import get_settings
from lee_shared.services.opportunity import get_opportunity


class SingleOppCapability(BaseCapability):
    @staticmethod
    def is_used(deps: AgentDeps) -> bool:
        return deps.opportunity_id is not None


    @BaseCapability.instructions
    async def get_opportunity_details(self, ctx: AgentContext) -> str:
        opportunity_id = ctx.deps.opportunity_id

        if opportunity_id is None:
            return ""

        opp = await get_opportunity(ctx.deps.session, opportunity_id, ctx.deps.user_id)

        if not opp:
            return ""

        raw_data = opp.get("raw_data") or {}

        exclude_patterns = ['^TECH_', '^chargebeeapps__', '^attributes$', '^.*Id$', 'SystemModstamp', '^Is[A-Za-z]']
        skip_shown_fields = ['Name', 'Description', 'StageName', 'Type', 'Amount', 'Probability', 'LeadSource', 'CreatedDate', 'CloseDate']
        formatted_raw_values: list[str] = []
        for key, value in raw_data.items():
            if value is None or not value:
                continue

            if any(re.match(pattern, key, re.IGNORECASE) is not None for pattern in exclude_patterns):
                continue

            if any(skippable.lower() in key.lower() for skippable in skip_shown_fields):
                continue

            formatted_key = key.rstrip('__c').replace('_', ' ')
            formatted_raw_values.append(f'- {formatted_key} = {value}')

        return f"""
    Use these as the starting information about the opportunity:
    - Opportunity name = {opp['name']}
    - Opportunity description = {opp['description']}
    - Stage = {opp['stage']}
    - Type = {opp['type']}
    - Client name = {opp['client_name']}
    - Amount = {opp['amount']}
    - Probability = {opp['probability']}
    - Lead source = {opp['lead_source']}
    - Creation date = {opp['creation_date']}
    - Close date = {opp['close_date']}
    Additional Salesforce data (custom fields and extended information):
    {'\n'.join(formatted_raw_values)}

    The user's current local date and time is: {datetime.now().isoformat()}.
    When setting a reminder, ALWAYS set the date strictly in the future relative to this current time.
    """


# @agent.instructions
# async def get_opportunity_reminder_prompt(ctx: AgentContext) -> str:
#     has_reminder = False

#     time_context = f"The user's current local date and time is: {datetime.now().isoformat()}. When setting/updating a reminder, ALWAYS set the date strictly in the future relative to this current time."

#     if has_reminder:
#         return f"""
# {time_context}

# There is already an active reminder set for this opportunity that has NOT yet passed its date:
# {{activeReminderContext}}
# Do NOT suggest a new reminder for the same upcoming follow-up action.
# You can update the reminder's data if the user wishes for that.
# """
#     else:
#         return f"""
# {time_context}

# This opportunity does not have a reminder yet. When you feel it's the right time you can attempt to create a reminder for this opportunity using the appropriate tool.
# """
