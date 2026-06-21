from typing import Optional

from fastapi import HTTPException, status
import bcrypt
from sqlalchemy import or_, select
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession
from jose import JWTError, jwt

from lee_shared.core.config import get_settings
from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.models import Account, OAuthAccount, OAuthProvider, Organization, TokenKind, User, VerificationToken
from lee_shared.dependencies import sign_tokens, decode_token
from lee_shared.schemas.auth import RegisterRequest

class AuthService:
    def __init__(self):
        pass

    async def get_account_by_id(self, account_id: str, session: Optional[AsyncSession] = None) -> Account | None:
        async with get_db_read_session() as sess:
            stmt = (
                select(Account)
                .options(selectinload(Account.user))
                .where(or_(Account.id == account_id))
            )
            if session is not None:
                result = await session.execute(stmt)
            else:
                result = await sess.execute(stmt)
            return result.scalar_one_or_none()

    async def get_user(self, username_or_email: str) -> Account | None:
        async with get_db_read_session() as session:
            stmt = (
                select(Account)
                .options(selectinload(Account.user))
                .where(or_(Account.username == username_or_email, Account.email == username_or_email))
            )
            result = await session.execute(stmt)
            return result.scalar_one_or_none()


    def hash_password(self, password: str) -> str:
        return bcrypt.hashpw(password.encode(), bcrypt.gensalt(rounds=10)).decode()


    async def match_password(self, account: Account, password: str) -> bool:
        return bcrypt.checkpw(password.encode(), account.hashed_password.encode())


    async def is_email_verified(self, account: Account) -> bool:
        if not account.email:
            return True

        return account.email_verified


    async def validate_token(self, token: str|None) -> Account:
        if not token:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Token is required")

        user_info = decode_token(token)

        account = await self.get_user(user_info['username'])

        if not account:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Account does not exist")

        return account


    async def generate_tokens(self, account: Account, session: Optional[AsyncSession] = None) -> dict:
        access_token, refresh_token = sign_tokens(account.username, account.user.id)

        async with get_db_transaction_session() as sess:
            if session is None:
                session = sess
            account.user.refresh_token = refresh_token
            session.add(account.user)

        return {"access_token": access_token, "refresh_token": refresh_token}


    async def refresh_token(self, refresh_token: str) -> str:
        if not refresh_token:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Refresh token is required")

        user_info = decode_token(refresh_token)

        account = await self.get_user(user_info['username'])

        if not account:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")

        if not account.user.refresh_token:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="No refresh token found. Please login again.")

        if account.user.refresh_token != refresh_token:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")

        access_token, _ = await self.generate_tokens(account)

        return access_token


    async def get_assigned_org(self, email: str) -> Organization|None:
        domain = email.split("@", 1)[-1]
        async with get_db_read_session() as session:
            stmt = select(Organization).where(
                or_(
                    Organization.email_suffixes.any(f"@{domain}"),
                    Organization.email_suffixes.any(domain),
                )
            )
            result = await session.execute(stmt)
            return result.scalar_one_or_none()

    async def create_user(self, data: RegisterRequest, session: Optional[AsyncSession] = None) -> Account | None:
        if await self.get_user(data.email) is not None:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already in use.")

        org = await self.get_assigned_org(data.email)
        org_id = None

        if org:
            org_id = org.id

        async with get_db_transaction_session() as sess:
            if session is None:
                session = sess
            user = User(
                first_name=data.first_name,
                last_name=data.last_name,
                organization_website=data.organization_website,
                org_id=org_id,
            )
            session.add(user)
            await session.flush()

            account = Account(
                username=data.email,
                email=data.email,
                email_verified=False,
                hashed_password=self.hash_password(data.password),
                user_id=user.id,
            )
            session.add(account)
            await session.flush()

            account.user = user

            return account


_auth_service: AuthService | None = None

def get_auth_service() -> AuthService:
    global _auth_service

    if _auth_service is None:
        _auth_service = AuthService()

    return _auth_service
