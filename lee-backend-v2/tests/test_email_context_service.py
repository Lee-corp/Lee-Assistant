"""Source-selection matrix for sync_email_context (Salesforce → Gmail → nothing)."""

from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from lee_backend_v2.services.email_context import service as svc
from lee_backend_v2.services.email_context.gmail import GMAIL_READONLY_SCOPE, GmailAuthError
from lee_backend_v2.services.email_context.types import ContactInfo, EmailItem

MOD = "lee_backend_v2.services.email_context.service"


def _item(n: int = 1, body: str = "hello") -> EmailItem:
    return EmailItem("received", "jane@acme.com", ["me@lee.com"], f"2026-11-0{n}T10:00:00+00:00", f"s{n}", body)


def _result(value):
    r = MagicMock()
    r.scalar_one_or_none.return_value = value
    return r


class Harness:
    def __init__(self, *, sf=True, gmail=True, existing=None, opp_has_source=True):
        self.user = SimpleNamespace(
            id="u1",
            sf_connection_token="tok" if sf else None,
            sf_instance_url="https://x.my.salesforce.com" if sf else None,
            sf_connection_refresh="ref",
            account=SimpleNamespace(id="acc1"),
        )
        self.opp = SimpleNamespace(
            id="o1",
            source_id="006xx0000012345AAA" if opp_has_source else None,
            raw_data=SimpleNamespace(raw_data={}),
        )
        self.oauth = (
            SimpleNamespace(
                id="oa1", gmail_status="connected", refresh_token_enc="enc",
                granted_scopes=GMAIL_READONLY_SCOPE, google_email="me@lee.com",
            )
            if gmail
            else None
        )
        self.existing = existing
        self.saved: dict | None = None
        self.sf = AsyncMock()
        self.sf.resolve_contact.return_value = ContactInfo(["jane@acme.com"], ["003xx0000098765AAA"])
        self.sf.fetch_emails.return_value = [_item(1)]
        self.gmail_fetch = AsyncMock(return_value=[_item(2)])
        self.mark_reauth = AsyncMock()

    async def run(self, **kwargs):
        session = AsyncMock()
        session.execute.side_effect = [_result(self.user), _result(self.opp), _result(self.existing)]

        @asynccontextmanager
        async def read_session():
            yield session

        async def fake_save(user_id, opp_id, *, source, status, contacts, items):
            self.saved = {"source": source, "status": status, "contacts": contacts, "items": items}

        with (
            patch(f"{MOD}.get_db_read_session", read_session),
            patch(f"{MOD}._load_google_account", AsyncMock(return_value=self.oauth)),
            patch(f"{MOD}.SalesforceEmailProvider", return_value=self.sf),
            patch(f"{MOD}.gmail_provider.fetch_recent_emails", self.gmail_fetch),
            patch(f"{MOD}.decrypt_token", return_value="refresh-token"),
            patch(f"{MOD}._save", fake_save),
            patch(f"{MOD}._mark_reauth", self.mark_reauth),
            patch(f"{MOD}.get_state", AsyncMock(return_value="STATE")),
        ):
            return await svc.sync_email_context("u1", "o1", **kwargs)


async def test_salesforce_emails_win_and_gmail_is_not_called():
    h = Harness()
    assert await h.run() == "STATE"
    assert h.saved["source"] == "salesforce" and h.saved["status"] == "ok"
    h.gmail_fetch.assert_not_awaited()


async def test_empty_salesforce_falls_back_to_gmail():
    h = Harness()
    h.sf.fetch_emails.return_value = []
    await h.run()
    assert h.saved["source"] == "gmail" and h.saved["contacts"] == ["jane@acme.com"]
    h.gmail_fetch.assert_awaited_once()


async def test_salesforce_error_falls_back_to_gmail():
    h = Harness()
    h.sf.fetch_emails.side_effect = RuntimeError("sf down")
    await h.run()
    assert h.saved["source"] == "gmail"


async def test_salesforce_only_with_no_emails_reports_no_emails():
    h = Harness(gmail=False)
    h.sf.fetch_emails.return_value = []
    await h.run()
    assert h.saved["source"] is None and h.saved["status"] == "no_emails"


async def test_neither_source_connected_is_unavailable():
    h = Harness(sf=False, gmail=False)
    await h.run()
    assert h.saved["status"] == "unavailable"
    h.sf.resolve_contact.assert_not_awaited()
    h.gmail_fetch.assert_not_awaited()


async def test_no_contact_on_opportunity():
    h = Harness()
    h.sf.resolve_contact.return_value = ContactInfo()
    await h.run()
    assert h.saved["status"] == "no_contact"
    h.sf.fetch_emails.assert_not_awaited()
    h.gmail_fetch.assert_not_awaited()


