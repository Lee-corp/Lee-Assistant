"""Salesforce provider: resolve an opportunity's contact and load its emails.

Uses the Salesforce REST query API directly (httpx) with the user's stored
access/refresh tokens. Every email query is best-effort: orgs without Enhanced
Email, or users without access to ``EmailMessage``, simply yield no emails so
the orchestrator can fall back to Gmail.
"""

import logging
import re
from datetime import datetime, timedelta, timezone
from typing import Awaitable, Callable

import httpx

from lee_backend_v2.services.email_context.cleaning import clean_body
from lee_backend_v2.services.email_context.types import ContactInfo, EmailItem
from lee_shared.core.salesforce import refresh_access_token

logger = logging.getLogger(__name__)

API_VERSION = "v62.0"
_SF_ID = re.compile(r"^[a-zA-Z0-9]{15,18}$")


class SalesforceAuthError(Exception):
    """Tokens are invalid and could not be refreshed."""


def _soql_str(value: str) -> str:
    return value.replace("\\", "\\\\").replace("'", "\\'")


def _id(value: str) -> str:
    if not _SF_ID.match(value or ""):
        raise ValueError(f"Invalid Salesforce id: {value!r}")
    return value


def _split_addresses(value: str | None) -> list[str]:
    if not value:
        return []
    return [a.strip().lower() for a in re.split(r"[;,]", value) if a.strip()]


