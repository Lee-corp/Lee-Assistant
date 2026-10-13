from fastapi import APIRouter, Query
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from lee_shared.core.database import get_db_read_session
from lee_shared.models import Organization, User, UserRole

from lee_admin_backend.schemas.common import AdminListResponse

router = APIRouter(prefix="/organizations", tags=["organizations"])


class AdminOrganizationUserRead(BaseModel):
    """A user belonging to an organization (read-only membership view)."""

    id: str
    first_name: str | None = None
    last_name: str | None = None
    username: str | None = None
    email: str | None = None
    role: UserRole | None = None


class AdminOrganizationRead(BaseModel):
    id: str
    name: str
    users: list[AdminOrganizationUserRead] = []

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

        org_ids = [org.id for org in rows]
        users_by_org: dict[str, list[AdminOrganizationUserRead]] = {}
        if org_ids:
            user_rows = (
                await session.execute(
                    select(User)
                    .options(selectinload(User.account))
                    .where(User.org_id.in_(org_ids))
                    .order_by(User.first_name)
                )
            ).scalars().all()
            for user in user_rows:
                account = user.account
                users_by_org.setdefault(user.org_id, []).append(
                    AdminOrganizationUserRead(
                        id=user.id,
                        first_name=user.first_name,
                        last_name=user.last_name,
                        username=account.username if account else None,
                        email=account.email if account else None,
                        role=account.role if account else None,
                    )
                )

    return AdminListResponse(
        data=[
            AdminOrganizationRead(
                id=org.id,
                name=org.name,
                users=users_by_org.get(org.id, []),
            )
            for org in rows
        ],
        total=total,
        limit=limit,
        offset=offset,
    )
