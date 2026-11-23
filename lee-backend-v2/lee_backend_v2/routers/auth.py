import asyncio
import json
import logging
import secrets
import time
import urllib.parse
from datetime import datetime, timedelta, timezone
from pathlib import Path

import bcrypt as _bcrypt
import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status, Request
from fastapi.responses import HTMLResponse, RedirectResponse
from jose import JWTError, jwt
from pydantic import BaseModel
from sqlalchemy import delete, or_, select
from sqlalchemy.orm import selectinload
from sse_starlette.sse import EventSourceResponse

from lee_shared.core.config import get_settings
from lee_shared.core.crypto import TokenCryptoError, decrypt_token, encrypt_token, is_crypto_configured
from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.core.salesforce import (
    exchange_code_for_tokens,
    generate_pkce_pair,
    get_authorization_url,
    pop_code_verifier,
    sf_connection_events,
    store_code_verifier,
)
from lee_shared.dependencies import ACCESS_TOKEN_EXPIRE_SECONDS, get_current_user, sign_tokens
from lee_shared.models import (
    Account,
    OAuthAccount,
    OAuthProvider,
    OpportunityEmailContext,
    Organization,
    TokenKind,
    User,
    VerificationToken,
)
from lee_shared.schemas.auth import (
    AccessTokenResponse,
    AuthTokensResponse,
    ForgotPasswordRequest,
    LoginRequest,
    RefreshTokenRequest,
    RegisterRequest,
    ResetPasswordRequest,
    ValidateResponse,
    VerifyEmailRequest,
)
from lee_shared.services.email import get_email_service
from lee_backend_v2.services.oauth import get_oauth_service
from lee_backend_v2.services.email_context.gmail import GMAIL_READONLY_SCOPE, revoke_token as revoke_gmail_token
from lee_backend_v2.services.auth import get_auth_service
from lee_backend_v2.services.code_verification import get_verification_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])
page_router = APIRouter(tags=["pages"])


@router.post("/login", response_model=AuthTokensResponse)
async def login(body: LoginRequest):
    auth_service = get_auth_service()

    account = await auth_service.get_user(body.username)

    if not account or not auth_service.match_password(account, body.password):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid username or password")

    tokens = await auth_service.generate_tokens(account)
    requires_verification = not await auth_service.is_email_verified(account)

    return {**tokens, "requires_verification": requires_verification}


@router.post("/register", response_model=AuthTokensResponse)
async def register(body: RegisterRequest):
    auth_service = get_auth_service()
    verification_service = get_verification_service()

    async with get_db_transaction_session() as session:
        account = await auth_service.create_user(body, session)

        if not account:
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Could not create user account.")

        tokens = await auth_service.generate_tokens(account, session)

    await verification_service.emit_event(TokenKind.email_verification, {
        "account_id": body.email,
        "status": "info",
        "message": "Generating OTP code..."
    })
    _, otp_code = await verification_service.generate_token(account, TokenKind.email_verification)

    try:
        await verification_service.emit_event(TokenKind.email_verification, {
            "account_id": body.email,
            "status": "info",
            "message": "Sending verification email..."
        })
        await get_email_service().send_verification_otp(body.email, otp_code, body.first_name)
        await verification_service.emit_event(TokenKind.email_verification, {
            "account_id": body.email,
            "status": "info",
            "message": "Verification email sent successfully! Check your inbox/spam folder"
        })
    except Exception:
        logger.exception("Failed to send verification email")
        await verification_service.emit_event(TokenKind.email_verification, {
            "account_id": body.email,
            "status": "error",
            "message": "Failed to send verification email. Please try again."
        })

    return {
        "access_token": tokens['access_token'],
        "refresh_token": tokens['refresh_token'],
        "requires_verification": True,
    }


@router.post("/validate", response_model=ValidateResponse)
async def validate(body: dict):
    auth_service = get_auth_service()
    token = body.get("token")

    account = await auth_service.validate_token(token)

    return {"username": account.username, "user_id": account.user.id}


