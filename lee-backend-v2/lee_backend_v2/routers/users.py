import asyncio
import json
import logging

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sse_starlette.sse import EventSourceResponse

from lee_shared.core.database import get_db_read_session
from lee_shared.core.salesforce import sf_connection_events
from lee_shared.dependencies import get_current_user
from lee_shared.models import User
from lee_shared.schemas.user import UserInfoResponse
from lee_shared.services.integrations import resolve_integration_view

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/info", response_model=UserInfoResponse)
async def get_user_info(current_user: dict = Depends(get_current_user)):
    user_id = current_user["user_id"]

    async with get_db_read_session() as session:
        stmt = select(User).where(User.id == user_id)
        result = await session.execute(stmt)
        user = result.scalar_one_or_none()

        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

        integrations = await resolve_integration_view(session, user_id, user=user)

    return {
        "id": user.id,
        "is_connected_to_sf": bool(user.sf_connection_token),
        "sf_instance_url": user.sf_instance_url,
        "org_id": user.org_id,
        "has_modjo_access": bool(user.modjo_account_id),
        "integrations": integrations,
        "has_completed_onboarding": user.onboarding_completed_at is not None,
        "created_at": user.created_at,
    }


@router.get("/check-sf-connection")
async def check_sf_connection(current_user: dict = Depends(get_current_user)):
    user_id = current_user["user_id"]

    async def event_generator():
        future = sf_connection_events.wait_for_connection(user_id)
        try:
            await future
            yield {"event": "success"}
        except asyncio.CancelledError:
            return

    return EventSourceResponse(event_generator())
