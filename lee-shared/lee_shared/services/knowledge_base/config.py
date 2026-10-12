import logging
from urllib.parse import urlparse

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from lee_shared.models import OrganizationKnowledgeBase

logger = logging.getLogger(__name__)


async def get_knowledge_base_configs(
    session: AsyncSession, org_id: str | None
) -> list[OrganizationKnowledgeBase]:
    """Return the enabled knowledge base integrations for an organization."""
    if not org_id:
        return []

    result = await session.execute(
        select(OrganizationKnowledgeBase).where(
            OrganizationKnowledgeBase.org_id == org_id,
            OrganizationKnowledgeBase.enabled.is_(True),
        )
    )
    return list(result.scalars().all())


def validate_http_url(url: str) -> str:
    """Ensure a provider URL is an absolute http(s) URL.

    The URLs are admin-configured, but this bounds the server-side fetch surface
    to http(s) and rejects relative/scheme-relative targets.
    """
    parsed = urlparse(url or "")
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("Knowledge base url must be an absolute http(s) URL")
    return url


def provider_type_value(integration: OrganizationKnowledgeBase) -> str:
    """Normalise the provider type to a plain string."""
    provider_type = integration.provider_type
    return getattr(provider_type, "value", provider_type)