@router.post("/refresh", response_model=AccessTokenResponse)
async def refresh(body: RefreshTokenRequest):
    auth_service = get_auth_service()

    access_token = await auth_service.refresh_token(body.refresh_token)

    return {"access_token": access_token}


@router.post("/verify-email")
async def verify_email(body: VerifyEmailRequest, current_user: dict = Depends(get_current_user)):
    auth_service = get_auth_service()
    verification_service = get_verification_service()

    account = await auth_service.get_user(current_user["username"])

    if not account:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")

    if account.email_verified:
        await verification_service.emit_event(TokenKind.email_verification, {
            "account_id": account.email,
            "status": "error",
            "message": "Email already verified"
        })
        return {"detail": "Email already verified"}

    token_record = await verification_service.get_pending_verification_account(account, TokenKind.email_verification)

    if not token_record or not verification_service.check_token(body.otp_code, token_record.token_hash):
        await verification_service.emit_event(TokenKind.email_verification, {
            "account_id": account.email,
            "status": "error",
            "message": "Invalid or expired verification code"
        })
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired verification code")

    async with get_db_transaction_session() as session:
        token_record.used_at = datetime.now(timezone.utc).replace(tzinfo=None)
        account.email_verified = True
        session.add(token_record)
        session.add(account)

    await verification_service.emit_event(TokenKind.email_verification, {
        "account_id": account.email,
        "status": "success",
        "message": "Email verified successfully"
    })

    try:
        await get_email_service().send_welcome(account.email, account.user.first_name or "")
        await verification_service.emit_event(TokenKind.email_verification, {
            "account_id": account.email,
            "status": "success",
            "message": "Welcome email sent successfully"
        })
    except Exception:
        await verification_service.emit_event(TokenKind.email_verification, {
            "account_id": account.email,
            "status": "error",
            "message": "Failed to send welcome email"
        })
        logger.exception("Failed to send welcome email")

    return {"detail": "Email verified successfully"}


@router.post("/resend-verification")
async def resend_verification(current_user: dict = Depends(get_current_user)):
    auth_service = get_auth_service()
    verification_service = get_verification_service()

    account = await auth_service.get_user(current_user["username"])

    if not account:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")

    if account.email_verified:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already verified")

    await verification_service.emit_event(TokenKind.email_verification, {
        "account_id": account.email,
        "status": "info",
        "message": "Generating OTP code..."
    })
    _, otp_code = await verification_service.generate_token(account, TokenKind.email_verification)

    try:
        await verification_service.emit_event(TokenKind.email_verification, {
            "account_id": account.email,
            "status": "info",
            "message": "Sending verification email..."
        })
        await get_email_service().send_verification_otp(account.email, otp_code, account.user.first_name or "")
        await verification_service.emit_event(TokenKind.email_verification, {
            "account_id": account.email,
            "status": "info",
            "message": "Verification email sent successfully! Check your inbox/spam folder"
        })
    except Exception:
        logger.exception("Failed to resend verification email")
        await verification_service.emit_event(TokenKind.email_verification, {
            "account_id": account.email,
            "status": "error",
            "message": "Failed to send verification email. Please contact support if this persists."
        })

    return {"detail": "Verification code resent"}


@router.post("/forgot-password")
async def forgot_password(body: ForgotPasswordRequest):
    auth_service = get_auth_service()
    verification_service = get_verification_service()

    account = await auth_service.get_user(body.email)

    if not account:
        # Don't reveal whether the email exists
        return {"detail": "If an account with that email exists, a password reset link has been sent"}

    _, raw_token = await verification_service.generate_token(account, TokenKind.password_reset)

    try:
        await get_email_service().send_password_reset(body.email, raw_token, account.user.first_name or "")
    except Exception:
        logger.exception("Failed to send password reset email")

    return {"detail": "If an account with that email exists, a password reset link has been sent"}


