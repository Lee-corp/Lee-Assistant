from datetime import timezone
import re
from datetime import datetime
from sqlalchemy import select

from .base import BaseCapability
from ..dependencies import AgentContext, AgentDeps
from lee_shared.core.config import get_settings
from lee_shared.services.opportunity import get_opportunity
from lee_shared.models import ChatAttachment, Document, OpportunityEmailContext, UserOpportunity
from lee_backend_v2.services.chat_attachments import format_conversation_attachments_for_agent
from lee_backend_v2.services.email_context.service import format_for_agent

class SingleOppCapability(BaseCapability[AgentDeps]):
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

        raw_data_str = '\n'.join(formatted_raw_values)
        
        docs_stmt = select(Document).where(
            Document.opportunity_id == opportunity_id,
            # Knowledge base context is retrieved on the fly by the agent's
            # kb_* tools, so it is not replayed here on every turn.
            Document.document_type != "knowledge_base",
        )

        # Hide Modjo call summaries when the user disabled the integration
        # (or it is unavailable globally / for the org).
        if "modjo" not in ctx.deps.enabled_integrations:
            docs_stmt = docs_stmt.where(Document.document_type != "modjo_summary")

        docs = (await ctx.deps.session.execute(docs_stmt)).scalars().all()
        
        docs_str = ""
        if docs:
            docs_str = "\n    Associated Documents (e.g. Call Summaries):\n"
            for doc in docs:
                docs_str += f"    --- Document: {doc.title} ---\n    {doc.content}\n\n"

        # Emails are personal: only this user's own snapshot is ever included.
        emails_str = ""
        if "email" in ctx.deps.enabled_integrations:
            email_row = (
                await ctx.deps.session.execute(
                    select(OpportunityEmailContext).where(
                        OpportunityEmailContext.user_id == ctx.deps.user_id,
                        OpportunityEmailContext.opportunity_id == opportunity_id,
                    )
                )
            ).scalar_one_or_none()
            if email_row:
                emails_str = format_for_agent(email_row)

        # Conversation file attachments: scoped strictly to this user's conversation.
        attachments_str = ""
        if "attachments" in ctx.deps.enabled_integrations:
            att_rows = (
                await ctx.deps.session.execute(
                    select(ChatAttachment)
                    .join(
                        UserOpportunity,
                        UserOpportunity.conversation_id == ChatAttachment.conversation_id,
                    )
                    .where(
                        UserOpportunity.user_id == ctx.deps.user_id,
                        UserOpportunity.opportunity_id == opportunity_id,
                    )
                    .order_by(ChatAttachment.created_at.asc())
                )
            ).scalars().all()
            max_total_chars = getattr(
                getattr(ctx.deps.settings, "chat_attachments", None),
                "max_extract_chars_total",
                80_000,
            )
            rendered_attachments = format_conversation_attachments_for_agent(
                list(att_rows), max_total_chars=max_total_chars
            )
            attachments_str = (
                "\n    File attachments: When the user attaches files "
                "(PDF, Word/DOCX, PowerPoint/PPTX, Excel/XLSX, TXT, MD, CSV, etc.), "
                "their text is already extracted server-side and provided directly either in the user's "
                "message ('--- Attached files ...') or in the <attached_files> block below. "
                "Always read and use that extracted text directly — never claim you cannot open or "
                "access an attached file when extracted text is present."
                + rendered_attachments
            )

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
    The user's current local date and time is: {datetime.now(timezone.utc).isoformat()}.
    {raw_data_str}
    {docs_str}
    {emails_str}
    {attachments_str}
    """

# TODO: its not the user timezone that is used, it is the server timezone we have to fix it later

