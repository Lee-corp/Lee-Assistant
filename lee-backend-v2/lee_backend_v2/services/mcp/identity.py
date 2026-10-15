"""Map the identity asserted by an MCP auth provider to a Lee user.

MCP clients authenticate through the OAuth flow (currently guessed against the
user's Google identity). The token the MCP layer validates carries a subject
and/or an email; here we resolve that back to the Lee ``users.id`` we scope all
context reads against.
"""

from __future__ import annotations

import logging

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from lee_shared.models import Account, OAuthAccount, OAuthProvider

logger = logging.getLogger(__name__)


async def resolve_lee_user_id(
    session: AsyncSession,
    subject: str | None = None,
    email: str | None = None,
) -> str | None:
    """Return the Lee user id for an external identity, or ``None``.

    Resolution order:
    1. A linked OAuth account with a matching provider account id (the Google
       ``sub``), which is stable across email changes.
    2. A Lee account whose email matches the asserted email.
    """
    if subject:
        row = (
            await session.execute(
                select(Account)
                .join(OAuthAccount, OAuthAccount.account_id == Account.id)
                .where(
                    OAuthAccount.provider == OAuthProvider.google,
                    OAuthAccount.provider_account_id == subject,
                )
            )
        ).scalar_one_or_none()
        if row is not None and row.user_id:
            return row.user_id

    if email:
        row = (
            await session.execute(
                select(Account).where(Account.email == email)
            )
        ).scalar_one_or_none()
        if row is not None and row.user_id:
            return row.user_id

    logger.info("No Lee user linked for MCP identity (subject=%s, email=%s)", subject, email)
    return None


__all__ = ["resolve_lee_user_id"]