@router.post("/reset-password")
async def reset_password(body: ResetPasswordRequest):
    auth_service = get_auth_service()
    verification_service = get_verification_service()

    async with get_db_transaction_session() as session:
        matched = await verification_service.get_pending_verification_token(body.token, TokenKind.password_reset, session)

        if not matched:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset token")

        new_hashed = auth_service.hash_password(body.new_password)

        account = await auth_service.get_account_by_id(matched.account_id, session)

        if not account:
            raise RuntimeError("Did not find account that has verification code.")

        account.hashed_password = new_hashed
        session.add(account)

        matched.used_at = datetime.now(timezone.utc).replace(tzinfo=None)
        session.add(matched)

        await verification_service.emit_event(TokenKind.password_reset, {
            "account_id": matched.account_id,
            "status": "success",
            "message": "Password reset successfully"
        })

    return {"detail": "Password reset successfully"}


@router.get("/reset-password/check")
async def reset_password_stream(email: str = Query(...)):
    verification_service = get_verification_service()

    return EventSourceResponse(verification_service.verification_events(TokenKind.password_reset, email))


@page_router.get("/reset-password", response_class=HTMLResponse)
async def reset_password_page():
    template_path = Path(__file__).parent.parent / "templates" / "reset_password.html"
    return HTMLResponse(content=template_path.read_text())


def _apply_gmail_grant(
    oauth: OAuthAccount,
    *,
    email: str | None,
    refresh_token: str | None,
    scopes: list[str] | None,
) -> None:
    """Persist Gmail credentials on a Google OAuthAccount when granted during sign-in."""
    if email:
        oauth.google_email = email

    granted = list(scopes or [])
    if GMAIL_READONLY_SCOPE not in granted or not refresh_token:
        return

    try:
        oauth.refresh_token_enc = encrypt_token(refresh_token)
    except TokenCryptoError:
        logger.warning(
            "Google sign-in: token encryption unavailable; Gmail access not stored",
            exc_info=True,
        )
        return

    oauth.granted_scopes = " ".join(granted)
    oauth.gmail_status = "connected"
    oauth.gmail_connected_at = datetime.now(timezone.utc)


@router.get("/google/callback")
async def google_callback(request: Request, state: str = Query(...)):
    auth_service = get_auth_service()
    oauth_service = get_oauth_service()

    # The same redirect URI serves sign-in and the Gmail connect flow.
    state_payload = oauth_service.peek_state(state)
    if state_payload.get("purpose") == "gmail":
        return await _complete_gmail_connect(request, state, state_payload)

    ext_id, user_info = await oauth_service.get_userinfo(str(request.url), state)

    google_sub = user_info["id"]
    email = user_info.get("email", "")
    first_name = user_info.get("given_name", "")
    last_name = user_info.get("family_name", "")
    refresh_token = user_info.get("refresh_token")
    scopes = user_info.get("scopes")

    existing_link = await oauth_service.get_linked_account(google_sub)

    if existing_link:
        account = existing_link.account
        async with get_db_transaction_session() as session:
            oauth_row = (
                await session.execute(
                    select(OAuthAccount).where(OAuthAccount.id == existing_link.id)
                )
            ).scalar_one_or_none()
            if oauth_row is not None:
                _apply_gmail_grant(
                    oauth_row,
                    email=email or account.email,
                    refresh_token=refresh_token,
                    scopes=scopes,
                )
                session.add(oauth_row)
        tokens = await auth_service.generate_tokens(account)
        redirect_url = (
            f"https://{ext_id}.chromiumapp.org/oauth-complete"
            f"?access_token={tokens['access_token']}&refresh_token={tokens['refresh_token']}&is_new_user=false"
        )
        return RedirectResponse(url=redirect_url)

    if not email:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Could not extract email field for user")

    # Check if an account with this email already exists
    is_new_user = False
    account = await auth_service.get_user(email)

    if not account:
        account = await auth_service.create_user(RegisterRequest(
            email=email,
            firstName=first_name,
            lastName=last_name,
            password=secrets.token_urlsafe()
        ))

        if not account:
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Could not create user account")

        is_new_user = True

    async with get_db_transaction_session() as session:
        oauth_account = OAuthAccount(
            provider=OAuthProvider.google,
            provider_account_id=google_sub,
            account_id=account.id,
            google_email=email,
        )
        _apply_gmail_grant(
            oauth_account,
            email=email,
            refresh_token=refresh_token,
            scopes=scopes,
        )
        session.add(oauth_account)
        if not account.email_verified:
            account.email_verified = True
            session.add(account)

    tokens = await auth_service.generate_tokens(account)

    redirect_url = (
        f"https://{ext_id}.chromiumapp.org/oauth-complete"
        f"?access_token={tokens['access_token']}&refresh_token={tokens['refresh_token']}&is_new_user={str(is_new_user).lower()}"
    )

    return RedirectResponse(url=redirect_url)


