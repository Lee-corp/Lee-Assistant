import logging
import secrets

import bcrypt
from fastapi import APIRouter, Query, Request
from fastapi.responses import RedirectResponse
from sqlalchemy import or_, select
from sqlalchemy.orm import selectinload

from lee_shared.core.config import get_settings
from lee_shared.core.database import get_db_transaction_session
from lee_shared.dependencies import sign_tokens
from lee_shared.models import Account, OAuthAccount, OAuthProvider, User, UserRole

from lee_admin_backend.services.google_oauth import authorization_url, exchange_code

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/google")
async def google_login() -> RedirectResponse:
    return RedirectResponse(url=authorization_url())


@router.get("/google/callback")
async def google_callback(request: Request, state: str = Query(...)) -> RedirectResponse:
    settings = get_settings()
    user_info = await exchange_code(str(request.url), state)

    google_sub = user_info["id"]
    email = user_info.get("email", "")
    first_name = user_info.get("given_name", "")
    last_name = user_info.get("family_name", "")

    def _redirect(path: str) -> RedirectResponse:
        return RedirectResponse(url=f"{settings.admin_frontend_url}{path}")

    if not email:
        return _redirect("/auth/callback?error=not_authorized")

    async with get_db_transaction_session() as session:
        stmt = (
            select(Account)
            .options(selectinload(Account.user))
            .where(or_(Account.username == email, Account.email == email))
        )
        account = (await session.execute(stmt)).scalar_one_or_none()

        if account is None:
            # Auto-create a pending (non-admin) account; an admin promotes it via PUT /accounts/{id}
            user = User(first_name=first_name, last_name=last_name)
            session.add(user)
            await session.flush()

            account = Account(
                username=email,
                email=email,
                email_verified=True,
                hashed_password=bcrypt.hashpw(
                    secrets.token_urlsafe(32).encode(), bcrypt.gensalt(rounds=10)
                ).decode(),
                user_id=user.id,
                role=UserRole.user,
            )
            session.add(account)
            await session.flush()
            account.user = user

        if account.role != UserRole.admin:
            return _redirect("/auth/callback?error=pending")

        linked = (
            await session.execute(
                select(OAuthAccount.id).where(
                    OAuthAccount.provider == OAuthProvider.google,
                    OAuthAccount.provider_account_id == google_sub,
                    OAuthAccount.account_id == account.id,
                )
            )
        ).scalar_one_or_none()
        if linked is None:
            session.add(
                OAuthAccount(
                    provider=OAuthProvider.google,
                    provider_account_id=google_sub,
                    account_id=account.id,
                )
            )

        if not account.email_verified:
            account.email_verified = True
            session.add(account)

    access_token, refresh_token = sign_tokens(account.username, account.user.id)
    return _redirect(f"/auth/callback#access_token={access_token}&refresh_token={refresh_token}")
