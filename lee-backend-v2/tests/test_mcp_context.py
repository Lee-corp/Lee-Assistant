from datetime import datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest

from lee_backend_v2.services.mcp import context


def _execute_result(*, scalar_one=None, scalars=None):
    result = MagicMock()
    result.scalar_one_or_none.return_value = scalar_one
    result.scalars.return_value.all.return_value = list(scalars or [])
    return result


def _session(*results):
    session = MagicMock()
    session.execute = AsyncMock(side_effect=list(results))
    session.add = MagicMock()
    session.flush = AsyncMock()
    return session


def _opportunity(**overrides):
    base = dict(
        id="opp-1",
        name="Acme renewal",
        description="Renew the enterprise plan",
        stage="Negotiation",
        client_name="Acme",
        amount=None,
        probability=60,
        close_date=None,
        link=None,
        type=None,
        lead_source=None,
        meddic_analysis=None,
        creation_date=None,
    )
    base.update(overrides)
    return SimpleNamespace(**base)


# ---------------------------------------------------------------------------
# Pure helpers
# ---------------------------------------------------------------------------

def test_sanitize_strips_confirmation_markers():
    assert context.sanitize_message_content(None) == ""
    assert context.sanitize_message_content("[confirmation_resolved]") == "(confirmation resolved)"
    assert (
        context.sanitize_message_content('[confirmation_requested:{"options": []}]')
        == "(confirmation requested)"
    )
    assert context.sanitize_message_content("Hello there") == "Hello there"


def test_truncate_caps_length():
    assert context.truncate("abc", 10) == "abc"
    assert context.truncate("abcdef", 4) == "abc…"


def test_escape_like_escapes_wildcards():
    assert context._escape_like("a%b_c\\d") == "a\\%b\\_c\\\\d"


# ---------------------------------------------------------------------------
# list_user_opportunities
# ---------------------------------------------------------------------------

async def test_list_user_opportunities_maps_fields():
    session = _session(_execute_result(scalars=[_opportunity()]))
    rows = await context.list_user_opportunities(session, "user-1")

    assert rows == [
        {
            "id": "opp-1",
            "name": "Acme renewal",
            "description": "Renew the enterprise plan",
            "stage": "Negotiation",
            "client_name": "Acme",
            "amount": None,
            "probability": 60,
            "close_date": None,
            "link": None,
            "type": None,
            "lead_source": None,
            "meddic_analysis": None,
            "creation_date": None,
        }
    ]


async def test_list_user_opportunities_caps_meddic_analysis():
    session = _session(
        _execute_result(scalars=[_opportunity(meddic_analysis="m" * 20_000)])
    )

    rows = await context.list_user_opportunities(session, "user-1")

    assert len(rows[0]["meddic_analysis"]) <= context.MAX_MEDDIC_ANALYSIS_CHARS


# ---------------------------------------------------------------------------
# Ownership scoping
# ---------------------------------------------------------------------------

async def test_get_opportunity_denies_unlinked_opportunity():
    session = _session(_execute_result(scalar_one=None))

    with pytest.raises(context.OpportunityAccessError):
        await context.get_opportunity(session, "user-1", "someone-elses-opp")


async def test_get_transcript_denies_unlinked_opportunity():
    session = _session(_execute_result(scalar_one=None))

    with pytest.raises(context.OpportunityAccessError):
        await context.get_transcript(session, "user-1", "someone-elses-opp")


# ---------------------------------------------------------------------------
# Transcript assembly
# ---------------------------------------------------------------------------

async def test_get_transcript_sanitizes_and_orders():
    now = datetime(2026, 1, 1, 12, 0, 0)
    # SQL returns newest-first; the code reverses to chronological order.
    messages = [
        SimpleNamespace(role="assistant", content="Looking good.", created_at=now),
        SimpleNamespace(role="assistant", content="[confirmation_resolved]", created_at=now),
        SimpleNamespace(role="user", content="How is the deal?", created_at=now),
    ]
    session = _session(
        _execute_result(scalar_one=SimpleNamespace(conversation_id="conv-1")),
        _execute_result(scalars=messages),
    )

    transcript = await context.get_transcript(session, "user-1", "opp-1", limit=10, max_chars=1000)

    assert [t["role"] for t in transcript] == ["user", "assistant", "assistant"]
    assert transcript[1]["content"] == "(confirmation resolved)"


async def test_get_transcript_returns_empty_without_conversation():
    session = _session(_execute_result(scalar_one=SimpleNamespace(conversation_id=None)))

    assert (await context.get_transcript(session, "user-1", "opp-1")) == []


async def test_get_transcript_trims_to_max_chars():
    now = datetime(2026, 1, 1, 12, 0, 0)
    messages = [
        SimpleNamespace(role="user", content="a" * 50, created_at=now),
        SimpleNamespace(role="assistant", content="b" * 50, created_at=now),
        SimpleNamespace(role="assistant", content="c" * 50, created_at=now),
    ]
    session = _session(
        _execute_result(scalar_one=SimpleNamespace(conversation_id="conv-1")),
        _execute_result(scalars=messages),
    )

    transcript = await context.get_transcript(session, "user-1", "opp-1", max_chars=100)

    # Oldest messages are dropped until it fits.
    assert len(transcript) == 2
    assert all(len(t["content"]) <= 100 for t in transcript)


# ---------------------------------------------------------------------------
# Documents
# ---------------------------------------------------------------------------

async def test_get_documents_caps_total_content():
    now = datetime(2026, 1, 1, 12, 0, 0)
    docs = [
        SimpleNamespace(
            id="doc-1",
            document_type="modjo_summary",
            title="Newest",
            content="a" * 80,
            created_at=now,
        ),
        SimpleNamespace(
            id="doc-2",
            document_type="modjo_summary",
            title="Older",
            content="b" * 80,
            created_at=now,
        ),
    ]
    session = _session(
        _execute_result(scalar_one=SimpleNamespace(conversation_id="conv-1")),
        _execute_result(scalars=docs),
    )

    documents = await context.get_documents(
        session, "user-1", "opp-1", max_chars=100
    )

    total = sum(len(d["content"]) for d in documents)
    assert total <= 100
    # The newest document fits the budget; the next is truncated.
    assert documents[0]["content_truncated"] is False
    assert documents[1]["content_truncated"] is True
    assert len(documents[1]["content"]) <= 20


# ---------------------------------------------------------------------------
# save_document
# ---------------------------------------------------------------------------

async def test_save_document_requires_link():
    session = _session(_execute_result(scalar_one=None))

    with pytest.raises(context.OpportunityAccessError):
        await context.save_document(session, "user-1", "opp-1", "Deck", "content")


async def test_save_document_persists_linked_opportunity():
    session = _session(
        _execute_result(scalar_one=SimpleNamespace(conversation_id="conv-1"))
    )

    saved = await context.save_document(session, "user-1", "opp-1", "Deck", "body")

    assert saved["title"] == "Deck"
    assert saved["document_type"] == "mcp_export"
    session.add.assert_called_once()


async def test_save_document_rejects_unknown_type():
    session = _session()

    with pytest.raises(ValueError):
        await context.save_document(
            session, "user-1", "opp-1", "Deck", "body", document_type="evil"
        )
    session.execute.assert_not_awaited()


async def test_save_document_caps_content():
    session = _session(
        _execute_result(scalar_one=SimpleNamespace(conversation_id="conv-1"))
    )

    saved = await context.save_document(
        session, "user-1", "opp-1", "Deck", "x" * 500, max_chars=100
    )

    assert saved["title"] == "Deck"
    stored = session.add.call_args.args[0]
    assert len(stored.content) <= 100
