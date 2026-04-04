from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.models import User

from app.schemas.common import AdminListResponse
from app.schemas.users import AdminUserRead, AdminUserUpdate

router = APIRouter(prefix="/users", tags=["users"])


@router.get("", response_model=AdminListResponse[AdminUserRead])
async def list_users(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    search: str | None = Query(None),
) -> AdminListResponse[AdminUserRead]:
    async with get_db_read_session() as session:
        stmt = select(User)
        count_stmt = select(func.count(User.id))

        if search:
            pattern = f"%{search.lower()}%"
            filter_ = (
                func.lower(User.first_name).like(pattern)
                | func.lower(User.last_name).like(pattern)
                | func.lower(User.organization_website).like(pattern)
            )
            stmt = stmt.where(filter_)
            count_stmt = count_stmt.where(filter_)

        total = (await session.execute(count_stmt)).scalar_one()
        rows = (
            await session.execute(
                stmt.order_by(User.created_at.desc()).offset(offset).limit(limit)
            )
        ).scalars().all()

    return AdminListResponse(
        data=[AdminUserRead.model_validate(u) for u in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{user_id}", response_model=AdminUserRead)
async def get_user(user_id: str) -> AdminUserRead:
    async with get_db_read_session() as session:
        user = (
            await session.execute(select(User).where(User.id == user_id))
        ).scalar_one_or_none()

    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    return AdminUserRead.model_validate(user)


@router.put("/{user_id}", response_model=AdminUserRead)
async def update_user(user_id: str, body: AdminUserUpdate) -> AdminUserRead:
    async with get_db_transaction_session() as session:
        user = (
            await session.execute(select(User).where(User.id == user_id))
        ).scalar_one_or_none()

        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

        for field, value in body.model_dump(exclude_unset=True).items():
            setattr(user, field, value)

        session.add(user)
        await session.flush()
        await session.refresh(user)

        return AdminUserRead.model_validate(user)


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(user_id: str) -> None:
    async with get_db_transaction_session() as session:
        user = (
            await session.execute(select(User).where(User.id == user_id))
        ).scalar_one_or_none()

        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

        await session.delete(user)
