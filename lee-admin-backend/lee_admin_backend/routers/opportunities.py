from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.models import Opportunity
from lee_shared.services.opportunity import (
    SourceMode,
    delete_opportunity as delete_opportunity_service,
    get_opportunity as get_opportunity_service,
    list_opportunities as list_opportunities_service,
)

from lee_admin_backend.schemas.common import AdminListResponse
from lee_admin_backend.schemas.opportunities import AdminOpportunityRead

router = APIRouter(prefix="/opportunities", tags=["opportunities"])


@router.get("", response_model=AdminListResponse[AdminOpportunityRead])
async def list_opportunities(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    search: str | None = Query(None),
    stage: str | None = Query(None),
    source: SourceMode | None = Query(None, description="Filter: 'salesforce' or 'standalone'"),
) -> AdminListResponse[AdminOpportunityRead]:
    async with get_db_read_session() as session:
        result = await list_opportunities_service(
            session,
            user_id=None,
            offset=offset,
            limit=limit,
            search=search,
            stage=stage,
            source_mode=source,
        )

    return AdminListResponse(
        data=[AdminOpportunityRead.model_validate(o) for o in result["data"]],
        total=result["total"],
        limit=result["limit"],
        offset=result["offset"],
    )


@router.get("/{opportunity_id}", response_model=AdminOpportunityRead)
async def get_opportunity(opportunity_id: str) -> AdminOpportunityRead:
    async with get_db_read_session() as session:
        result = await get_opportunity_service(session, opportunity_id, user_id=None)

    if not result:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found")

    return AdminOpportunityRead.model_validate(result)


@router.delete("/{opportunity_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_opportunity(opportunity_id: str) -> None:
    async with get_db_transaction_session() as session:
        opp = (
            await session.execute(
                select(Opportunity).where(Opportunity.id == opportunity_id)
            )
        ).scalar_one_or_none()

        if not opp:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found")

        await delete_opportunity_service(session, opp)
