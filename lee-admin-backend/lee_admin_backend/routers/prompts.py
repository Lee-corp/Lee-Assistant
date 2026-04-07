from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.dependencies import get_current_user
from lee_shared.models import SystemPrompt, User
from lee_shared.schemas.prompt import SystemPromptCreate, SystemPromptRead
from lee_shared.services.prompting import (
    get_prompt_names,
    set_active_prompt,
    update_prompt,
)

from lee_admin_backend.schemas.common import AdminListResponse

router = APIRouter(prefix="/prompts", tags=["prompts"])


@router.get("/names", response_model=list[dict[str, str]])
async def list_prompt_names() -> list[dict[str, str]]:
    async with get_db_read_session() as session:
        return await get_prompt_names(session)


@router.get("", response_model=AdminListResponse[SystemPromptRead])
async def list_prompts(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    name: str | None = Query(None),
    is_active: bool | None = Query(None),
) -> AdminListResponse[SystemPromptRead]:
    async with get_db_read_session() as session:
        stmt = select(SystemPrompt).options(selectinload(SystemPrompt.author))
        count_stmt = select(func.count(SystemPrompt.id))

        if name:
            stmt = stmt.where(SystemPrompt.name == name)
            count_stmt = count_stmt.where(SystemPrompt.name == name)

        if is_active is not None:
            stmt = stmt.where(SystemPrompt.is_active == is_active)
            count_stmt = count_stmt.where(SystemPrompt.is_active == is_active)

        total = (await session.execute(count_stmt)).scalar_one()
        rows = (
            await session.execute(
                stmt.order_by(SystemPrompt.created_at.desc()).offset(offset).limit(limit)
            )
        ).scalars().all()

    return AdminListResponse(
        data=[SystemPromptRead.model_validate(p) for p in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{prompt_id}", response_model=SystemPromptRead)
async def get_prompt(prompt_id: str) -> SystemPromptRead:
    async with get_db_read_session() as session:
        prompt = (
            await session.execute(
                select(SystemPrompt)
                .options(selectinload(SystemPrompt.author))
                .where(SystemPrompt.id == prompt_id)
            )
        ).scalar_one_or_none()

    if not prompt:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Prompt not found")

    return SystemPromptRead.model_validate(prompt)


@router.post("", response_model=SystemPromptRead, status_code=status.HTTP_201_CREATED)
async def create_prompt(
    body: SystemPromptCreate,
    current_user: dict = Depends(get_current_user),
) -> SystemPromptRead:
    async with get_db_transaction_session() as session:
        author = (
            await session.execute(
                select(User).where(User.id == current_user["user_id"])
            )
        ).scalar_one_or_none()
        if not author:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authenticated user not found",
            )

        prompt = await update_prompt(
            session,
            name=body.name,
            bump=body.bump,
            content=body.content,
            author=author,
            change_notes=body.change_notes,
            is_active=body.is_active,
        )
        await session.refresh(prompt, attribute_names=["author"])
        return SystemPromptRead.model_validate(prompt)


@router.put("/{name}/active", response_model=SystemPromptRead)
async def set_prompt_active(name: str, version: str = Query(...)) -> SystemPromptRead:
    async with get_db_transaction_session() as session:
        try:
            prompt = await set_active_prompt(session, name, version)
        except Exception as e:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
        return SystemPromptRead.model_validate(prompt)


@router.delete("/{prompt_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_prompt(prompt_id: str) -> None:
    async with get_db_transaction_session() as session:
        prompt = (
            await session.execute(
                select(SystemPrompt).where(SystemPrompt.id == prompt_id)
            )
        ).scalar_one_or_none()

        if not prompt:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Prompt not found")

        await session.delete(prompt)
