import logging
import time

from fastapi import Depends, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from sqlalchemy import select

from lee_shared.core.config import get_settings
from lee_shared.core.database import get_db_read_session
from lee_shared.models import Account, UserRole

logger = logging.getLogger(__name__)

ACCESS_TOKEN_EXPIRE_SECONDS = 86400  # 1 day
REFRESH_TOKEN_EXPIRE_SECONDS = 60 * 86400  # 60 days


def sign_tokens(username: str, user_id: str) -> tuple[str, str]:
    """Issue an (access, refresh) JWT pair with the standard expiries."""
    settings = get_settings()
    payload = {"username": username, "sub": user_id}
    now = time.time()
    access_token = jwt.encode(
        {**payload, "exp": now + ACCESS_TOKEN_EXPIRE_SECONDS},
        settings.session.secret,
        algorithm="HS256",
    )
    refresh_token = jwt.encode(
        {**payload, "exp": now + REFRESH_TOKEN_EXPIRE_SECONDS},
        settings.session.secret,
        algorithm="HS256",
    )
    return access_token, refresh_token


security = HTTPBearer(auto_error=False)


def _decode_token(token: str) -> dict:
    settings = get_settings()
    try:
        payload = jwt.decode(token, settings.session.secret, algorithms=["HS256"])
        username: str | None = payload.get("username")
        user_id: str | None = payload.get("sub")
        if username is None or user_id is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token",
            )
        return {"username": username, "user_id": user_id}
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    auth_token: str | None = Query(None),
) -> dict:
    token = None
    if credentials:
        token = credentials.credentials
    elif auth_token:
        token = auth_token

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing authentication token",
        )

    return _decode_token(token)


def require_role(*allowed_roles: UserRole):
    """Dependency factory that 403s unless the authenticated account has one of the given roles."""
    allowed = {r.value if isinstance(r, UserRole) else r for r in allowed_roles}

    async def _checker(current_user: dict = Depends(get_current_user)) -> dict:
        async with get_db_read_session() as session:
            stmt = select(Account.role).where(Account.username == current_user["username"])
            role = (await session.execute(stmt)).scalar_one_or_none()

        if role is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account not found")

        role_value = role.value if isinstance(role, UserRole) else role
        if role_value not in allowed:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")

        return {**current_user, "role": role_value}

    return _checker
