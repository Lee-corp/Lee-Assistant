from fastapi import APIRouter, Query
from pydantic import BaseModel
from sqlalchemy import func, select

from lee_shared.core.database import get_db_read_session
from lee_shared.models import Organization

from lee_admin_backend.schemas.common import AdminListResponse

router = APIRouter(prefix="/organizations", tags=["organizations"])


class AdminOrganizationRead(BaseModel):
    id: str
    name: str

    model_config = {"from_attributes": True}


@router.get("", response_model=AdminListResponse[AdminOrganizationRead])
async def list_organizations(
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
) -> AdminListResponse[AdminOrganizationRead]:
    async with get_db_read_session() as session:
        total = (
            await session.execute(select(func.count(Organization.id)))
        ).scalar_one()
        rows = (
            await session.execute(
                select(Organization)
                .order_by(Organization.name)
                .offset(offset)
                .limit(limit)
            )
        ).scalars().all()

    return AdminListResponse(
        data=[AdminOrganizationRead.model_validate(row) for row in rows],
        total=total,
        limit=limit,
        offset=offset,
    )
