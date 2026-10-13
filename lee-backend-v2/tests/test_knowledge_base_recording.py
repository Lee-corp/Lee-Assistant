from types import SimpleNamespace
from unittest.mock import patch

from lee_backend_v2.services.knowledge_base import recording


class _FakeResult:
    def __init__(self, value):
        self._value = value

    def scalar_one_or_none(self):
        return self._value


class _FakeSession:
    def __init__(self, existing=None):
        self.added = []
        self.flushed = 0
        self._existing = existing

    async def execute(self, *args, **kwargs):
        return _FakeResult(self._existing)

    def add(self, obj):
        self.added.append(obj)

    async def flush(self):
        self.flushed += 1


class _Ctx:
    def __init__(self, session):
        self._session = session

    async def __aenter__(self):
        return self._session

    async def __aexit__(self, *args):
        return False


def _patch_session(session):
    return patch.object(
        recording, "get_db_transaction_session", return_value=_Ctx(session)
    )


async def test_record_retrieval_inserts_document_with_query_in_title():
    session = _FakeSession(existing=None)
    with _patch_session(session):
        await recording.record_retrieval(
            "opp-1", "Wiki", "search", {"query": "pricing"}, [{"content": "hi"}]
        )

    assert len(session.added) == 1
    doc = session.added[0]
    assert doc.document_type == "knowledge_base"
    assert doc.title.startswith("Wiki: search")
    assert "pricing" in doc.title
    assert "hi" in doc.content
    assert doc.opportunity_id == "opp-1"
    assert session.flushed == 1


async def test_record_retrieval_distinguishes_queries():
    first = _FakeSession()
    second = _FakeSession()
    with _patch_session(first):
        await recording.record_retrieval(
            "opp-1", "Wiki", "search", {"query": "pricing"}, "a"
        )
    with _patch_session(second):
        await recording.record_retrieval(
            "opp-1", "Wiki", "search", {"query": "roadmap"}, "b"
        )

    assert first.added[0].title != second.added[0].title


async def test_record_retrieval_distinguishes_long_queries_with_shared_prefix():
    prefix = "a" * 80
    first = _FakeSession()
    second = _FakeSession()
    with _patch_session(first):
        await recording.record_retrieval(
            "opp-1", "Wiki", "search", {"query": prefix + "-one"}, "a"
        )
    with _patch_session(second):
        await recording.record_retrieval(
            "opp-1", "Wiki", "search", {"query": prefix + "-two"}, "b"
        )

    assert first.added[0].title != second.added[0].title


async def test_record_retrieval_renders_knowledge_base_documents():
    from lee_shared.schemas import KnowledgeBaseDocument

    session = _FakeSession(existing=None)
    docs = [
        KnowledgeBaseDocument(title="Pricing", content="Enterprise tier costs X."),
        KnowledgeBaseDocument(title="Security", content="SOC2 certified."),
    ]
    with _patch_session(session):
        await recording.record_retrieval(
            "opp-1", "Wiki", "query_knowledge_base", {"query": "pricing"}, docs
        )

    content = session.added[0].content
    # Readable text, not a Python repr of the Pydantic models.
    assert "KnowledgeBaseDocument(" not in content
    assert "Enterprise tier costs X." in content
    assert "SOC2 certified." in content


async def test_record_retrieval_updates_existing_document():
    existing = SimpleNamespace(content="old")
    session = _FakeSession(existing=existing)
    with _patch_session(session):
        await recording.record_retrieval("opp-1", "Wiki", "search", {}, "new content")

    assert session.added == []
    assert existing.content == "new content"


async def test_record_retrieval_skips_without_opportunity():
    session = _FakeSession()
    with _patch_session(session):
        await recording.record_retrieval(None, "Wiki", "search", {}, "content")
    assert session.added == []
    assert session.flushed == 0


class _FakeWrapped:
    async def call_tool(self, name, tool_args, ctx, tool):
        return "TOOL RESULT"


async def test_recording_toolset_records_and_delegates():
    session = _FakeSession(existing=None)
    toolset = recording.RecordingToolset(
        wrapped=_FakeWrapped(),
        opportunity_id="opp-9",
        integration_name="Docs",
    )

    with _patch_session(session):
        result = await toolset.call_tool("kb_docs_search", {"query": "x"}, ctx=None, tool=None)

    assert result == "TOOL RESULT"
    assert len(session.added) == 1
    assert session.added[0].title.startswith("Docs: kb_docs_search")
