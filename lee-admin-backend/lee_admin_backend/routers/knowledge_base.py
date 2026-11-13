import copy
import logging

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import delete, func, select

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.models import (
    KnowledgeBaseOAuthClient,
    OrgFeatures,
    Organization,
    OrganizationKnowledgeBase,
)
from lee_shared.schemas import (
    KnowledgeBaseConfigCreate,
    KnowledgeBaseConfigRead,
    KnowledgeBaseConfigUpdate,
    KnowledgeBaseTestResult,
)
from lee_shared.services.knowledge_base import (
    build_mcp_toolset,
    discover_tools,
    ensure_client,
    http_retrieve,
    is_oauth_config,
    oauth_config,
    provider_type_value,
)
from lee_shared.services.knowledge_base.crypto import encrypt_secret

from lee_admin_backend.schemas.common import AdminListResponse

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/knowledge-base", tags=["knowledge-base"])


def _redact_config(config: dict | None) -> dict:
    """Never return OAuth client secrets from the admin API.

    The encrypted copy lives in ``knowledge_base_oauth_clients``, so dropping
    the plaintext field from the returned config is safe and avoids writing a
    placeholder secret back on the next save.
    """
    data = copy.deepcopy(config or {})
    auth = data.get("auth")
    if isinstance(auth, dict):
        auth.pop("client_secret", None)
        client = auth.get("client")
        if isinstance(client, dict):
            client.pop("client_secret", None)
    return data


def _to_read(row: OrganizationKnowledgeBase) -> KnowledgeBaseConfigRead:
    result = KnowledgeBaseConfigRead.model_validate(row)
    return result.model_copy(update={"config": _redact_config(result.config)})


async def _persist_config_secret(session, integration: OrganizationKnowledgeBase) -> None:
    """Move a plaintext OAuth client secret out of ``config`` into encrypted storage."""
    config = integration.config or {}
    if not is_oauth_config(config):
        return

    auth = oauth_config(config)
    nested = auth.get("client") if isinstance(auth.get("client"), dict) else {}
    secret = auth.get("client_secret") or nested.get("client_secret")
    if not secret:
        return

    client_id = auth.get("client_id") or nested.get("client_id")
    if not client_id:
        return

    row = (
        await session.execute(
            select(KnowledgeBaseOAuthClient).where(
                KnowledgeBaseOAuthClient.knowledge_base_id == integration.id
            )
        )
    ).scalar_one_or_none()
    if row is None:
        row = KnowledgeBaseOAuthClient(knowledge_base_id=integration.id)

    scopes = auth.get("scopes")
    if isinstance(scopes, str):
        scopes = scopes.split()
    elif not isinstance(scopes, list):
        scopes = []

    row.server_url = str(config.get("url") or "")
    row.client_id = str(client_id)
    row.client_secret_encrypted = encrypt_secret(str(secret))
    row.token_endpoint_auth_method = str(
        auth.get("token_endpoint_auth_method") or "client_secret_post"
    )
    row.scopes = [str(scope) for scope in scopes]
    row.extra_authorization_params = dict(auth.get("extra_authorization_params") or {})
    session.add(row)

    auth.pop("client_secret", None)
    if isinstance(auth.get("client"), dict):
        auth["client"].pop("client_secret", None)
    integration.config = config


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
        data=[_to_read(row) for row in rows],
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

    return _to_read(config)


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
        # The id is generated by the database; load it before writing the
        # OAuth client row that references it.
        await session.refresh(config)
        await _persist_config_secret(session, config)
        await _sync_org_feature(session, config.org_id)
        await session.refresh(config)

        return _to_read(config)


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
        if not is_oauth_config(config.config or {}):
            # Drop OAuth registration/tokens when the integration no longer
            # uses OAuth (or its config was replaced).
            await session.execute(
                delete(KnowledgeBaseOAuthToken).where(
                    KnowledgeBaseOAuthToken.knowledge_base_id == config.id
                )
            )
            await session.execute(
                delete(KnowledgeBaseOAuthClient).where(
                    KnowledgeBaseOAuthClient.knowledge_base_id == config.id
                )
            )
        await _persist_config_secret(session, config)
        await _sync_org_feature(session, config.org_id)
        if previous_org_id != config.org_id:
            await _sync_org_feature(session, previous_org_id)
        await session.refresh(config)

        return _to_read(config)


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
    """Verify an integration.

    Static MCP servers can be fully tested. OAuth MCP servers are verified up to
    discovery + client registration; listing tools requires a user token and is
    tested from the app after the user connects.
    """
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
        if provider_type == "mcp" and is_oauth_config(provider_config):
            # DCR/static client preparation writes a row, so use a transaction
            # session for the OAuth branch only.
            async with get_db_transaction_session() as session:
                oauth_config_row = (
                    await session.execute(
                        select(OrganizationKnowledgeBase).where(
                            OrganizationKnowledgeBase.id == config_id
                        )
                    )
                ).scalar_one()
                client = await ensure_client(session, oauth_config_row)
            return KnowledgeBaseTestResult(
                ok=True,
                provider_type=provider_type,
                message=(
                    "OAuth discovery and client registration succeeded. "
                    f"Authorization server: {client.authorization_endpoint}. "
                    "Connect from the app to verify the user's tools."
                ),
            )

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
