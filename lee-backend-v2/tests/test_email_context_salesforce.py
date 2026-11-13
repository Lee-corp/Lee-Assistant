import httpx
import pytest
from unittest.mock import AsyncMock, patch

from lee_backend_v2.services.email_context.salesforce import (
    SalesforceAuthError,
    SalesforceEmailProvider,
)
from lee_backend_v2.services.email_context.types import ContactInfo

OPP = "006xx0000012345AAA"
CONTACT = "003xx0000098765AAA"


def _provider(handler, refresh_token="refresh", on_refreshed=None):
    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    return SalesforceEmailProvider(
        "https://acme.my.salesforce.com", "old-token", refresh_token, on_refreshed, client=client
    )


def _records(*rows):
    return httpx.Response(200, json={"records": list(rows)})


async def test_resolve_contact_prefers_opportunity_contact_id():
    def handler(request):
        assert "FROM Contact" in request.url.params["q"]
        return _records({"Id": CONTACT, "Email": "Jane@Acme.com"})

    info = await _provider(handler).resolve_contact(OPP, {"ContactId": CONTACT})
    assert info.emails == ["jane@acme.com"]
    assert info.contact_ids == [CONTACT]


async def test_resolve_contact_uses_primary_role_only():
    def handler(request):
        assert "FROM OpportunityContactRole" in request.url.params["q"]
        return _records(
            {"ContactId": "003xx0000000001AAA", "IsPrimary": True, "Contact": {"Email": "primary@acme.com"}},
            {"ContactId": "003xx0000000002AAA", "IsPrimary": False, "Contact": {"Email": "other@acme.com"}},
        )

    info = await _provider(handler).resolve_contact(OPP, {})
    assert info.emails == ["primary@acme.com"]


async def test_resolve_contact_falls_back_to_all_roles_when_no_primary():
    def handler(request):
        return _records(
            {"ContactId": "003xx0000000001AAA", "IsPrimary": False, "Contact": {"Email": "a@acme.com"}},
            {"ContactId": "003xx0000000002AAA", "IsPrimary": False, "Contact": {"Email": "b@acme.com"}},
            {"ContactId": "003xx0000000003AAA", "IsPrimary": False, "Contact": {"Email": None}},
        )

    info = await _provider(handler).resolve_contact(OPP, {})
    assert info.emails == ["a@acme.com", "b@acme.com"]


async def test_resolve_contact_none():
    info = await _provider(lambda r: _records()).resolve_contact(OPP, None)
    assert info.emails == []


async def test_resolve_contact_rejects_malformed_ids():
    with pytest.raises(ValueError):
        await _provider(lambda r: _records()).resolve_contact("x' OR Id != '", {})


async def test_fetch_emails_maps_direction_and_sorts_chronologically():
    def handler(request):
        assert "FROM EmailMessage" in request.url.params["q"]
        return _records(
            {
                "Id": "02sxx0000000002AAA", "Subject": "Re: Pricing", "FromAddress": "jane@acme.com",
                "ToAddress": "me@lee.com;bob@acme.com", "CcAddress": None,
                "MessageDate": "2026-11-05T10:00:00.000+0000", "Incoming": True,
                "TextBody": "Looks good\n\nOn Mon, Jane wrote:\n> old",
            },
            {
                "Id": "02sxx0000000001AAA", "Subject": "Pricing", "FromAddress": "me@lee.com",
                "ToAddress": "jane@acme.com", "CcAddress": "", "MessageDate": "2026-11-01T08:00:00.000+0000",
                "Incoming": False, "TextBody": "Here is our offer",
            },
        )

    items = await _provider(handler).fetch_emails(
        OPP, ContactInfo(["jane@acme.com"], [CONTACT]), limit=10, window_days=90, max_chars=1000
    )
    assert [i.direction for i in items] == ["sent", "received"]
    assert items[1].body == "Looks good"
    assert items[1].recipients == ["me@lee.com", "bob@acme.com"]


async def test_fetch_emails_returns_empty_when_object_unavailable():
    # Orgs without Enhanced Email answer 400 INVALID_TYPE; must not raise.
    def handler(request):
        return httpx.Response(400, json=[{"errorCode": "INVALID_TYPE"}])

    items = await _provider(handler).fetch_emails(
        OPP, ContactInfo(["jane@acme.com"], [CONTACT]), limit=10, window_days=90, max_chars=1000
    )
    assert items == []


async def test_fetch_emails_falls_back_to_task_emails():
    def handler(request):
        q = request.url.params["q"]
        if "FROM Task" in q:
            return _records({"Id": "00Txx0000000001AAA", "Subject": "Intro", "Description": "Hello Jane",
                             "CreatedDate": "2026-11-02T09:00:00.000+0000"})
        return _records()

    items = await _provider(handler).fetch_emails(
        OPP, ContactInfo(["jane@acme.com"], []), limit=10, window_days=90, max_chars=1000
    )
    assert len(items) == 1 and items[0].direction == "unknown" and items[0].body == "Hello Jane"


async def test_expired_token_is_refreshed_once_and_persisted():
    calls = {"n": 0}

    def handler(request):
        calls["n"] += 1
        if request.headers["Authorization"] == "Bearer old-token":
            return httpx.Response(401)
        assert request.headers["Authorization"] == "Bearer new-token"
        return _records({"Id": CONTACT, "Email": "jane@acme.com"})

    persisted = AsyncMock()
    with patch(
        "lee_backend_v2.services.email_context.salesforce.refresh_access_token",
        new=AsyncMock(return_value={"access_token": "new-token"}),
    ):
        info = await _provider(handler, on_refreshed=persisted).resolve_contact(OPP, {"ContactId": CONTACT})

    assert info.emails == ["jane@acme.com"]
    assert calls["n"] == 2
    persisted.assert_awaited_once_with("new-token")


async def test_refresh_failure_raises_auth_error():
    with patch(
        "lee_backend_v2.services.email_context.salesforce.refresh_access_token",
        new=AsyncMock(side_effect=httpx.HTTPError("boom")),
    ):
        with pytest.raises(SalesforceAuthError):
            await _provider(lambda r: httpx.Response(401)).resolve_contact(OPP, {"ContactId": CONTACT})

