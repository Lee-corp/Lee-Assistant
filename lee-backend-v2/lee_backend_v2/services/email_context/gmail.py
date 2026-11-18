"""Gmail provider: fetch recent emails exchanged with a set of contact addresses."""

import asyncio
import base64
import json
import logging
from datetime import datetime, timezone
from email.utils import getaddresses, parseaddr
from typing import Any

from google.auth.exceptions import RefreshError
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

from lee_backend_v2.services.email_context.cleaning import clean_body, html_to_text
from lee_backend_v2.services.email_context.types import EmailItem
from lee_shared.core.config import get_settings

logger = logging.getLogger(__name__)

GMAIL_READONLY_SCOPE = "https://www.googleapis.com/auth/gmail.readonly"


class GmailAuthError(Exception):
    """The stored grant is no longer usable (revoked/expired/insufficient scope)."""


class GmailError(Exception):
    """Any other Gmail failure (network, quota, ...)."""


def load_google_client_config() -> dict[str, str]:
    """Read client_id / client_secret / token_uri from the OAuth credentials file."""
    path = get_settings().google_oauth.credentials_path
    with open(path, "r") as f:
        raw = json.load(f)
    cfg = raw.get("web") or raw.get("installed") or {}
    return {
        "client_id": cfg["client_id"],
        "client_secret": cfg["client_secret"],
        "token_uri": cfg.get("token_uri", "https://oauth2.googleapis.com/token"),
    }


def build_query(contact_emails: list[str], window_days: int) -> str:
    """Gmail search: any message sent to/from/cc one of the contacts, recent only."""
    clauses: list[str] = []
    for addr in contact_emails:
        safe = addr.strip().lower().replace('"', "")
        if not safe:
            continue
        clauses.extend([f"from:{safe}", f"to:{safe}", f"cc:{safe}"])
    if not clauses:
        raise ValueError("At least one contact email is required.")
    return f"({' OR '.join(clauses)}) newer_than:{window_days}d"


def _header(headers: list[dict[str, str]], name: str) -> str:
    for h in headers:
        if h.get("name", "").lower() == name.lower():
            return h.get("value", "")
    return ""


def _decode(data: str) -> str:
    padded = data + "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(padded.encode()).decode("utf-8", errors="replace")


def _collect_parts(payload: dict[str, Any], plain: list[str], html_parts: list[str]) -> None:
    mime = payload.get("mimeType", "")
    body = payload.get("body", {}) or {}
    data = body.get("data")
    if data and not payload.get("filename"):
        if mime == "text/plain":
            plain.append(_decode(data))
        elif mime == "text/html":
            html_parts.append(_decode(data))
    for part in payload.get("parts", []) or []:
        _collect_parts(part, plain, html_parts)


def parse_message(msg: dict[str, Any], user_email: str, max_chars: int) -> EmailItem:
    payload = msg.get("payload", {}) or {}
    headers = payload.get("headers", []) or []

    sender_raw = _header(headers, "From")
    sender_addr = parseaddr(sender_raw)[1].lower()
    recipients = [
        addr.lower()
        for _, addr in getaddresses([_header(headers, "To"), _header(headers, "Cc")])
        if addr
    ]

    plain: list[str] = []
    html_parts: list[str] = []
    _collect_parts(payload, plain, html_parts)
    if plain:
        raw_body = "\n".join(plain)
    elif html_parts:
        raw_body = html_to_text("\n".join(html_parts))
    else:
        raw_body = msg.get("snippet", "")

    internal_ms = int(msg.get("internalDate", "0") or 0)
    date = datetime.fromtimestamp(internal_ms / 1000, tz=timezone.utc).isoformat()

    direction = "sent" if sender_addr and sender_addr == user_email.lower() else "received"

    return EmailItem(
        direction=direction,
        sender=sender_addr or sender_raw,
        recipients=recipients,
        date=date,
        subject=_header(headers, "Subject").strip(),
        body=clean_body(raw_body, max_chars),
        external_id=msg.get("id"),
    )


def _fetch_sync(
    refresh_token: str,
    user_email: str,
    contact_emails: list[str],
    limit: int,
    window_days: int,
    max_chars: int,
) -> list[EmailItem]:
    client = load_google_client_config()
    creds = Credentials(
        token=None,
        refresh_token=refresh_token,
        client_id=client["client_id"],
        client_secret=client["client_secret"],
        token_uri=client["token_uri"],
        scopes=[GMAIL_READONLY_SCOPE],
    )
    try:
        creds.refresh(GoogleRequest())
    except RefreshError as exc:
        raise GmailAuthError(str(exc)) from exc

    try:
        service = build("gmail", "v1", credentials=creds, cache_discovery=False)
        listing = (
            service.users()
            .messages()
            .list(userId="me", q=build_query(contact_emails, window_days), maxResults=limit)
            .execute()
        )
        items: list[EmailItem] = []
        for ref in listing.get("messages", []) or []:
            msg = service.users().messages().get(userId="me", id=ref["id"], format="full").execute()
            items.append(parse_message(msg, user_email, max_chars))
    except HttpError as exc:
        status = getattr(exc.resp, "status", None)
        if status in (401, 403):
            raise GmailAuthError(f"Gmail rejected the request ({status}).") from exc
        raise GmailError(f"Gmail API error: {exc}") from exc

    items.sort(key=lambda i: i.date)  # chronological: oldest → newest
    return items


async def fetch_recent_emails(
    refresh_token: str,
    user_email: str,
    contact_emails: list[str],
    *,
    limit: int,
    window_days: int,
    max_chars: int,
) -> list[EmailItem]:
    return await asyncio.to_thread(
        _fetch_sync, refresh_token, user_email, contact_emails, limit, window_days, max_chars
    )


async def revoke_token(refresh_token: str) -> None:
    """Best-effort revoke at Google (used on disconnect)."""
    import httpx

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            await client.post(
                "https://oauth2.googleapis.com/revoke",
                data={"token": refresh_token},
                headers={"Content-Type": "application/x-www-form-urlencoded"},
            )
    except Exception:
        logger.warning("Could not revoke Google token (ignored).", exc_info=True)

