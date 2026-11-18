import base64

import pytest

from lee_backend_v2.services.email_context.gmail import build_query, parse_message


def _b64(text: str) -> str:
    return base64.urlsafe_b64encode(text.encode()).decode().rstrip("=")


def _msg(sender: str, body_plain: str | None = None, body_html: str | None = None) -> dict:
    parts = []
    if body_plain is not None:
        parts.append({"mimeType": "text/plain", "body": {"data": _b64(body_plain)}})
    if body_html is not None:
        parts.append({"mimeType": "text/html", "body": {"data": _b64(body_html)}})
    return {
        "id": "m1",
        "snippet": "snippet text",
        "internalDate": "1793700000000",
        "payload": {
            "mimeType": "multipart/alternative",
            "headers": [
                {"name": "From", "value": sender},
                {"name": "To", "value": "Me <me@lee.com>, bob@acme.com"},
                {"name": "Cc", "value": "carol@acme.com"},
                {"name": "Subject", "value": " Pricing follow-up "},
            ],
            "parts": parts,
        },
    }


def test_build_query_covers_from_to_cc_and_window():
    q = build_query(["Jane@Acme.com", "bob@acme.com"], 90)
    for token in ("from:jane@acme.com", "to:jane@acme.com", "cc:jane@acme.com", "from:bob@acme.com"):
        assert token in q
    assert q.endswith("newer_than:90d")
    assert " OR " in q


def test_build_query_requires_a_contact():
    with pytest.raises(ValueError):
        build_query([], 90)


def test_parse_message_received_prefers_plain_text():
    item = parse_message(_msg("Jane <jane@acme.com>", "Hi there", "<p>HTML ignored</p>"), "me@lee.com", 1000)
    assert item.direction == "received"
    assert item.sender == "jane@acme.com"
    assert item.body == "Hi there"
    assert item.subject == "Pricing follow-up"
    assert item.recipients == ["me@lee.com", "bob@acme.com", "carol@acme.com"]
    assert item.date.startswith("2026-")
    assert item.external_id == "m1"


def test_parse_message_sent_direction_is_case_insensitive():
    item = parse_message(_msg("Me <ME@lee.com>", "Following up"), "me@lee.com", 1000)
    assert item.direction == "sent"


def test_parse_message_falls_back_to_html_then_snippet():
    html_only = parse_message(_msg("jane@acme.com", None, "<div>From <b>HTML</b></div>"), "me@lee.com", 1000)
    assert "From HTML" in html_only.body

    nothing = parse_message(_msg("jane@acme.com"), "me@lee.com", 1000)
    assert nothing.body == "snippet text"

