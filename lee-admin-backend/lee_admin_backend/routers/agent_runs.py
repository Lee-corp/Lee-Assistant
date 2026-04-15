from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from lee_shared.core.database import get_db_read_session
from lee_shared.models import AgentRun, AgentRunMessage

from lee_admin_backend.schemas.agent_runs import (
    AdminAgentRunDetail,
    AdminAgentRunMessageRead,
    AdminAgentRunRead,
)
from lee_admin_backend.schemas.common import AdminListResponse

router = APIRouter(prefix="/agent-runs", tags=["agent-runs"])


@router.get("", response_model=AdminListResponse[AdminAgentRunRead])
async def list_agent_runs(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    agent_name: str | None = Query(None),
    model_name: str | None = Query(None),
) -> AdminListResponse[AdminAgentRunRead]:
    async with get_db_read_session() as session:
        stmt = select(AgentRun)
        count_stmt = select(func.count(AgentRun.id))

        if agent_name:
            stmt = stmt.where(AgentRun.agent_name == agent_name)
            count_stmt = count_stmt.where(AgentRun.agent_name == agent_name)

        if model_name:
            stmt = stmt.where(AgentRun.model_name == model_name)
            count_stmt = count_stmt.where(AgentRun.model_name == model_name)

        total = (await session.execute(count_stmt)).scalar_one()
        rows = (
            await session.execute(
                stmt.order_by(AgentRun.created_at.desc()).offset(offset).limit(limit)
            )
        ).scalars().all()

    return AdminListResponse(
        data=[AdminAgentRunRead.model_validate(r) for r in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{agent_run_id}", response_model=AdminAgentRunDetail)
async def get_agent_run(agent_run_id: str) -> AdminAgentRunDetail:
    async with get_db_read_session() as session:
        run = (
            await session.execute(select(AgentRun).where(AgentRun.id == agent_run_id))
        ).scalar_one_or_none()

        if not run:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent run not found")

        run_messages = (
            await session.execute(
                select(AgentRunMessage)
                .where(AgentRunMessage.agent_run_id == run.id)
                .order_by(AgentRunMessage.seq)
            )
        ).scalars().all()

    return AdminAgentRunDetail(
        id=run.id,
        message_id=run.message_id,
        agent_name=run.agent_name,
        model_name=run.model_name,
        output=run.output,
        input_tokens=run.input_tokens,
        output_tokens=run.output_tokens,
        total_tokens=run.total_tokens,
        cost=run.cost,
        duration_ms=run.duration_ms,
        created_at=run.created_at,
        messages=[AdminAgentRunMessageRead.model_validate(m) for m in run_messages],
    )
