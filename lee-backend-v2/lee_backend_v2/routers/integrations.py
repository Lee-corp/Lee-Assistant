import logging

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from datetime import datetime, timezone

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.dependencies import get_current_user
from lee_shared.models import User
from lee_shared.schemas.user import IntegrationStatus
from lee_shared.services.integrations import (
    IntegrationUnavailableError,
    UnknownIntegrationError,
    UserNotFoundError,
    resolve_integration_view,
    set_integration_enabled,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/integrations", tags=["integrations"])


class IntegrationToggleRequest(BaseModel):
    enabled: bool


def _find_status(view: list[dict], key: str) -> dict:
    for item in view:
        if item["key"] == key:
            return item
    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=f"Integration '{key}' not found.",
    )


@router.get("", response_model=list[IntegrationStatus])
async def list_integrations(current_user: dict = Depends(get_current_user)):
    """List every integration with its per-user state.

    - ``is_enabled``: the user's own preference.
    - ``is_available``: whether the integration can be used right now
      (global admin switch + org entitlements).
    - ``coming_soon``: registered but not yet implemented.
    """
    user_id = current_user["user_id"]

    try:
        async with get_db_read_session() as session:
            view = await resolve_integration_view(session, user_id)
    except UserNotFoundError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    return view


@router.put("/{integration_key}", response_model=IntegrationStatus)
async def toggle_integration(
    integration_key: str,
    body: IntegrationToggleRequest,
    current_user: dict = Depends(get_current_user),
):
    """Enable or disable an integration for the current user only.

    Enabling requires the integration to be currently available; disabling
    is always allowed. Disabling never deletes synced data — re-enabling
    restores context immediately.
    """
    user_id = current_user["user_id"]

    async with get_db_transaction_session() as session:
        try:
            await set_integration_enabled(session, user_id, integration_key, body.enabled)
        except UnknownIntegrationError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unknown integration '{integration_key}'.",
            )
        except IntegrationUnavailableError:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Integration '{integration_key}' is not available for your account.",
            )
        except UserNotFoundError:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found",
            )

        view = await resolve_integration_view(session, user_id)

    return _find_status(view, integration_key)


@router.post("/onboarding/complete")
async def complete_onboarding(current_user: dict = Depends(get_current_user)):
    """Mark the onboarding (integrations step) as completed for the current user."""
    user_id = current_user["user_id"]

    async with get_db_transaction_session() as session:
        user = (
            await session.execute(select(User).where(User.id == user_id))
        ).scalar_one_or_none()

        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found",
            )

        user.onboarding_completed_at = datetime.now(timezone.utc).replace(tzinfo=None)
        session.add(user)

    return {"detail": "Onboarding completed."}
