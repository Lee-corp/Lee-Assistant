"""Integration registry and per-user/global integration settings.

Single source of truth for which integrations exist (Modjo and chat file
attachments today; Ringover and email coming later), whether they are
available for a user, and whether the user (or an admin, globally) has them
enabled.

The effective state of an integration for a user is:

    active = global_flag AND org_available AND user_enabled

- ``global_flag``  : runtime kill switch managed from the admin app
                     (``integration_flags`` rows; absent row = enabled).
- ``org_available``: entitlement check — org feature flag or org-scoped
                     credentials (e.g. Modjo API key).
- ``user_enabled`` : the user's own preference (``user_integrations`` rows;
                     absent row = registry default, enabled).

Disabling never deletes data or blocks org-level webhooks/background syncs;
it only stops the integration from being used for that scope.
"""

import json
import logging
from dataclasses import dataclass
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from lee_shared.core.config import get_settings
from lee_shared.models import (
    IntegrationFlag,
    IntegrationKey,
    OrgFeatures,
    Organization,
    User,
    UserIntegration,
)

logger = logging.getLogger(__name__)


class UnknownIntegrationError(Exception):
    """Raised when an integration key is not part of the registry."""

    def __init__(self, key: str):
        self.key = key
        super().__init__(f"Unknown integration '{key}'.")


class IntegrationUnavailableError(Exception):
    """Raised when trying to enable an integration that is not available."""

    def __init__(self, key: str):
        self.key = key
        super().__init__(f"Integration '{key}' is not available for this account.")


class UserNotFoundError(Exception):
    """Raised when the user an integration state is resolved for does not exist."""

    def __init__(self, user_id: str):
        self.user_id = user_id
        super().__init__(f"User '{user_id}' not found.")


@dataclass(frozen=True)
class IntegrationDefinition:
    key: IntegrationKey
    label: str
    description: str
    default_enabled: bool = True
    coming_soon: bool = False
    org_feature: OrgFeatures | None = None


INTEGRATIONS: dict[IntegrationKey, IntegrationDefinition] = {
    IntegrationKey.modjo: IntegrationDefinition(
        key=IntegrationKey.modjo,
        label="Modjo",
        description="Enrich Lee with call recordings and AI-generated deal summaries.",
        org_feature=OrgFeatures.Modjo,
    ),
    IntegrationKey.attachments: IntegrationDefinition(
        key=IntegrationKey.attachments,
        label="File Attachments",
        description="Attach files to your messages so Lee can use them as context.",
    ),
    IntegrationKey.knowledge_base: IntegrationDefinition(
        key=IntegrationKey.knowledge_base,
        label="Knowledge Base",
        description="Let Lee consult your organization's internal knowledge base during conversations.",
        org_feature=OrgFeatures.KnowledgeBase,
    ),
    IntegrationKey.mcp: IntegrationDefinition(
        key=IntegrationKey.mcp,
        label="External AI Tools (MCP)",
        description=(
            "Connect external AI tools such as Claude and ChatGPT to your "
            "opportunity context through a secure MCP server."
        ),
        # Intentionally org-agnostic: availability is the global admin kill
        # switch plus each user's own opt-in (no org entitlement).
        default_enabled=False,
    ),
    IntegrationKey.ringover: IntegrationDefinition(
        key=IntegrationKey.ringover,
        label="Ringover",
        description="Add calling context from Ringover to your conversations with Lee.",
        coming_soon=True,
    ),
    IntegrationKey.email: IntegrationDefinition(
        key=IntegrationKey.email,
        label="Email",
        description=(
            "Add recent emails with your opportunity contact to your conversations with Lee "
            "(from Salesforce, or from Gmail if you connect it)."
        ),
    ),
}

# Ordered registry access for admin listings.
INTEGRATION_LIST: list[IntegrationDefinition] = list(INTEGRATIONS.values())


def get_integration_registry() -> list[IntegrationDefinition]:
    """Return the registry definitions in a stable order."""
    return INTEGRATION_LIST