class SalesforceEmailProvider:
    def __init__(
        self,
        instance_url: str,
        access_token: str,
        refresh_token: str | None,
        on_token_refreshed: Callable[[str], Awaitable[None]] | None = None,
        client: httpx.AsyncClient | None = None,
    ) -> None:
        self._instance_url = instance_url.rstrip("/")
        self._access_token = access_token
        self._refresh_token = refresh_token
        self._on_token_refreshed = on_token_refreshed
        self._client = client or httpx.AsyncClient(timeout=15)
        self._owns_client = client is None

    async def aclose(self) -> None:
        if self._owns_client:
            await self._client.aclose()

    async def _query(self, soql: str) -> list[dict]:
        url = f"{self._instance_url}/services/data/{API_VERSION}/query"
        for attempt in (1, 2):
            response = await self._client.get(
                url,
                params={"q": soql},
                headers={"Authorization": f"Bearer {self._access_token}"},
            )
            if response.status_code == 401 and attempt == 1:
                await self._refresh()
                continue
            response.raise_for_status()
            return response.json().get("records", [])
        return []

    async def _refresh(self) -> None:
        if not self._refresh_token:
            raise SalesforceAuthError("No Salesforce refresh token available.")
        try:
            data = await refresh_access_token(self._refresh_token)
        except httpx.HTTPError as exc:
            raise SalesforceAuthError("Could not refresh the Salesforce token.") from exc
        self._access_token = data["access_token"]
        if self._on_token_refreshed:
            await self._on_token_refreshed(self._access_token)

    # ── Contact resolution ───────────────────────────────────────────────

    async def resolve_contact(self, opportunity_sf_id: str, raw_data: dict | None) -> ContactInfo:
        """Primary contact first; fall back to every contact role if none is primary."""
        opp_id = _id(opportunity_sf_id)
        raw_data = raw_data or {}

        contact_id = raw_data.get("ContactId")
        if contact_id and _SF_ID.match(str(contact_id)):
            rows = await self._query(f"SELECT Id, Email FROM Contact WHERE Id = '{_id(contact_id)}'")
            email = (rows[0].get("Email") if rows else None) or ""
            if email:
                return ContactInfo(emails=[email.lower()], contact_ids=[contact_id])

        rows = await self._query(
            "SELECT ContactId, IsPrimary, Contact.Email FROM OpportunityContactRole "
            f"WHERE OpportunityId = '{opp_id}' ORDER BY IsPrimary DESC, CreatedDate ASC"
        )
        with_email = [r for r in rows if (r.get("Contact") or {}).get("Email")]
        primary = [r for r in with_email if r.get("IsPrimary")]
        chosen = primary or with_email

        emails: list[str] = []
        ids: list[str] = []
        for row in chosen:
            email = row["Contact"]["Email"].lower()
            if email not in emails:
                emails.append(email)
                ids.append(row["ContactId"])
        return ContactInfo(emails=emails, contact_ids=ids)

    # ── Email loading ────────────────────────────────────────────────────

    async def fetch_emails(
        self,
        opportunity_sf_id: str,
        contact: ContactInfo,
        *,
        limit: int,
        window_days: int,
        max_chars: int,
    ) -> list[EmailItem]:
        """Return the latest emails (chronological) or ``[]`` if SF can't provide any."""
        opp_id = _id(opportunity_sf_id)
        since = (datetime.now(timezone.utc) - timedelta(days=window_days)).strftime("%Y-%m-%dT%H:%M:%SZ")
        cols = "Id, Subject, FromAddress, ToAddress, CcAddress, MessageDate, Incoming, TextBody"

        queries: list[tuple[str, str]] = [
            (
                "email_message_opp",
                f"SELECT {cols} FROM EmailMessage WHERE RelatedToId = '{opp_id}' "
                f"AND MessageDate >= {since} ORDER BY MessageDate DESC LIMIT {limit}",
            )
        ]
        if contact.contact_ids:
            ids = ", ".join(f"'{_id(c)}'" for c in contact.contact_ids)
            queries.append(
                (
                    "email_message_contact",
                    f"SELECT {cols} FROM EmailMessage WHERE Id IN "
                    f"(SELECT EmailMessageId FROM EmailMessageRelation WHERE RelationId IN ({ids})) "
                    f"AND MessageDate >= {since} ORDER BY MessageDate DESC LIMIT {limit}",
                )
            )

        for label, soql in queries:
            rows = await self._safe_query(label, soql)
            if rows:
                items = [self._from_email_message(r, max_chars) for r in rows]
                return sorted(items, key=lambda i: i.date)

        # Activity timeline fallback (logged emails stored as Tasks).
        rows = await self._safe_query(
            "task_email",
            "SELECT Id, Subject, Description, CreatedDate FROM Task "
            f"WHERE WhatId = '{opp_id}' AND TaskSubtype = 'Email' "
            f"AND CreatedDate >= {since} ORDER BY CreatedDate DESC LIMIT {limit}",
        )
        items = [self._from_task(r, max_chars) for r in rows]
        return sorted(items, key=lambda i: i.date)

    async def _safe_query(self, label: str, soql: str) -> list[dict]:
        try:
            return await self._query(soql)
        except SalesforceAuthError:
            raise
        except httpx.HTTPStatusError as exc:
            # 400 INVALID_TYPE / 403 insufficient access: Salesforce can't give
            # us this data, which is a normal outcome — fall through.
            logger.info("Salesforce %s query unavailable (%s).", label, exc.response.status_code)
            return []
        except httpx.HTTPError:
            logger.warning("Salesforce %s query failed.", label, exc_info=True)
            return []

    @staticmethod
    def _from_email_message(row: dict, max_chars: int) -> EmailItem:
        return EmailItem(
            direction="received" if row.get("Incoming") else "sent",
            sender=(row.get("FromAddress") or "").lower(),
            recipients=_split_addresses(row.get("ToAddress")) + _split_addresses(row.get("CcAddress")),
            date=_iso(row.get("MessageDate")),
            subject=(row.get("Subject") or "").strip(),
            body=clean_body(row.get("TextBody") or "", max_chars),
            external_id=row.get("Id"),
        )

    @staticmethod
    def _from_task(row: dict, max_chars: int) -> EmailItem:
        return EmailItem(
            direction="unknown",
            sender="",
            recipients=[],
            date=_iso(row.get("CreatedDate")),
            subject=(row.get("Subject") or "").strip(),
            body=clean_body(row.get("Description") or "", max_chars),
            external_id=row.get("Id"),
        )


def _iso(value: str | None) -> str:
    """Normalise Salesforce timestamps (``2026-11-03T10:00:00.000+0000``) to ISO UTC."""
    if not value:
        return datetime.now(timezone.utc).isoformat()
    try:
        return datetime.strptime(value, "%Y-%m-%dT%H:%M:%S.%f%z").astimezone(timezone.utc).isoformat()
    except ValueError:
        try:
            return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc).isoformat()
        except ValueError:
            return value

