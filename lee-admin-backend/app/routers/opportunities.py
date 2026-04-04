from datetime import datetime

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.models import Opportunity, OpportunityRawData
from lee_shared.schemas.opportunity import OpportunityCreate, OpportunityRead

from app.schemas.common import AdminListResponse
from app.schemas.opportunities import AdminOpportunityRead, AdminOpportunityUpdate

router = APIRouter(prefix="/opportunities", tags=["opportunities"])


@router.get("", response_model=AdminListResponse[AdminOpportunityRead])
async def list_opportunities(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    search: str | None = Query(None),
    stage: str | None = Query(None),
    source: str | None = Query(None, description="Filter: 'salesforce' or 'standalone'"),
) -> AdminListResponse[AdminOpportunityRead]:
    async with get_db_read_session() as session:
        stmt = select(Opportunity)
        count_stmt = select(func.count(Opportunity.id))

        if search:
            pattern = f"%{search.lower()}%"
            filter_ = (
                func.lower(Opportunity.name).like(pattern)
                | func.lower(Opportunity.client_name).like(pattern)
                | func.lower(Opportunity.description).like(pattern)
            )
            stmt = stmt.where(filter_)
            count_stmt = count_stmt.where(filter_)

        if stage:
            stmt = stmt.where(func.lower(Opportunity.stage).like(f"%{stage.lower()}%"))
            count_stmt = count_stmt.where(func.lower(Opportunity.stage).like(f"%{stage.lower()}%"))

        if source == "salesforce":
            stmt = stmt.where(Opportunity.source_id.isnot(None))
            count_stmt = count_stmt.where(Opportunity.source_id.isnot(None))
        elif source == "standalone":
            stmt = stmt.where(Opportunity.source_id.is_(None))
            count_stmt = count_stmt.where(Opportunity.source_id.is_(None))

        total = (await session.execute(count_stmt)).scalar_one()
        rows = (
            await session.execute(
                stmt.order_by(Opportunity.created_at.desc()).offset(offset).limit(limit)
            )
        ).scalars().all()

    return AdminListResponse(
        data=[AdminOpportunityRead.model_validate(o) for o in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{opportunity_id}", response_model=AdminOpportunityRead)
async def get_opportunity(opportunity_id: str) -> AdminOpportunityRead:
    async with get_db_read_session() as session:
        opp = (
            await session.execute(
                select(Opportunity).where(Opportunity.id == opportunity_id)
            )
        ).scalar_one_or_none()

    if not opp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found")

    return AdminOpportunityRead.model_validate(opp)


@router.post("", response_model=AdminOpportunityRead, status_code=status.HTTP_201_CREATED)
async def create_opportunity(body: OpportunityCreate) -> AdminOpportunityRead:
    async with get_db_transaction_session() as session:
        opp = Opportunity(
            name=body.name,
            description=body.description,
            stage=body.stage,
            client_name=body.client_name,
            close_date=body.close_date,
            link=body.link,
            amount=body.amount,
            type=body.type,
            probability=body.probability,
            lead_source=body.lead_source,
            source_id=body.source_id,
            creation_date=body.creation_date or datetime.now(),
        )
        if body.raw_data:
            opp.raw_data = OpportunityRawData(
                synced_at=datetime.now(),
                raw_data=body.raw_data,
            )

        session.add(opp)
        await session.flush()
        await session.refresh(opp)

        return AdminOpportunityRead.model_validate(opp)


@router.put("/{opportunity_id}", response_model=AdminOpportunityRead)
async def update_opportunity(
    opportunity_id: str, body: AdminOpportunityUpdate
) -> AdminOpportunityRead:
    async with get_db_transaction_session() as session:
        opp = (
            await session.execute(
                select(Opportunity).where(Opportunity.id == opportunity_id)
            )
        ).scalar_one_or_none()

        if not opp:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found")

        for field, value in body.model_dump(exclude_unset=True).items():
            setattr(opp, field, value)

        session.add(opp)
        await session.flush()
        await session.refresh(opp)

        return AdminOpportunityRead.model_validate(opp)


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

        await session.delete(opp)
