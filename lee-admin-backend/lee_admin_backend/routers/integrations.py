"""Admin management of global integration feature flags.

This is the runtime kill switch: toggling an integration off here hides it
for every user immediately (user backend availability checks read the same
``integration_flags`` table on each request) without a redeploy. Disabling
does not delete data or stop org-level background syncs.
"""

import logging

from fastapi import APIRouter, Depends, HTTPException, status

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.dependencies import get_current_user
from lee_shared.services.integrations import (
    IntegrationDefinition,
    UnknownIntegrationError,
    get_global_flag_rows,
    get_integration_registry,
    set_global_flag,
)

from lee_admin_backend.schemas.integrations import (
    AdminIntegrationStatus,
    IntegrationFlagUpdate,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/integrations", tags=["integrations"])


def _to_status(definition: IntegrationDefinition, flag) -> AdminIntegrationStatus:
    return AdminIntegrationStatus(
        key=definition.key.value,
        label=definition.label,
        description=definition.description,
        # Absent flag row means enabled (fail-open).
        is_enabled=True if flag is None else bool(flag.is_enabled),
        coming_soon=definition.coming_soon,
        updated_by=flag.updated_by if flag is not None else None,
        updated_at=flag.updated_at if flag is not None else None,
    )


def _definition_for(integration_key: str) -> IntegrationDefinition | None:
    return next(
        (d for d in get_integration_registry() if d.key.value == integration_key),
        None,
    )


@router.get("", response_model=list[AdminIntegrationStatus])
async def list_integrations() -> list[AdminIntegrationStatus]:
    """List every registered integration with its current global state."""
    async with get_db_read_session() as session:
        flag_rows = await get_global_flag_rows(session)

    return [
        _to_status(definition, flag_rows.get(definition.key.value))
        for definition in get_integration_registry()
    ]


@router.put("/{integration_key}", response_model=AdminIntegrationStatus)
async def set_integration_flag(
    integration_key: str,
    body: IntegrationFlagUpdate,
    current_user: dict = Depends(get_current_user),
) -> AdminIntegrationStatus:
    """Enable or disable an integration globally, for all users, at runtime.

    Admin-only: the router is registered with ``require_role(admin)`` in
    ``main.py``; this dependency only supplies the acting admin for auditing.
    """
    async with get_db_transaction_session() as session:
        try:
            flag = await set_global_flag(
                session,
                integration_key,
                body.enabled,
                updated_by=current_user.get("username"),
            )
        except UnknownIntegrationError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unknown integration '{integration_key}'.",
            )

    definition = _definition_for(integration_key)
    if definition is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown integration '{integration_key}'.",
        )

    return _to_status(definition, flag)
