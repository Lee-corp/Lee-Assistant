import bcrypt as _bcrypt
from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.models import Account, User

from lee_admin_backend.schemas.accounts import (
    AdminAccountCreate,
    AdminAccountRead,
    AdminAccountUpdate,
)
from lee_admin_backend.schemas.common import AdminListResponse
from lee_admin_backend.schemas.users import AdminUserRead
from lee_admin_backend.services.user_stats import fetch_stats_for_user_ids

router = APIRouter(prefix="/accounts", tags=["accounts"])


def _account_with_stats(
    account: Account, stats: dict[str, tuple[int, float]]
) -> AdminAccountRead:
    user_read: AdminUserRead | None = None
    if account.user is not None:
        cc, tc = stats.get(account.user.id, (0, 0.0))
        user_read = AdminUserRead(
            id=account.user.id,
            first_name=account.user.first_name,
            last_name=account.user.last_name,
            organization_website=account.user.organization_website,
            sf_instance_url=account.user.sf_instance_url,
            created_at=account.user.created_at,
            updated_at=account.user.updated_at,
            conversation_count=cc,
            total_cost=tc,
        )
    return AdminAccountRead(
        id=account.id,
        username=account.username,
        role=account.role,
        user_id=account.user_id,
        user=user_read,
        created_at=account.created_at,
        updated_at=account.updated_at,
    )


@router.get("", response_model=AdminListResponse[AdminAccountRead])
async def list_accounts(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    search: str | None = Query(None),
) -> AdminListResponse[AdminAccountRead]:
    async with get_db_read_session() as session:
        stmt = select(Account).options(selectinload(Account.user))
        count_stmt = select(func.count(Account.id))

        if search:
            pattern = f"%{search.lower()}%"
            stmt = stmt.where(func.lower(Account.username).like(pattern))
            count_stmt = count_stmt.where(func.lower(Account.username).like(pattern))

        total = (await session.execute(count_stmt)).scalar_one()
        rows = (
            await session.execute(
                stmt.order_by(Account.created_at.desc()).offset(offset).limit(limit)
            )
        ).scalars().all()

        user_ids = [a.user_id for a in rows if a.user_id]
        stats = await fetch_stats_for_user_ids(session, user_ids)

    return AdminListResponse(
        data=[_account_with_stats(a, stats) for a in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{account_id}", response_model=AdminAccountRead)
async def get_account(account_id: str) -> AdminAccountRead:
    async with get_db_read_session() as session:
        account = (
            await session.execute(
                select(Account)
                .options(selectinload(Account.user))
                .where(Account.id == account_id)
            )
        ).scalar_one_or_none()

    if not account:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")

    async with get_db_read_session() as session:
        stats = await fetch_stats_for_user_ids(
            session, [account.user_id] if account.user_id else []
        )
    return _account_with_stats(account, stats)


@router.post("", response_model=AdminAccountRead, status_code=status.HTTP_201_CREATED)
async def create_account(body: AdminAccountCreate) -> AdminAccountRead:
    async with get_db_read_session() as session:
        existing = (
            await session.execute(
                select(Account).where(Account.username == body.username)
            )
        ).scalar_one_or_none()

    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already exists")

    hashed = _bcrypt.hashpw(body.password.encode(), _bcrypt.gensalt(rounds=10)).decode()

    async with get_db_transaction_session() as session:
        user = User(
            first_name=body.first_name,
            last_name=body.last_name,
            organization_website=body.organization_website,
        )
        session.add(user)
        await session.flush()

        account = Account(
            username=body.username,
            hashed_password=hashed,
            user_id=user.id,
            role=body.role,
        )
        session.add(account)
        await session.flush()
        await session.refresh(account)
        await session.refresh(user)

        return AdminAccountRead(
            id=account.id,
            username=account.username,
            role=account.role,
            user_id=account.user_id,
            user=None,
            created_at=account.created_at,
            updated_at=account.updated_at,
        )


@router.put("/{account_id}", response_model=AdminAccountRead)
async def update_account(account_id: str, body: AdminAccountUpdate) -> AdminAccountRead:
    async with get_db_transaction_session() as session:
        account = (
            await session.execute(
                select(Account)
                .options(selectinload(Account.user))
                .where(Account.id == account_id)
            )
        ).scalar_one_or_none()

        if not account:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")

        update_data = body.model_dump(exclude_unset=True)

        if "username" in update_data:
            existing = (
                await session.execute(
                    select(Account).where(
                        Account.username == update_data["username"],
                        Account.id != account_id,
                    )
                )
            ).scalar_one_or_none()
            if existing:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Username already exists",
                )

        for field, value in update_data.items():
            setattr(account, field, value)

        session.add(account)
        await session.flush()
        await session.refresh(account)

        stats = await fetch_stats_for_user_ids(
            session, [account.user_id] if account.user_id else []
        )
        return _account_with_stats(account, stats)


@router.delete("/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_account(account_id: str) -> None:
    async with get_db_transaction_session() as session:
        account = (
            await session.execute(select(Account).where(Account.id == account_id))
        ).scalar_one_or_none()

        if not account:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")

        await session.delete(account)
