import logging

from fastapi import APIRouter, Request, HTTPException, Header, Depends
from typing import Dict, Any, Optional
import os

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.dependencies import get_current_user
from lee_shared.models import Opportunity, User, UserOpportunity, Document
from lee_shared.schemas.modjo import ModjoWebhookPayload
from lee_shared.services.integrations import get_enabled_integrations
from sqlalchemy import select
from lee_backend_v2.services.modjo_sync import get_modjo_sync_service

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/modjo",
    tags=["Modjo Integration"],
)


async def _ensure_modjo_enabled(session, user_id: str) -> None:
    """Block Modjo endpoints when the user has it disabled (or unavailable)."""
    enabled = await get_enabled_integrations(session, user_id)
    if "modjo" not in enabled:
        raise HTTPException(
            status_code=403,
            detail="Modjo is disabled in your settings.",
        )


@router.post("/sync/{opportunity_id}")
async def sync_modjo_context(
    opportunity_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Manually trigger Modjo context loading for an opportunity.

    This performs the same JIT sync that happens automatically when a new
    conversation is created, but allows the frontend to re-trigger it on
    demand (e.g. to refresh Modjo call summaries).
    """
    user_id = current_user["user_id"]

    async with get_db_read_session() as session:
        # Verify the user owns this opportunity
        stmt = select(UserOpportunity).where(
            UserOpportunity.opportunity_id == opportunity_id,
            UserOpportunity.user_id == user_id,
        )
        result = await session.execute(stmt)
        user_opp = result.scalar_one_or_none()

        if not user_opp:
            raise HTTPException(
                status_code=404,
                detail="Opportunity not found or not assigned to the current user.",
            )

        await _ensure_modjo_enabled(session, user_id)

        # Load opportunity and user for org_id
        opp = (
            await session.execute(
                select(Opportunity).where(Opportunity.id == opportunity_id)
            )
        ).scalar_one_or_none()

        user = (
            await session.execute(select(User).where(User.id == user_id))
        ).scalar_one_or_none()

    if not opp or not opp.modjo_deal_id:
        raise HTTPException(
            status_code=400,
            detail="This opportunity is not linked to a Modjo deal.",
        )

    try:
        sync_service = get_modjo_sync_service(user.org_id if user else None)
        await sync_service.sync_single_opportunity_jit(opportunity_id, opp.modjo_deal_id)
    except Exception as e:
        logger.error(f"Manual Modjo sync failed for opportunity {opportunity_id}: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail="Failed to sync Modjo context. Please try again later.",
        )

    return {"status": "ok", "detail": "Modjo context synced successfully."}


@router.get("/summary/{opportunity_id}")
async def get_modjo_summary(
    opportunity_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Return all Modjo summary documents for an opportunity."""
    user_id = current_user["user_id"]

    async with get_db_read_session() as session:
        # Verify the user owns this opportunity
        stmt = select(UserOpportunity).where(
            UserOpportunity.opportunity_id == opportunity_id,
            UserOpportunity.user_id == user_id,
        )
        result = await session.execute(stmt)
        if not result.scalar_one_or_none():
            raise HTTPException(
                status_code=404,
                detail="Opportunity not found or not assigned to the current user.",
            )

        await _ensure_modjo_enabled(session, user_id)

        docs_result = await session.execute(
            select(Document).where(
                Document.opportunity_id == opportunity_id,
                Document.document_type == "modjo_summary"
            )
        )
        docs = docs_result.scalars().all()

    return [
        {
            "id": doc.id,
            "title": doc.title,
            "content": doc.content,
            "created_at": doc.created_at.isoformat() if doc.created_at else None,
            "updated_at": doc.updated_at.isoformat() if doc.updated_at else None,
        }
        for doc in docs
    ]

def verify_webhook_secret(x_webhook_secret: Optional[str] = Header(None)):
    """Verifies the authenticity of the Modjo webhook."""
    expected_secret = os.getenv("MODJO_WEBHOOK_SECRET")
    if not expected_secret:
        logger.error("MODJO_WEBHOOK_SECRET environment variable is not configured")
        raise HTTPException(status_code=500, detail="Webhook signature verification is not configured")
    if not x_webhook_secret or x_webhook_secret != expected_secret:
        raise HTTPException(status_code=401, detail="Invalid webhook signature")
    return x_webhook_secret

@router.post("/webhook/{org_id}")
async def modjo_webhook(
    org_id: str,
    payload: ModjoWebhookPayload,
    secret: str = Depends(verify_webhook_secret)
):
    """
    Handle Modjo webhooks.
    Supported events: call_summarized
    """
    event_name = payload.event
    data = payload.data

    if event_name == "call_summarized":
        call_id = data.callId
        modjo_deal_id = data.dealId

        if not modjo_deal_id:
            # Call is not linked to any deal, we ignore
            return {"status": "ok", "detail": "Call not linked to a deal"}

        sync_service = get_modjo_sync_service(org_id)
        
        # 1. Check if the call is linked to an opportunity that has an *active* conversation
        try:
            async with get_db_transaction_session() as session:
                # Get the opportunity and verify active conversation in a single query join
                stmt = (
                    select(Opportunity)
                    .join(UserOpportunity, UserOpportunity.opportunity_id == Opportunity.id)
                    .where(
                        Opportunity.modjo_deal_id == str(modjo_deal_id),
                        UserOpportunity.conversation_id.isnot(None)
                    )
                )
                opp_result = await session.execute(stmt)
                opportunity = opp_result.scalars().first()
                
                if not opportunity:
                    return {"status": "ok", "detail": "Opportunity not found or has no active conversation"}
                
                # 2. Deduplicate call summaries to prevent double processing on retries
                doc_title = f"Modjo Call Summary {call_id}"
                existing_doc_result = await session.execute(
                    select(Document).where(
                        Document.opportunity_id == opportunity.id,
                        Document.title == doc_title
                    )
                )
                existing_doc = existing_doc_result.scalar_one_or_none()
                if existing_doc:
                    return {"status": "ok", "detail": "Call summary already processed"}

                # 3. Fetch call summaries and update DB
                summaries = await sync_service.get_call_summaries(call_id)
                summary_text = "\n\n".join([s.get("answer", "") for s in summaries if s.get("answer")])
                
                if summary_text:
                    new_doc = Document(
                        document_type="modjo_summary",
                        title=doc_title,
                        content=summary_text,
                        opportunity_id=opportunity.id
                    )
                    session.add(new_doc)
                    
        except Exception as e:
            logger.error(f"Error handling Modjo webhook call {call_id}: {e}", exc_info=True)
            raise HTTPException(status_code=500, detail="Internal error processing Modjo webhook")

    # Respond 200 OK so Modjo doesn't retry
    return {"status": "ok"}
