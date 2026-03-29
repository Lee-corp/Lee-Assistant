import logging

import bcrypt as _bcrypt
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import HTMLResponse, RedirectResponse
from jose import JWTError, jwt
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.config import get_settings
from app.core.database import get_db_read_session, get_db_transaction_session
from app.core.salesforce import (
    exchange_code_for_tokens,
    generate_pkce_pair,
    get_authorization_url,
    pop_code_verifier,
    sf_connection_events,
    store_code_verifier,
)
from app.dependencies import get_current_user
from app.models import Account, User
from app.schemas.auth import (
    AccessTokenResponse,
    AuthTokensResponse,
    LoginRequest,
    RefreshTokenRequest,
    RegisterRequest,
    ValidateResponse,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])

ACCESS_TOKEN_EXPIRE = "1d"
REFRESH_TOKEN_EXPIRE = "60d"


def _parse_expire(expr: str) -> int:
    """Convert '1d' / '60d' style expiry to seconds."""
    num = int(expr[:-1])
    unit = expr[-1]
    if unit == "d":
        return num * 86400
    if unit == "h":
        return num * 3600
    return num


def _sign_tokens(username: str, user_id: str) -> tuple[str, str]:
    settings = get_settings()
    payload = {"username": username, "sub": user_id}
    access_token = jwt.encode(
        {**payload, "exp": __import__("time").time() + _parse_expire(ACCESS_TOKEN_EXPIRE)},
        settings.session.secret,
        algorithm="HS256",
    )
    refresh_token = jwt.encode(
        {**payload, "exp": __import__("time").time() + _parse_expire(REFRESH_TOKEN_EXPIRE)},
        settings.session.secret,
        algorithm="HS256",
    )
    return access_token, refresh_token


@router.post("/login", response_model=AuthTokensResponse)
async def login(body: LoginRequest):
    async with get_db_read_session() as session:
        stmt = (
            select(Account)
            .options(selectinload(Account.user))
            .where(Account.username == body.username)
        )
        result = await session.execute(stmt)
        account = result.scalar_one_or_none()

    if not account or not _bcrypt.checkpw(body.password.encode(), account.hashed_password.encode()):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid username or password")

    access_token, refresh_token = _sign_tokens(account.username, account.user.id)

    async with get_db_transaction_session() as session:
        account.user.refresh_token = refresh_token
        session.add(account.user)

    return {"access_token": access_token, "refresh_token": refresh_token}


@router.post("/register", response_model=AuthTokensResponse)
async def register(body: RegisterRequest):
    async with get_db_read_session() as session:
        stmt = select(Account).where(Account.username == body.username)
        result = await session.execute(stmt)
        existing = result.scalar_one_or_none()

    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already exists")

    hashed = _bcrypt.hashpw(body.password.encode(), _bcrypt.gensalt(rounds=10)).decode()

    async with get_db_transaction_session() as session:
        user = User(
            first_name=body.first_name,
            last_name=body.last_name,
            organization_website=body.organization_website,
        )
        session.add(user)
        await session.flush()

        account = Account(
            username=body.username,
            hashed_password=hashed,
            user_id=user.id,
        )
        session.add(account)
        await session.flush()

        access_token, refresh_token = _sign_tokens(account.username, user.id)
        user.refresh_token = refresh_token
        session.add(user)

    return {"access_token": access_token, "refresh_token": refresh_token}


@router.post("/validate", response_model=ValidateResponse)
async def validate(body: dict):
    token = body.get("token")
    if not token:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Token is required")

    settings = get_settings()
    try:
        payload = jwt.decode(token, settings.session.secret, algorithms=["HS256"])
        username = payload.get("username")
        if not username:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid token")
    except JWTError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired token")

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

    return {"username": account.username, "user_id": account.user.id}


@router.post("/refresh", response_model=AccessTokenResponse)
async def refresh(body: RefreshTokenRequest):
    settings = get_settings()
    try:
        payload = jwt.decode(body.refresh_token, settings.session.secret, algorithms=["HS256"])
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired refresh token")

    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")

    async with get_db_read_session() as session:
        stmt = (
            select(User)
            .options(selectinload(User.account))
            .where(User.id == user_id)
        )
        result = await session.execute(stmt)
        user = result.scalar_one_or_none()

    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")

    if not user.refresh_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="No refresh token found. Please login again.")

    if user.refresh_token != body.refresh_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")

    new_payload = {"username": user.account.username, "sub": user.id}
    access_token = jwt.encode(
        {**new_payload, "exp": __import__("time").time() + _parse_expire(ACCESS_TOKEN_EXPIRE)},
        settings.session.secret,
        algorithm="HS256",
    )

    return {"access_token": access_token}


@router.get("/salesforce")
async def redirect_to_salesforce(current_user: dict = Depends(get_current_user)):
    settings = get_settings()
    user_id = current_user["user_id"]
    payload = {"username": current_user["username"], "sub": user_id}
    state_token = jwt.encode(
        {**payload, "exp": __import__("time").time() + _parse_expire(ACCESS_TOKEN_EXPIRE)},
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

    from pathlib import Path

    template_path = Path(__file__).parent.parent / "templates" / "callback.html"
    return HTMLResponse(content=template_path.read_text())