def _definition_for(key: str) -> IntegrationDefinition:
    try:
        return INTEGRATIONS[IntegrationKey(key)]
    except ValueError:
        raise UnknownIntegrationError(key)


def _org_has_modjo_api_key(org_id: str | None) -> bool:
    """Check whether an org-scoped Modjo API key is configured.

    Mirrors the read semantics of ModjoConfigService (secrets file keyed by
    org_id) without importing the backend-v2 service layer.
    """
    if not org_id:
        return False

    return bool(_load_modjo_keys().get(org_id))


# Cache the Modjo secrets file, keyed on path → (mtime, keys). The file only
# changes when ops rotate keys, so this avoids a synchronous read + JSON parse
# on every gating request (chat, MEDDIC, Modjo, /integrations, /users/info).
_modjo_keys_cache: dict[str, tuple[float, dict]] = {}


def _load_modjo_keys() -> dict:
    secrets_path = Path(get_settings().modjo_secrets_path)
    try:
        mtime = secrets_path.stat().st_mtime
    except OSError:
        # A missing/unreadable file is the normal case for orgs without Modjo;
        # don't log on every request.
        _modjo_keys_cache.pop(str(secrets_path), None)
        return {}

    cache_key = str(secrets_path)
    cached = _modjo_keys_cache.get(cache_key)
    if cached is not None and cached[0] == mtime:
        return cached[1]

    try:
        with open(secrets_path, "r") as f:
            keys = json.load(f)
    except Exception as e:
        logger.error(f"Error loading Modjo keys: {e}")
        keys = {}

    _modjo_keys_cache[cache_key] = (mtime, keys)
    return keys


def _is_org_available(
    definition: IntegrationDefinition, org_features: set[str], org_id: str | None
) -> bool:
    """Is the integration usable by this org (entitlements/credentials)?"""
    if definition.coming_soon:
        return False

    if definition.org_feature is None:
        return True

    if definition.org_feature.value in org_features:
        return True

    if definition.key == IntegrationKey.modjo:
        return _org_has_modjo_api_key(org_id)

    return False


async def get_global_flag_rows(session: AsyncSession) -> dict[str, IntegrationFlag]:
    """Load all global integration flags, keyed by integration key."""
    rows = (await session.execute(select(IntegrationFlag))).scalars().all()
    return {row.integration_key: row for row in rows}


def is_globally_enabled(flag_rows: dict[str, IntegrationFlag], key: str) -> bool:
    """Global kill-switch state — absent row means enabled (fail-open)."""
    row = flag_rows.get(key)
    return True if row is None else bool(row.is_enabled)


async def get_user_integration_rows(
    session: AsyncSession, user_id: str
) -> dict[str, bool]:
    """Load a user's explicit integration preferences, keyed by integration key."""
    rows = (
        await session.execute(
            select(UserIntegration).where(UserIntegration.user_id == user_id)
        )
    ).scalars().all()
    return {row.integration_key: bool(row.is_enabled) for row in rows}


async def _load_state(
    session: AsyncSession, user_id: str, user: User | None = None
) -> tuple[User, dict[str, IntegrationFlag], dict[str, bool], set[str]]:
    if user is None:
        user = (
            await session.execute(select(User).where(User.id == user_id))
        ).scalar_one_or_none()

    if user is None:
        raise UserNotFoundError(user_id)

    flag_rows = await get_global_flag_rows(session)
    user_rows = await get_user_integration_rows(session, user_id)

    org_features: set[str] = set()
    if user.org_id:
        features = (
            await session.execute(
                select(Organization.features).where(Organization.id == user.org_id)
            )
        ).scalar_one_or_none()
        if features:
            org_features = {
                f.value if hasattr(f, "value") else str(f) for f in features
            }

    return user, flag_rows, user_rows, org_features


