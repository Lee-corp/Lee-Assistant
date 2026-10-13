import logging

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.models import OrgFeatures, Organization, OrganizationKnowledgeBase
from lee_shared.schemas import (
    KnowledgeBaseConfigCreate,
    KnowledgeBaseConfigRead,
    KnowledgeBaseConfigUpdate,
    KnowledgeBaseTestResult,
)
from lee_shared.services.knowledge_base import (
    build_mcp_toolset,
    discover_tools,
    http_retrieve,
    provider_type_value,
)

from lee_admin_backend.schemas.common import AdminListResponse

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/knowledge-base", tags=["knowledge-base"])


async def _sync_org_feature(session, org_id: str) -> None:
    """Keep an org's ``knowledge_base`` feature in sync with its configs.

    The integration registry gates availability on the org feature, so an org
    with at least one enabled knowledge base integration is entitled.
    """
    org = (
        await session.execute(select(Organization).where(Organization.id == org_id))
    ).scalar_one_or_none()
    if org is None:
        return

    has_enabled = (
        await session.execute(
            select(func.count(OrganizationKnowledgeBase.id)).where(
                OrganizationKnowledgeBase.org_id == org_id,
                OrganizationKnowledgeBase.enabled.is_(True),
            )
        )
    ).scalar_one() > 0

    features = list(org.features or [])
    if has_enabled and OrgFeatures.KnowledgeBase not in features:
        features.append(OrgFeatures.KnowledgeBase)
    elif not has_enabled:
        features = [f for f in features if f != OrgFeatures.KnowledgeBase]
    org.features = features


@router.get("", response_model=AdminListResponse[KnowledgeBaseConfigRead])
async def list_knowledge_bases(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    org_id: str | None = Query(None),
) -> AdminListResponse[KnowledgeBaseConfigRead]:
    async with get_db_read_session() as session:
        stmt = select(OrganizationKnowledgeBase)
        count_stmt = select(func.count(OrganizationKnowledgeBase.id))

        if org_id:
            stmt = stmt.where(OrganizationKnowledgeBase.org_id == org_id)
            count_stmt = count_stmt.where(OrganizationKnowledgeBase.org_id == org_id)

        total = (await session.execute(count_stmt)).scalar_one()
        rows = (
            await session.execute(
                stmt.order_by(OrganizationKnowledgeBase.created_at.desc())
                .offset(offset)
                .limit(limit)
            )
        ).scalars().all()

    return AdminListResponse(
        data=[KnowledgeBaseConfigRead.model_validate(row) for row in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{config_id}", response_model=KnowledgeBaseConfigRead)
async def get_knowledge_base(config_id: str) -> KnowledgeBaseConfigRead:
    async with get_db_read_session() as session:
        config = (
            await session.execute(
                select(OrganizationKnowledgeBase).where(
                    OrganizationKnowledgeBase.id == config_id
                )
            )
        ).scalar_one_or_none()

    if not config:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Knowledge base not found"
        )

    return KnowledgeBaseConfigRead.model_validate(config)


@router.post("", response_model=KnowledgeBaseConfigRead, status_code=status.HTTP_201_CREATED)
async def create_knowledge_base(body: KnowledgeBaseConfigCreate) -> KnowledgeBaseConfigRead:
    async with get_db_transaction_session() as session:
        config = OrganizationKnowledgeBase(
            org_id=body.org_id,
            name=body.name,
            provider_type=body.provider_type,
            enabled=body.enabled,
            config=body.config,
        )
        session.add(config)
        await session.flush()
        await _sync_org_feature(session, config.org_id)
        await session.refresh(config)

        return KnowledgeBaseConfigRead.model_validate(config)


@router.put("/{config_id}", response_model=KnowledgeBaseConfigRead)
async def update_knowledge_base(
    config_id: str, body: KnowledgeBaseConfigUpdate
) -> KnowledgeBaseConfigRead:
    async with get_db_transaction_session() as session:
        config = (
            await session.execute(
                select(OrganizationKnowledgeBase).where(
                    OrganizationKnowledgeBase.id == config_id
                )
            )
        ).scalar_one_or_none()

        if not config:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Knowledge base not found"
            )

        previous_org_id = config.org_id
        for field, value in body.model_dump(exclude_unset=True).items():
            setattr(config, field, value)

        session.add(config)
        await session.flush()
        await _sync_org_feature(session, config.org_id)
        if previous_org_id != config.org_id:
            await _sync_org_feature(session, previous_org_id)
        await session.refresh(config)

        return KnowledgeBaseConfigRead.model_validate(config)


@router.delete("/{config_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_knowledge_base(config_id: str) -> None:
    async with get_db_transaction_session() as session:
        config = (
            await session.execute(
                select(OrganizationKnowledgeBase).where(
                    OrganizationKnowledgeBase.id == config_id
                )
            )
        ).scalar_one_or_none()

        if not config:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Knowledge base not found"
            )

        org_id = config.org_id
        await session.delete(config)
        await session.flush()
        await _sync_org_feature(session, org_id)


@router.post("/{config_id}/test", response_model=KnowledgeBaseTestResult)
async def test_knowledge_base(config_id: str) -> KnowledgeBaseTestResult:
    """Verify an integration: list an MCP server's tools or run a sample HTTP query."""
    async with get_db_read_session() as session:
        config = (
            await session.execute(
                select(OrganizationKnowledgeBase).where(
                    OrganizationKnowledgeBase.id == config_id
                )
            )
        ).scalar_one_or_none()

    if not config:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Knowledge base not found"
        )

    provider_type = provider_type_value(config)
    provider_config = config.config or {}

    try:
        if provider_type == "mcp":
            toolset = build_mcp_toolset(provider_config)
            tools = await discover_tools(toolset)
            return KnowledgeBaseTestResult(
                ok=True, provider_type=provider_type, tools=tools
            )

        if provider_type == "http_prompt":
            docs = await http_retrieve(provider_config, "test", {})
            return KnowledgeBaseTestResult(
                ok=True, provider_type=provider_type, sample=docs
            )

        return KnowledgeBaseTestResult(
            ok=False,
            provider_type=provider_type,
            error=f"Unsupported provider type: {provider_type}",
        )
    except Exception as e:  # noqa: BLE001
        logger.exception("Knowledge base test failed for %s", config_id)
        return KnowledgeBaseTestResult(
            ok=False, provider_type=provider_type, error=str(e)
        )
