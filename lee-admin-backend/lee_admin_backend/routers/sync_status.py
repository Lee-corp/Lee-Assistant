from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.models import SyncStatus
from lee_shared.schemas.sync_status import SyncStatusRead

from lee_admin_backend.schemas.common import AdminListResponse

router = APIRouter(prefix="/sync-status", tags=["sync-status"])


@router.get("", response_model=AdminListResponse[SyncStatusRead])
async def list_sync_statuses(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user_id: str | None = Query(None),
    sync_status: str | None = Query(None, alias="status"),
) -> AdminListResponse[SyncStatusRead]:
    async with get_db_read_session() as session:
        stmt = select(SyncStatus)
        count_stmt = select(func.count(SyncStatus.id))

        if user_id:
            stmt = stmt.where(SyncStatus.user_id == user_id)
            count_stmt = count_stmt.where(SyncStatus.user_id == user_id)

        if sync_status:
            stmt = stmt.where(SyncStatus.status == sync_status)
            count_stmt = count_stmt.where(SyncStatus.status == sync_status)

        total = (await session.execute(count_stmt)).scalar_one()
        rows = (
            await session.execute(
                stmt.order_by(SyncStatus.started_at.desc()).offset(offset).limit(limit)
            )
        ).scalars().all()

    return AdminListResponse(
        data=[SyncStatusRead.model_validate(s) for s in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{sync_status_id}", response_model=SyncStatusRead)
async def get_sync_status(sync_status_id: str) -> SyncStatusRead:
    async with get_db_read_session() as session:
        ss = (
            await session.execute(
                select(SyncStatus).where(SyncStatus.id == sync_status_id)
            )
        ).scalar_one_or_none()

    if not ss:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sync status not found")

    return SyncStatusRead.model_validate(ss)


@router.delete("/{sync_status_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_sync_status(sync_status_id: str) -> None:
    async with get_db_transaction_session() as session:
        ss = (
            await session.execute(
                select(SyncStatus).where(SyncStatus.id == sync_status_id)
            )
        ).scalar_one_or_none()

        if not ss:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sync status not found")

        await session.delete(ss)
