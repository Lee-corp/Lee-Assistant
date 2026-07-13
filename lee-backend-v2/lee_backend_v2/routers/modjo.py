import logging

from fastapi import APIRouter, Request, HTTPException, Header, Depends
from typing import Dict, Any, Optional
import os

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.dependencies import get_current_user
from lee_shared.models import Opportunity, User, UserOpportunity, Document
from sqlalchemy import select
from lee_backend_v2.services.modjo_sync import get_modjo_sync_service

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/modjo",
    tags=["Modjo Integration"],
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

        docs_result = await session.execute(
            select(Document)
            .where(
                Document.opportunity_id == opportunity_id,
                Document.document_type == "modjo_summary",
            )
            .order_by(Document.created_at.desc())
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
    expected_secret = os.getenv("MODJO_WEBHOOK_SECRET", "default_secret_for_local_dev")
    if not x_webhook_secret or x_webhook_secret != expected_secret:
        raise HTTPException(status_code=401, detail="Invalid webhook signature")
    return x_webhook_secret

@router.post("/webhook")
async def modjo_webhook(
    request: Request,
    secret: str = Depends(verify_webhook_secret)
):
    """
    Handle Modjo webhooks.
    Supported events: call_summarized
    """
    payload = await request.json()
    event_name = payload.get("event")
    data = payload.get("data", {})

    if event_name == "call_summarized":
        call_id = data.get("callId")
        if not call_id:
            raise HTTPException(status_code=400, detail="Missing callId in payload")

        # The tenant or org ID needs to be determined. Often it's passed in the webhook payload 
        # or we have a single org per deployment. Assuming single org for now.
        org_id = os.getenv("MODJO_DEFAULT_ORG_ID", "example_org_id_1")
        sync_service = get_modjo_sync_service(org_id)
        
        # 1. Fetch call details to get the deal ID
        try:
            call_details = await sync_service.get_call(call_id)
            modjo_deal_id = call_details.get("dealId")
            
            if not modjo_deal_id:
                # Call is not linked to any deal, we ignore
                return {"status": "ok", "detail": "Call not linked to a deal"}
            
            # 2. Check if the call is linked to an opportunity that has an *active* conversation
            async with get_db_transaction_session() as session:
                opp_result = await session.execute(
                    select(Opportunity).where(Opportunity.modjo_deal_id == str(modjo_deal_id))
                )
                opportunity = opp_result.scalar_one_or_none()
                
                if not opportunity:
                    return {"status": "ok", "detail": "Opportunity not found in Lee DB"}
                
                # Check active conversation
                user_opp_result = await session.execute(
                    select(UserOpportunity).where(
                        UserOpportunity.opportunity_id == opportunity.id,
                        UserOpportunity.conversation_id.isnot(None)
                    )
                )
                user_opps = user_opp_result.scalars().all()
                
                if not user_opps:
                    return {"status": "ok", "detail": "No active conversation for this opportunity"}
                
                # 3. Update the database with the summary
                summaries = await sync_service.get_call_summaries(call_id)
                summary_text = "\n\n".join([s.get("answer", "") for s in summaries if s.get("answer")])
                
                if summary_text:
                    new_doc = Document(
                        document_type="modjo_summary",
                        title=f"Modjo Call Summary {call_id}",
                        content=summary_text,
                        opportunity_id=opportunity.id
                    )
                    session.add(new_doc)
                    
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))

    # Respond 200 OK so Modjo doesn't retry
    return {"status": "ok"}