@router.get("/google/{ext_id}")
async def google_login(ext_id: str):
    oauth_service = get_oauth_service()

    return RedirectResponse(url=oauth_service.authorization_url(ext_id))


# ── Gmail access (incremental consent) ────────────────────────────────────


class GmailStartRequest(BaseModel):
    ext_id: str


def _gmail_redirect(ext_id: str, result: str) -> RedirectResponse:
    return RedirectResponse(url=f"https://{ext_id}.chromiumapp.org/gmail-complete?status={result}")


async def _get_google_oauth_for_user(session, user_id: str) -> tuple[Account, OAuthAccount | None]:
    account = (await session.execute(select(Account).where(Account.user_id == user_id))).scalar_one_or_none()
    if not account:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    oauth = (
        await session.execute(
            select(OAuthAccount).where(
                OAuthAccount.account_id == account.id,
                OAuthAccount.provider == OAuthProvider.google,
            )
        )
    ).scalar_one_or_none()
    return account, oauth


@router.post("/google/gmail/start")
async def gmail_start(body: GmailStartRequest, current_user: dict = Depends(get_current_user)):
    """Return the Google consent URL that grants Lee read-only Gmail access.

    Only available to accounts already linked to Google (signed in with it).
    """
    if not is_crypto_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gmail connection is not configured on this server.",
        )

    async with get_db_read_session() as session:
        account, oauth = await _get_google_oauth_for_user(session, current_user["user_id"])

    if oauth is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Sign in with Google to connect Gmail.",
        )

    url = get_oauth_service().gmail_authorization_url(
        account_id=account.id,
        ext_id=body.ext_id,
        login_hint=oauth.google_email or account.email,
    )
    return {"url": url}


async def _complete_gmail_connect(request: Request, state: str, payload: dict) -> RedirectResponse:
    ext_id = payload["ext_id"]
    try:
        result = await get_oauth_service().complete_gmail(str(request.url), payload, state)
    except HTTPException:
        logger.warning("Gmail connect: code exchange failed", exc_info=True)
        return _gmail_redirect(ext_id, "error")

    user_info = result["user_info"]
    if GMAIL_READONLY_SCOPE not in result["scopes"]:
        return _gmail_redirect(ext_id, "denied")
    if not result["refresh_token"]:
        return _gmail_redirect(ext_id, "error")

    async with get_db_transaction_session() as session:
        oauth = (
            await session.execute(
                select(OAuthAccount).where(
                    OAuthAccount.account_id == payload["account_id"],
                    OAuthAccount.provider == OAuthProvider.google,
                )
            )
        ).scalar_one_or_none()
        if oauth is None:
            return _gmail_redirect(ext_id, "error")
        # The Google identity that granted access must be the one linked to this account.
        if oauth.provider_account_id != user_info.get("id"):
            return _gmail_redirect(ext_id, "mismatch")

        try:
            oauth.refresh_token_enc = encrypt_token(result["refresh_token"])
        except TokenCryptoError:
            logger.error("Gmail connect: token encryption unavailable", exc_info=True)
            return _gmail_redirect(ext_id, "error")
        oauth.granted_scopes = " ".join(result["scopes"])
        oauth.google_email = user_info.get("email")
        oauth.gmail_status = "connected"
        oauth.gmail_connected_at = datetime.now(timezone.utc)

    return _gmail_redirect(ext_id, "connected")


