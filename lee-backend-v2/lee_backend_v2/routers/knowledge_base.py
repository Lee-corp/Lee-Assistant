import logging

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.dependencies import get_current_user
from lee_shared.models import Document, User, UserOpportunity
from lee_shared.schemas import KnowledgeBaseRetrieveRequest
from lee_shared.services.integrations import get_enabled_integrations
from lee_shared.services.knowledge_base import get_knowledge_base_configs, provider_type_value

from lee_backend_v2.services.knowledge_base import retrieve_context

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/knowledge-base", tags=["Knowledge Base"])


async def _ensure_knowledge_base_enabled(session, user_id: str) -> None:
    """Block knowledge base writes when the user has it disabled (or unavailable)."""
    enabled = await get_enabled_integrations(session, user_id)
    if "knowledge_base" not in enabled:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Knowledge base is disabled in your settings.",
        )


async def _verify_ownership(session, opportunity_id: str, user_id: str) -> None:
    result = await session.execute(
        select(UserOpportunity).where(
            UserOpportunity.opportunity_id == opportunity_id,
            UserOpportunity.user_id == user_id,
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Opportunity not found or not assigned to the current user.",
        )


async def _get_user_org_id(session, user_id: str) -> str | None:
    return (
        await session.execute(select(User.org_id).where(User.id == user_id))
    ).scalar_one_or_none()


@router.get("/context/{opportunity_id}")
async def get_knowledge_base_context(
    opportunity_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Return the knowledge base snippets retrieved for this opportunity."""
    user_id = current_user["user_id"]

    async with get_db_read_session() as session:
        await _verify_ownership(session, opportunity_id, user_id)
        docs_result = await session.execute(
            select(Document).where(
                Document.opportunity_id == opportunity_id,
                Document.document_type == "knowledge_base",
            )
        )
        docs = docs_result.scalars().all()

    return [
        {
            "id": doc.id,
            "title": doc.title,
            "content": doc.content,
            "created_at": doc.created_at.isoformat() if doc.created_at else None,
            "updated_at": doc.updated_at.isoformat() if doc.updated_at else None,
        }
        for doc in docs
    ]


@router.get("/integrations/{opportunity_id}")
async def get_knowledge_base_integrations(
    opportunity_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Return the enabled knowledge base integrations for the opportunity's org."""
    user_id = current_user["user_id"]

    async with get_db_read_session() as session:
        await _verify_ownership(session, opportunity_id, user_id)
        org_id = await _get_user_org_id(session, user_id)
        configs = await get_knowledge_base_configs(session, org_id)

    return [
        {
            "id": config.id,
            "name": config.name,
            "provider_type": provider_type_value(config),
            "enabled": config.enabled,
        }
        for config in configs
    ]


@router.post("/retrieve/{opportunity_id}")
async def retrieve_knowledge_base_context(
    opportunity_id: str,
    body: KnowledgeBaseRetrieveRequest,
    current_user: dict = Depends(get_current_user),
):
    """Run an on-demand knowledge base retrieval for a query.

    MCP integrations are queried by the agent through their own tools; this
    endpoint covers HTTP-backed integrations and the manual "fetch context"
    action in the UI.
    """
    user_id = current_user["user_id"]

    async with get_db_read_session() as session:
        await _ensure_knowledge_base_enabled(session, user_id)
        await _verify_ownership(session, opportunity_id, user_id)

    try:
        async with get_db_transaction_session() as session:
            org_id = await _get_user_org_id(session, user_id)
            docs = await retrieve_context(session, org_id, opportunity_id, body.query)
    except Exception as e:  # noqa: BLE001
        logger.error(
            "Knowledge base retrieve failed for opportunity %s: %s",
            opportunity_id,
            e,
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve knowledge base context. Please try again later.",
        )

    return {
        "status": "ok",
        "documents": [doc.model_dump() for doc in docs],
    }
