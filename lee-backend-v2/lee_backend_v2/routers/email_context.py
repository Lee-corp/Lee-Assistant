import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select

from lee_backend_v2.services.email_context.service import (
    EmailContextUnavailable,
    EmailSyncCooldown,
    get_state,
    sync_email_context,
)
from lee_shared.core.database import get_db_read_session
from lee_shared.dependencies import get_current_user
from lee_shared.models import UserOpportunity
from lee_shared.services.integrations import get_enabled_integrations

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/email-context", tags=["Email Context"])


async def _authorize(user_id: str, opportunity_id: str) -> None:
    """The user must own the opportunity and have the email integration active."""
    async with get_db_read_session() as session:
        user_opp = (
            await session.execute(
                select(UserOpportunity).where(
                    UserOpportunity.opportunity_id == opportunity_id,
                    UserOpportunity.user_id == user_id,
                )
            )
        ).scalar_one_or_none()
        if not user_opp:
            raise HTTPException(
                status_code=404,
                detail="Opportunity not found or not assigned to the current user.",
            )

        enabled = await get_enabled_integrations(session, user_id)
        if "email" not in enabled:
            raise HTTPException(status_code=403, detail="Email context is disabled in your settings.")


@router.get("/{opportunity_id}")
async def get_email_context_state(
    opportunity_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Status of the email context for this opportunity (no email content is returned)."""
    user_id = current_user["user_id"]
    await _authorize(user_id, opportunity_id)
    return (await get_state(user_id, opportunity_id)).to_dict()


@router.post("/sync/{opportunity_id}")
async def sync_email_context_endpoint(
    opportunity_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Refresh the email context from Salesforce, falling back to Gmail."""
    user_id = current_user["user_id"]
    await _authorize(user_id, opportunity_id)

    try:
        state = await sync_email_context(user_id, opportunity_id, manual=True)
    except EmailSyncCooldown as exc:
        raise HTTPException(
            status_code=429,
            detail="Email context was just refreshed. Please wait a moment.",
            headers={"Retry-After": str(exc.retry_after)},
        )
    except EmailContextUnavailable as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception:
        logger.error("Manual email context sync failed for opportunity %s", opportunity_id, exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to refresh email context. Please try again later.")

    return state.to_dict()

