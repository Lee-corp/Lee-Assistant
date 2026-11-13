import logging
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlalchemy import select

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.dependencies import get_current_user
from lee_shared.models import Document, OrganizationKnowledgeBase, User, UserOpportunity
from lee_shared.schemas import KnowledgeBaseRetrieveRequest
from lee_shared.services.integrations import get_enabled_integrations
from lee_shared.services.knowledge_base import (
    build_authorization_url,
    connection_status,
    decode_state,
    encode_state,
    ensure_client,
    exchange_code_for_user,
    generate_pkce,
    get_knowledge_base_configs,
    is_oauth_config,
    provider_type_value,
    revoke_and_delete,
)
from lee_shared.services.knowledge_base.oauth import (
    McpOAuthError,
    McpOAuthNotConfigured,
)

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


class KnowledgeBaseOAuthConnectRequest(BaseModel):
    """Start an OAuth connection for the calling user.

    ``ext_id`` is the Chrome extension id, used to redirect the browser back to
    ``https://<ext_id>.chromiumapp.org/oauth-complete``. It is optional so the
    endpoint can also be exercised from a normal browser.
    """

    ext_id: str | None = None
    redirect: str | None = None


async def _get_integration_for_user(
    session, config_id: str, user_id: str
) -> OrganizationKnowledgeBase:
    org_id = await _get_user_org_id(session, user_id)
    integration = (
        await session.execute(
            select(OrganizationKnowledgeBase).where(
                OrganizationKnowledgeBase.id == config_id
            )
        )
    ).scalar_one_or_none()
    if integration is None or integration.org_id != org_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Knowledge base integration not found for your organization.",
        )
    return integration


def _extension_redirect(ext_id: str | None, **params: str) -> RedirectResponse | None:
    if not ext_id:
        return None
    query = urlencode({k: v for k, v in params.items() if v is not None})
    return RedirectResponse(url=f"https://{ext_id}.chromiumapp.org/oauth-complete?{query}")


def _integration_status(config: OrganizationKnowledgeBase, connection: dict | None) -> dict:
    config_data = getattr(config, "config", None) or {}
    auth_type = "oauth" if is_oauth_config(config_data) else "none"
    return {
        "id": config.id,
        "name": config.name,
        "provider_type": provider_type_value(config),
        "enabled": config.enabled,
        "auth_type": auth_type,
        "connected": bool(connection and connection.get("connected")),
        "needs_reconnect": bool(
            connection and connection.get("status") == "needs_reconnect"
        ),
        "expires_at": connection.get("expires_at") if connection else None,
    }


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
        statuses = []
        for config in configs:
            connection = None
            if is_oauth_config(getattr(config, "config", None) or {}):
                connection = await connection_status(session, config, user_id)
            statuses.append(_integration_status(config, connection))

    return statuses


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
            docs = await retrieve_context(
                session, org_id, opportunity_id, body.query, user_id=user_id
            )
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


@router.post("/oauth/{config_id}/connect")
async def connect_knowledge_base_oauth(
    config_id: str,
    body: KnowledgeBaseOAuthConnectRequest | None = None,
    current_user: dict = Depends(get_current_user),
):
    """Return an authorization URL for a user to connect an OAuth MCP server."""
    user_id = current_user["user_id"]
    request = body or KnowledgeBaseOAuthConnectRequest()

    async with get_db_transaction_session() as session:
        await _ensure_knowledge_base_enabled(session, user_id)
        integration = await _get_integration_for_user(session, config_id, user_id)

        config = integration.config or {}
        if provider_type_value(integration) != "mcp" or not is_oauth_config(config):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This knowledge base integration does not use OAuth.",
            )

        try:
            client = await ensure_client(session, integration)
        except McpOAuthError as exc:
            logger.exception("Could not prepare OAuth client for %s", config_id)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(exc),
            ) from exc

        verifier, _ = generate_pkce()
        state = encode_state(
            user_id=user_id,
            knowledge_base_id=integration.id,
            ext_id=request.ext_id,
            code_verifier=verifier,
            redirect=request.redirect,
        )
        authorization_url = build_authorization_url(
            client,
            state=state,
            code_verifier=verifier,
            config=config,
        )

    return {"authorization_url": authorization_url}


@router.get("/oauth/callback")
async def knowledge_base_oauth_callback(
    state: str = Query(...),
    code: str | None = Query(None),
    error: str | None = Query(None),
):
    """Handle the OAuth redirect, store the user's tokens, and return to the app."""
    try:
        payload = decode_state(state)
    except McpOAuthError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc

    ext_id = payload.get("ext")
    config_id = payload["kb"]
    user_id = payload["sub"]

    if error:
        redirect = _extension_redirect(
            ext_id, kb_oauth="error", config_id=config_id, error=error
        )
        if redirect:
            return redirect
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"OAuth authorization failed: {error}",
        )

    if not code:
        redirect = _extension_redirect(
            ext_id, kb_oauth="error", config_id=config_id, error="missing_code"
        )
        if redirect:
            return redirect
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OAuth callback did not include a code.",
        )

    try:
        async with get_db_transaction_session() as session:
            integration = (
                await session.execute(
                    select(OrganizationKnowledgeBase).where(
                        OrganizationKnowledgeBase.id == config_id
                    )
                )
            ).scalar_one_or_none()
            if integration is None:
                raise McpOAuthNotConfigured("Knowledge base integration not found.")
            if not is_oauth_config(integration.config or {}):
                raise McpOAuthNotConfigured(
                    "This knowledge base integration is not configured for OAuth."
                )

            client = await ensure_client(session, integration)
            await exchange_code_for_user(
                session,
                client,
                user_id=user_id,
                code=code,
                code_verifier=payload["verifier"],
                config=integration.config or {},
            )
    except McpOAuthError as exc:
        logger.exception("Knowledge base OAuth callback failed for %s", config_id)
        redirect = _extension_redirect(
            ext_id, kb_oauth="error", config_id=config_id, error=str(exc)
        )
        if redirect:
            return redirect
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc

    redirect = _extension_redirect(
        ext_id, kb_oauth="connected", config_id=config_id
    )
    if redirect:
        return redirect
    return {"status": "ok", "config_id": config_id}


@router.get("/oauth/{config_id}/status")
async def get_knowledge_base_oauth_status(
    config_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Return the current user's OAuth connection state for an integration."""
    user_id = current_user["user_id"]

    async with get_db_read_session() as session:
        integration = await _get_integration_for_user(session, config_id, user_id)
        status_data = await connection_status(session, integration, user_id)

    return status_data


@router.delete("/oauth/{config_id}", status_code=status.HTTP_204_NO_CONTENT)
async def disconnect_knowledge_base_oauth(
    config_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Revoke and delete the current user's OAuth tokens for an integration."""
    user_id = current_user["user_id"]

    async with get_db_transaction_session() as session:
        integration = await _get_integration_for_user(session, config_id, user_id)
        await revoke_and_delete(session, integration, user_id)
