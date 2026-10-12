import logging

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


def provider_type_value(integration: OrganizationKnowledgeBase) -> str:
    """Normalise the provider type to a plain string."""
    provider_type = integration.provider_type
    return getattr(provider_type, "value", provider_type)
