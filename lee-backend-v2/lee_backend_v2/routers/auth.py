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
from sqlalchemy import or_, select
from sqlalchemy.orm import selectinload
from sse_starlette.sse import EventSourceResponse

from lee_shared.core.config import get_settings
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
from lee_shared.models import Account, OAuthAccount, OAuthProvider, Organization, TokenKind, User, VerificationToken
from lee_shared.schemas.auth import (
    AuthTokensResponse,
    ForgotPasswordRequest,
    LoginRequest,
    RefreshTokenRequest,
    RefreshTokenResponse,
    RegisterRequest,
    ResetPasswordRequest,
    ValidateResponse,
    VerifyEmailRequest,
)
from lee_shared.services.email import get_email_service
from lee_backend_v2.services.oauth import get_oauth_service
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


@router.post("/refresh", response_model=RefreshTokenResponse)
async def refresh(body: RefreshTokenRequest):
    auth_service = get_auth_service()

    return await auth_service.refresh_token(body.refresh_token)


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
            "account_id": (account.email or account.username).strip().lower(),
            "status": "success",
            "message": "Password reset successfully"
        })

    return {"detail": "Password reset successfully"}


@router.get("/reset-password/stream")
async def reset_password_stream(email: str = Query(...)):
    verification_service = get_verification_service()
    stream_key = email.strip().lower()

    async def event_generator():
        async for event in verification_service.verification_events(
            TokenKind.password_reset, stream_key
        ):
            yield {
                "event": "password_reset",
                "data": event.model_dump_json(),
            }

    return EventSourceResponse(event_generator())


@page_router.get("/reset-password", response_class=HTMLResponse)
async def reset_password_page():
    template_path = Path(__file__).parent.parent / "templates" / "reset_password.html"
    return HTMLResponse(content=template_path.read_text())


@router.get("/google/callback")
async def google_callback(request: Request, state: str = Query(...)):
    auth_service = get_auth_service()
    oauth_service = get_oauth_service()

    ext_id, user_info = await oauth_service.get_userinfo(str(request.url), state)

    google_sub = user_info["id"]
    email = user_info.get("email", "")
    first_name = user_info.get("given_name", "")
    last_name = user_info.get("family_name", "")

    existing_link = await oauth_service.get_linked_account(google_sub)

    if existing_link:
        account = existing_link.account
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
