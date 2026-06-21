from sqlalchemy.ext.asyncio import AsyncSession
import asyncio
from typing import Callable, Dict, Tuple, AsyncIterator, Any, Optional
from dataclasses import dataclass
from datetime import datetime, timezone, timedelta
import bcrypt
import secrets

from sqlalchemy import or_, select
from sqlalchemy.orm import selectinload

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.models import TokenKind, VerificationToken, Account
from lee_backend_v2.core.pub_sub import PubSub, BaseEvent


@dataclass
class VerificationConfig:
    expire: timedelta
    generate: Callable[[], str]

@dataclass
class VerificationEvent(BaseEvent):
    account_id: str
    status: str = "success"
    message: str | None = None


class CodeVerificationService:

    def __init__(self):
        self._config: Dict[TokenKind, VerificationConfig] = {
            TokenKind.email_verification: VerificationConfig(
                expire=timedelta(minutes=15),
                generate=self._generate_otp,
            ),
            TokenKind.password_reset: VerificationConfig(
                expire=timedelta(hours=1),
                generate=self._generate_password_token,
            )
        }
        self._pubsub = PubSub(VerificationEvent)

    def _generate_otp(self) -> str:
        return f"{secrets.randbelow(1_000_000):06d}"

    def _generate_password_token(self) -> str:
        return secrets.token_urlsafe(32)

    def _hash_token(self, raw: str) -> str:
        return bcrypt.hashpw(raw.encode(), bcrypt.gensalt(rounds=10)).decode()


    def check_token(self, raw: str, hashed: str) -> bool:
        return bcrypt.checkpw(raw.encode(), hashed.encode())


    async def generate_token(self, account: Account, kind: TokenKind) -> Tuple[VerificationToken, str]:
        if kind not in self._config:
            raise RuntimeError(f"Unexpected token kind: {kind}")


        token = self._config[kind].generate()
        token_hash = self._hash_token(token)

        async with get_db_transaction_session() as session:
            stmt = (
                select(VerificationToken)
                .where(
                    VerificationToken.account_id == account.id,
                    VerificationToken.kind == kind,
                    VerificationToken.used_at.is_(None),
                )
            )
            result = await session.execute(stmt)
            for old in result.scalars().all():
                old.used_at = datetime.now(timezone.utc).replace(tzinfo=None)
                session.add(old)

            verification = VerificationToken(
                account_id=account.id,
                token_hash=token_hash,
                kind=kind,
                expires_at=datetime.now(timezone.utc).replace(tzinfo=None) + self._config[kind].expire,
            )
            session.add(verification)

            return verification, token


    async def get_pending_verification_account(self, account: Account, kind: TokenKind) -> VerificationToken | None:
        async with get_db_read_session() as session:
            stmt = (
                select(VerificationToken)
                .where(
                    VerificationToken.account_id == account.id,
                    VerificationToken.kind == kind,
                    VerificationToken.used_at.is_(None),
                    VerificationToken.expires_at > datetime.now(timezone.utc).replace(tzinfo=None),
                )
                .order_by(VerificationToken.created_at.desc())
                .limit(1)
            )
            result = await session.execute(stmt)
            token_record = result.scalar_one_or_none()

            return token_record

    async def get_pending_verification_token(self, token: str, kind: TokenKind, session: Optional[AsyncSession] = None) -> VerificationToken | None:
        async with get_db_transaction_session() as sess:
            stmt = (
                select(VerificationToken)
                .options(selectinload(VerificationToken.account))
                .where(
                    VerificationToken.kind == kind,
                    VerificationToken.used_at.is_(None),
                    VerificationToken.expires_at > datetime.now(timezone.utc).replace(tzinfo=None),
                )
            )
            if session is not None:
                result = await session.execute(stmt)
            else:
                result = await sess.execute(stmt)
            all_tokens = result.scalars().all()

        for vt in all_tokens:
            if self.check_token(token, vt.token_hash):
                return vt

        return None

    async def emit_event(self, kind: TokenKind, message: VerificationEvent | Dict[str, Any]):
        await self._pubsub.publish(kind, message)

    async def verification_events(self, kind: TokenKind, account_id: str) -> AsyncIterator[VerificationEvent]:
        async with self._pubsub.listen(kind) as queue:
            try:
                while True:
                    message: VerificationEvent = await queue.get()
                    queue.task_done()

                    if message.account_id == account_id:
                        yield message
            except asyncio.CancelledError:
                pass


_verification_service = None

def get_verification_service() -> CodeVerificationService:
    global _verification_service

    if _verification_service is None:
        _verification_service = CodeVerificationService()

    return _verification_service
