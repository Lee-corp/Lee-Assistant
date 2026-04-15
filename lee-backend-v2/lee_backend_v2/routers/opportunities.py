import logging

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_backend_v2.core.config import get_settings
from lee_shared.dependencies import get_current_user
from lee_shared.models import Opportunity, UserOpportunity
from lee_shared.config import get_settings
from lee_shared.schemas.opportunity import (
    OpportunityCreate,
    OpportunityRead,
    OpportunitySortField,
    OpportunityWithMessageCount,
    PaginatedResponse,
    SortOrder,
    UpdateOpportunityDto,
)
from lee_shared.services.opportunity import (
    list_opportunities as list_opportunities_service,
    get_opportunity as get_opportunity_service,
    get_opportunity_by_salesforce_id as get_opportunity_by_sf_service,
    delete_opportunity as delete_opportunity_service,
)
from lee_backend_v2.services.opportunity import (
    create_opportunity as create_opportunity_service,
    update_opportunity as update_opportunity_service,
)
from lee_backend_v2.services.opportunity import (
    create_opportunity as create_opportunity_service,
    update_opportunity as update_opportunity_service,
)
from lee_shared.services.prompting import get_active_prompt
from pydantic_ai import Agent
from lee_shared.services.agent.dependencies import get_model, AgentDeps
from pydantic import BaseModel

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/opportunities", tags=["opportunities"])


@router.get("", response_model=PaginatedResponse[OpportunityWithMessageCount])
async def list_opportunities(
    cursor: str | None = Query(None),
    limit: int | None = Query(None),
    search: str | None = Query(None),
    only_mine: bool | None = Query(None, alias="onlyMine"),
    only_closed: bool | None = Query(None, alias="onlyClosed"),
    only_open: bool | None = Query(None, alias="onlyOpen"),
    only_won: bool | None = Query(None, alias="onlyWon"),
    only_discussed: bool | None = Query(None, alias="onlyDiscussed"),
    sort_by: OpportunitySortField | None = Query(None, alias="sortBy"),
    sort_order: SortOrder | None = Query(None, alias="sortOrder"),
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]

    async with get_db_read_session() as session:
        return await list_opportunities_service(
            session, user_id,
            cursor=cursor, limit=limit, search=search,
            only_mine=only_mine, only_closed=only_closed,
            only_open=only_open, only_won=only_won,
            only_discussed=only_discussed,
            sort_by=sort_by, sort_order=sort_order,
        )


@router.post("", response_model=OpportunityRead, status_code=status.HTTP_201_CREATED)
async def create_opportunity(
    dto: OpportunityCreate,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]

    async with get_db_transaction_session() as session:
        opportunity = await create_opportunity_service(session, dto, user_id=user_id)

    return opportunity


@router.get("/sf/{salesforce_id}", response_model=OpportunityWithMessageCount)
async def get_by_salesforce_id(
    salesforce_id: str,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]

    async with get_db_read_session() as session:
        result = await get_opportunity_by_sf_service(session, salesforce_id, user_id)

    if not result:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found")

    return result


@router.get("/{opportunity_id}", response_model=OpportunityWithMessageCount)
async def get_opportunity(
    opportunity_id: str,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]

    async with get_db_read_session() as session:
        result = await get_opportunity_service(session, opportunity_id, user_id)

    if not result:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found")

    return result


ERROR_MAP = {
    "not_found": (status.HTTP_404_NOT_FOUND, "Opportunity not found"),
    "not_owner": (status.HTTP_403_FORBIDDEN, "Only the owner can modify this opportunity"),
    "is_salesforce": (status.HTTP_403_FORBIDDEN, "Cannot modify Salesforce opportunities"),
}


@router.put("/{opportunity_id}", response_model=OpportunityRead)
async def update_opportunity(
    opportunity_id: str,
    dto: UpdateOpportunityDto,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]

    async with get_db_transaction_session() as session:
        opp, error = await update_opportunity_service(session, opportunity_id, dto, user_id)

    if error:
        sc, detail = ERROR_MAP[error]
        raise HTTPException(status_code=sc, detail=detail)

    return opp


@router.delete("/{opportunity_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_opportunity(
    opportunity_id: str,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]

    async with get_db_transaction_session() as session:
        stmt = (
            select(Opportunity, UserOpportunity)
            .join(UserOpportunity, UserOpportunity.opportunity_id == Opportunity.id)
            .where(
                UserOpportunity.user_id == user_id,
                Opportunity.id == opportunity_id,
            )
        )
        row = (await session.execute(stmt)).first()
        if not row:
            sc, detail = ERROR_MAP["not_found"]
            raise HTTPException(status_code=sc, detail=detail)

        opp, user_opp = row

        if not user_opp.is_owner:
            sc, detail = ERROR_MAP["not_owner"]
            raise HTTPException(status_code=sc, detail=detail)

        if opp.source_id is not None:
            sc, detail = ERROR_MAP["is_salesforce"]
            raise HTTPException(status_code=sc, detail=detail)

        await delete_opportunity_service(session, opp)
    if error:
        sc, detail = ERROR_MAP[error]
        raise HTTPException(status_code=sc, detail=detail)

class MeddicResponse(BaseModel):
    meddic_analysis: str

@router.post("/{opportunity_id}/meddic", response_model=MeddicResponse)
async def generate_meddic_analysis(
    opportunity_id: str,
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["user_id"]
    settings = get_settings()

    # Step 1: Initialize standardized AgentDeps
    async with get_db_transaction_session() as session:
        deps = AgentDeps(
            session=session,
            settings=settings,
            user_id=user_id,
            opportunity_id=opportunity_id
        )
        
        # Step 2: Use the standard agent pipeline/architecture
        # We trigger the MEDDIC expert capability by asking for it explicitly.
        # Since MeddicCapability ('meddic_analyst') is registered, the agent has the expert instructions.
        from app.services.agent import Agent
        from app.services.agent.dependencies import get_model
        from app.services.agent.capabilities import get_capabilities
        from app.services.prompting import get_active_prompt
        
        # Fetch the expert prompt from the DB
        prompt_obj = await get_active_prompt(session, "meddic_analyst")
        system_prompt = prompt_obj.content
        
        # Create a specialized agent for this one-off report
        # We MUST pass capabilities so the agent can see the opportunity details (via SingleOppCapability).
        analysis_agent = Agent(
            get_model(), 
            system_prompt=system_prompt, 
            deps_type=AgentDeps,
            capabilities=get_capabilities()
        )
        
        user_prompt = "Perform the MEDDIC analysis for this opportunity now. Respond ONLY with the Markdown content."
        
        result = await analysis_agent.run(user_prompt, deps=deps)
        
        # Step 3: Persistence is handled by the capability's tool if called, 
        # but here we also save the direct output to be sure.
        from sqlalchemy import select
        from app.models import UserOpportunity, Opportunity
        
        stmt = (
            select(Opportunity)
            .join(UserOpportunity, UserOpportunity.opportunity_id == Opportunity.id)
            .where(
                UserOpportunity.user_id == user_id,
                Opportunity.id == opportunity_id,
            )
        )
        db_result = await session.execute(stmt)
        db_opp = db_result.scalar_one()
        db_opp.meddic_analysis = result.output
        
    return MeddicResponse(meddic_analysis=result.output)