@router.delete("/google/gmail")
async def gmail_disconnect(current_user: dict = Depends(get_current_user)):
    """Revoke Lee's Gmail access and delete the stored token and cached emails."""
    user_id = current_user["user_id"]
    refresh_token: str | None = None

    async with get_db_transaction_session() as session:
        _, oauth = await _get_google_oauth_for_user(session, user_id)
        if oauth is None or not oauth.refresh_token_enc:
            return {"status": "ok"}

        try:
            refresh_token = decrypt_token(oauth.refresh_token_enc)
        except TokenCryptoError:
            refresh_token = None

        oauth.refresh_token_enc = None
        oauth.granted_scopes = None
        oauth.gmail_status = None
        oauth.gmail_connected_at = None
        await session.execute(delete(OpportunityEmailContext).where(OpportunityEmailContext.user_id == user_id))

    if refresh_token:
        await revoke_gmail_token(refresh_token)

    return {"status": "ok"}


@router.get("/salesforce")
async def redirect_to_salesforce(current_user: dict = Depends(get_current_user)):
    settings = get_settings()
    user_id = current_user["user_id"]
    payload = {"username": current_user["username"], "sub": user_id}
    state_token = jwt.encode(
        {**payload, "exp": __import__("time").time() + ACCESS_TOKEN_EXPIRE_SECONDS},
        settings.session.secret,
        algorithm="HS256",
    )
    code_verifier, code_challenge = generate_pkce_pair()
    store_code_verifier(user_id, code_verifier)
    auth_url = get_authorization_url(state_token, code_challenge)
    return RedirectResponse(url=auth_url)


@router.get("/salesforce/callback", response_class=HTMLResponse)
async def salesforce_callback(code: str = Query(...), state: str = Query(...)):
    settings = get_settings()

    # Validate session via state token (matches original validateSession logic)
    try:
        payload = jwt.decode(state, settings.session.secret, algorithms=["HS256"])
        username = payload.get("username")
        if not username:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid state token")
    except JWTError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired state token")

    # Look up account + user to confirm the account still exists
    async with get_db_read_session() as session:
        stmt = (
            select(Account)
            .options(selectinload(Account.user))
            .where(Account.username == username)
        )
        result = await session.execute(stmt)
        account = result.scalar_one_or_none()

    if not account:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Account does not exist")

    user_id = account.user.id

    # Retrieve the PKCE code verifier stored during /auth/salesforce
    code_verifier = pop_code_verifier(user_id)
    if not code_verifier:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing PKCE code verifier. Please restart the authorization flow.")

    # Exchange authorization code for tokens
    token_data = await exchange_code_for_tokens(code, code_verifier)

    access_token = token_data.get("access_token")
    refresh_token = token_data.get("refresh_token")
    instance_url = token_data.get("instance_url")

    if not access_token or not refresh_token:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Failed to obtain tokens from Salesforce")

    # Store the SF credentials on the user
    async with get_db_transaction_session() as session:
        stmt = select(User).where(User.id == user_id)
        result = await session.execute(stmt)
        user = result.scalar_one_or_none()
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
        user.sf_connection_token = access_token
        user.sf_connection_refresh = refresh_token
        user.sf_instance_url = instance_url
        session.add(user)

    # Notify SSE listeners
    sf_connection_events.emit_connected(user_id)

    template_path = Path(__file__).parent.parent / "templates" / "callback.html"
    return HTMLResponse(content=template_path.read_text())
