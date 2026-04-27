import logging

import bcrypt
from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from lee_shared.core.database import get_db_read_session
from lee_shared.dependencies import sign_tokens
from lee_shared.models import Account, UserRole
from lee_shared.schemas.auth import AuthTokensResponse, LoginRequest

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=AuthTokensResponse)
async def login(body: LoginRequest) -> AuthTokensResponse:
    async with get_db_read_session() as session:
        stmt = (
            select(Account)
            .options(selectinload(Account.user))
            .where(Account.username == body.username)
        )
        account = (await session.execute(stmt)).scalar_one_or_none()

    if not account or not bcrypt.checkpw(
        body.password.encode(), account.hashed_password.encode()
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid username or password",
        )

    if account.role != UserRole.admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions",
        )

    access_token, refresh_token = sign_tokens(account.username, account.user.id)
    return AuthTokensResponse(access_token=access_token, refresh_token=refresh_token)