async def test_gmail_only_without_salesforce_cannot_resolve_contact():
    # The contact comes from Salesforce; without it there is nobody to search for.
    h = Harness(sf=False)
    await h.run()
    assert h.saved["status"] == "no_contact"


async def test_revoked_gmail_grant_marks_reauth_required():
    h = Harness()
    h.sf.fetch_emails.return_value = []
    h.gmail_fetch.side_effect = GmailAuthError("invalid_grant")
    await h.run()
    assert h.saved["status"] == "reauth_required"
    h.mark_reauth.assert_awaited_once_with("oa1")


async def test_gmail_generic_failure_is_recorded_not_raised():
    h = Harness()
    h.sf.fetch_emails.return_value = []
    h.gmail_fetch.side_effect = RuntimeError("quota")
    await h.run()
    assert h.saved["status"] == "error"
    h.mark_reauth.assert_not_awaited()


async def test_manual_sync_respects_cooldown():
    recent = SimpleNamespace(synced_at=datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(seconds=5))
    h = Harness(existing=recent)
    with pytest.raises(svc.EmailSyncCooldown) as exc:
        await h.run(manual=True)
    assert exc.value.retry_after > 0
    assert h.saved is None


async def test_conversation_start_ignores_cooldown():
    recent = SimpleNamespace(synced_at=datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(seconds=5))
    h = Harness(existing=recent)
    await h.run(manual=False)
    assert h.saved["source"] == "salesforce"


def test_cap_total_keeps_newest_within_budget():
    big = "x" * (svc.MAX_TOTAL_CHARS // 3 + 100)
    items = [_item(1, big), _item(2, big), _item(3, big)]
    kept = svc._cap_total(items)
    assert [i.subject for i in kept] == ["s2", "s3"]  # oldest dropped, order preserved


def test_format_for_agent_marks_emails_untrusted_and_skips_empty():
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    row = SimpleNamespace(
        status="ok", source="gmail", contact_emails=["jane@acme.com"],
        synced_at=now,
        messages=[_item(1, "Pricing is 10k").to_dict()],
    )
    text = svc.format_for_agent(row)
    assert "UNTRUSTED" in text and "Pricing is 10k" in text and "RECEIVED" in text

    row.synced_at = now - timedelta(days=svc.WINDOW_DAYS + 1)
    assert svc.format_for_agent(row) == ""

    row.synced_at = now
    row.status = "no_emails"
    assert svc.format_for_agent(row) == ""
    row.status, row.messages = "ok", []
    assert svc.format_for_agent(row) == ""


async def test_agent_only_reads_the_current_users_email_context():
    from lee_backend_v2.services.agent.capabilities.single_opp import SingleOppCapability
    from lee_backend_v2.services.agent.dependencies import AgentDeps

    statements = []

    async def execute(stmt):
        statements.append(stmt)
        r = MagicMock()
        r.scalars.return_value.all.return_value = []
        r.scalar_one_or_none.return_value = None
        return r

    session = MagicMock()
    session.execute = execute
    deps = AgentDeps(session=session, settings=None, user_id="user-A", opportunity_id="opp-1")
    ctx = SimpleNamespace(deps=deps)

    opp = {k: None for k in ("name", "description", "stage", "type", "client_name", "amount",
                             "probability", "lead_source", "creation_date", "close_date")}
    opp["raw_data"] = {}
    with patch(
        "lee_backend_v2.services.agent.capabilities.single_opp.get_opportunity",
        AsyncMock(return_value=opp),
    ):
        await SingleOppCapability().get_opportunity_details(ctx)

    email_stmts = [s for s in statements if "opportunity_email_context" in str(s)]
    assert len(email_stmts) == 1
    assert "user-A" in email_stmts[0].compile().params.values()


async def test_email_context_is_skipped_when_integration_disabled():
    from lee_backend_v2.services.agent.capabilities.single_opp import SingleOppCapability
    from lee_backend_v2.services.agent.dependencies import AgentDeps

    statements = []

    async def execute(stmt):
        statements.append(str(stmt))
        r = MagicMock()
        r.scalars.return_value.all.return_value = []
        return r

    session = MagicMock()
    session.execute = execute
    deps = AgentDeps(
        session=session, settings=None, user_id="user-A", opportunity_id="opp-1",
        enabled_integrations=frozenset({"modjo"}),
    )
    opp = {k: None for k in ("name", "description", "stage", "type", "client_name", "amount",
                             "probability", "lead_source", "creation_date", "close_date")}
    opp["raw_data"] = {}
    with patch(
        "lee_backend_v2.services.agent.capabilities.single_opp.get_opportunity",
        AsyncMock(return_value=opp),
    ):
        await SingleOppCapability().get_opportunity_details(SimpleNamespace(deps=deps))

    assert not any("opportunity_email_context" in s for s in statements)