def _build_view(
    flag_rows: dict[str, IntegrationFlag],
    user_rows: dict[str, bool],
    org_features: set[str],
    org_id: str | None,
) -> list[dict]:
    view: list[dict] = []
    for definition in INTEGRATION_LIST:
        key = definition.key.value
        is_available = is_globally_enabled(flag_rows, key) and _is_org_available(
            definition, org_features, org_id
        )
        is_enabled = user_rows.get(key, definition.default_enabled)
        view.append(
            {
                "key": key,
                "is_enabled": is_enabled,
                "is_available": is_available,
                "coming_soon": definition.coming_soon,
            }
        )
    return view


async def resolve_integration_view(
    session: AsyncSession, user_id: str, user: User | None = None
) -> list[dict]:
    """Merged per-user view of every integration (used by GET /integrations).

    Pass ``user`` when the caller already loaded the row to skip a redundant query.
    """
    user, flag_rows, user_rows, org_features = await _load_state(session, user_id, user)
    return _build_view(flag_rows, user_rows, org_features, user.org_id)


async def get_enabled_integrations(
    session: AsyncSession, user_id: str, user: User | None = None
) -> frozenset[str]:
    """Integration keys that are active for this user right now.

    Applies the full chain: global kill switch AND org availability AND the
    user's own preference (default enabled when no row exists). Used to gate
    agent context and JIT syncs on every chat request.
    """
    enabled, _ = await get_enabled_integrations_with_org(session, user_id, user)
    return enabled


async def get_enabled_integrations_with_org(
    session: AsyncSession, user_id: str, user: User | None = None
) -> tuple[frozenset[str], str | None]:
    """Like :func:`get_enabled_integrations` but also returns the user's org id.

    Callers that build ``AgentDeps`` can pass the org id along so organization
    scoped tools (e.g. the knowledge base) don't need a second user lookup.
    """
    user, flag_rows, user_rows, org_features = await _load_state(session, user_id, user)
    view = _build_view(flag_rows, user_rows, org_features, user.org_id)
    enabled = frozenset(
        item["key"] for item in view if item["is_enabled"] and item["is_available"]
    )
    return enabled, user.org_id


async def set_integration_enabled(
    session: AsyncSession, user_id: str, key: str, enabled: bool
) -> None:
    """Upsert a user's preference for an integration.

    Enabling requires the integration to be currently available (global flag
    + org entitlement); disabling is always allowed.
    """
    definition = _definition_for(key)

    if enabled:
        user, flag_rows, _, org_features = await _load_state(session, user_id)
        is_available = is_globally_enabled(flag_rows, key) and _is_org_available(
            definition, org_features, user.org_id
        )
        if not is_available:
            raise IntegrationUnavailableError(key)
    else:
        # Disabling needs no availability data, but still confirm the user
        # exists so a stale token surfaces as UserNotFoundError (→ 404)
        # instead of an FK violation from the upsert below.
        exists = (
            await session.execute(select(User.id).where(User.id == user_id))
        ).scalar_one_or_none()
        if exists is None:
            raise UserNotFoundError(user_id)

    stmt = (
        pg_insert(UserIntegration)
        .values(user_id=user_id, integration_key=key, is_enabled=enabled)
        .on_conflict_do_update(
            index_elements=["user_id", "integration_key"],
            set_={"is_enabled": enabled, "updated_at": func.now()},
        )
    )
    await session.execute(stmt)


async def set_global_flag(
    session: AsyncSession, key: str, enabled: bool, updated_by: str | None = None
) -> IntegrationFlag:
    """Upsert the global (admin-managed) runtime flag for an integration."""
    _definition_for(key)

    stmt = (
        pg_insert(IntegrationFlag)
        .values(integration_key=key, is_enabled=enabled, updated_by=updated_by)
        .on_conflict_do_update(
            index_elements=["integration_key"],
            set_={"is_enabled": enabled, "updated_by": updated_by, "updated_at": func.now()},
        )
    )
    await session.execute(stmt)

    flag = (
        await session.execute(
            select(IntegrationFlag).where(IntegrationFlag.integration_key == key)
        )
    ).scalar_one()
    return flag
