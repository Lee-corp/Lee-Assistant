import asyncio
from googleapiclient.discovery import build
from fastapi import HTTPException, status
import secrets
import time

from google_auth_oauthlib.flow import Flow
from sqlalchemy import or_, select
from sqlalchemy.orm import selectinload
from jose import JWTError, jwt

from lee_shared.core.config import get_settings
from lee_shared.models import Account, OAuthAccount, OAuthProvider, Organization, TokenKind, User, VerificationToken
from lee_shared.core.database import get_db_read_session, get_db_transaction_session

class OAuthService:

    SCOPES = [
        "openid",
        "https://www.googleapis.com/auth/userinfo.profile",
        "https://www.googleapis.com/auth/userinfo.email",
        "https://www.googleapis.com/auth/gmail.readonly",
    ]


    def _get_auth_flow(self):
        settings = get_settings()
        redirect_uri = f"{settings.app_url}/auth/google/callback"
        print(f"Using redirect_uri={redirect_uri}")
        return Flow.from_client_secrets_file(
            settings.google_oauth.credentials_path,
            scopes=self.SCOPES,
            redirect_uri=redirect_uri
        )

    def authorization_url(self, ext_id: str, expiration: int = 300):
        settings = get_settings()
        flow = self._get_auth_flow()
        code_verifier = secrets.token_urlsafe(16)
        nonce = secrets.token_urlsafe(16)
        print("[*] Saving code verifier:", code_verifier)
        state_token = jwt.encode(
            {
                "nonce": nonce,
                "ext_id": ext_id,
                "exp": time.time() + expiration,
                "code_verifier": code_verifier,
            },
            settings.session.secret,
            algorithm="HS256",
        )
        flow.code_verifier = code_verifier
        authorization_url, _ = flow.authorization_url(
            prompt="consent select_account",
            access_type="offline",
            state=state_token,
        )

        return authorization_url

    def _get_userinfo_sync(self, url: str, state: str) -> tuple[str, dict]:
        import os

        settings = get_settings()
        # Google's granular consent lets users untick gmail.readonly; relax
        # scope enforcement so sign-in still succeeds and we can inspect the
        # actually granted scopes ourselves.
        os.environ.setdefault("OAUTHLIB_RELAX_TOKEN_SCOPE", "1")
        flow = self._get_auth_flow()
        try:
            payload = jwt.decode(state, settings.session.secret, algorithms=["HS256"])
            ext_id = payload["ext_id"]
            flow.code_verifier = payload["code_verifier"]
            print("[*] Reusing code verifier:", flow.code_verifier)
        except JWTError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, 
                detail="Invalid or expired state parameter"
            )

        try:
            flow.fetch_token(authorization_response=str(url), state=state)
            credentials = flow.credentials

            oauth2_service = build("oauth2", "v2", credentials=credentials)
            user_info = oauth2_service.userinfo().get().execute()
            user_info["refresh_token"] = credentials.refresh_token
            user_info["scopes"] = sorted(credentials.scopes or [])

            return ext_id, user_info
        except Exception as e:
            # Captures code exchange or userinfo fetch failures gracefully
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, 
                detail=f"Google authentication failed: {str(e)}"
            )

    async def get_userinfo(self, url: str, state: str) -> tuple[str, dict]:
        return await asyncio.to_thread(self._get_userinfo_sync, url, state)

    # ── Gmail (incremental consent / reconnect from Settings) ────────────

    GMAIL_SCOPES = list(SCOPES)

    def peek_state(self, state: str) -> dict:
        """Verify and decode a signed OAuth state without consuming it."""
        settings = get_settings()
        try:
            return jwt.decode(state, settings.session.secret, algorithms=["HS256"])
        except JWTError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid or expired state parameter",
            )

    def gmail_authorization_url(
        self, account_id: str, ext_id: str, login_hint: str | None, expiration: int = 600
    ) -> str:
        settings = get_settings()
        redirect_uri = f"{settings.app_url}/auth/google/callback"
        flow = Flow.from_client_secrets_file(
            settings.google_oauth.credentials_path,
            scopes=self.GMAIL_SCOPES,
            redirect_uri=redirect_uri,
        )
        code_verifier = secrets.token_urlsafe(48)
        state_token = jwt.encode(
            {
                "purpose": "gmail",
                "nonce": secrets.token_urlsafe(16),
                "account_id": account_id,
                "ext_id": ext_id,
                "exp": time.time() + expiration,
                "code_verifier": code_verifier,
            },
            settings.session.secret,
            algorithm="HS256",
        )
        flow.code_verifier = code_verifier
        kwargs = {"login_hint": login_hint} if login_hint else {}
        # prompt=consent guarantees Google returns a refresh token.
        authorization_url, _ = flow.authorization_url(
            prompt="consent",
            access_type="offline",
            state=state_token,
            **kwargs,
        )
        return authorization_url

    def _complete_gmail_sync(self, url: str, state_payload: dict, state: str) -> dict:
        import os

        settings = get_settings()
        # Google's granular consent lets users untick gmail.readonly; oauthlib
        # would raise on the narrower scope, so relax it and verify ourselves.
        os.environ.setdefault("OAUTHLIB_RELAX_TOKEN_SCOPE", "1")
        flow = Flow.from_client_secrets_file(
            settings.google_oauth.credentials_path,
            scopes=self.GMAIL_SCOPES,
            redirect_uri=f"{settings.app_url}/auth/google/callback",
        )
        flow.code_verifier = state_payload["code_verifier"]
        try:
            flow.fetch_token(authorization_response=str(url), state=state)
            credentials = flow.credentials
            user_info = build("oauth2", "v2", credentials=credentials).userinfo().get().execute()
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Google authentication failed: {str(e)}",
            )
        return {
            "user_info": user_info,
            "refresh_token": credentials.refresh_token,
            "scopes": sorted(credentials.scopes or []),
        }

    async def complete_gmail(self, url: str, state_payload: dict, state: str) -> dict:
        return await asyncio.to_thread(self._complete_gmail_sync, url, state_payload, state)

    async def get_linked_account(self, account_id: str) -> OAuthAccount | None:
        async with get_db_read_session() as session:
            # Check if this Google account is already linked
            stmt = (
                select(OAuthAccount)
                .options(selectinload(OAuthAccount.account).selectinload(Account.user))
                .where(
                    OAuthAccount.provider == OAuthProvider.google,
                    OAuthAccount.provider_account_id == account_id,
                )
            )
            result = await session.execute(stmt)
            return result.scalar_one_or_none()
        

_oauth_service: OAuthService | None = None

def get_oauth_service() -> OAuthService:
    global _oauth_service

    if _oauth_service is None:
        _oauth_service = OAuthService()

    return _oauth_service
