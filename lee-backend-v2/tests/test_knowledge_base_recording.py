from types import SimpleNamespace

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


async def test_record_retrieval_inserts_document():
    session = _FakeSession(existing=None)
    await recording.record_retrieval(
        session, "opp-1", "Wiki", "search", {"q": "x"}, [{"content": "hi"}]
    )

    assert len(session.added) == 1
    doc = session.added[0]
    assert doc.document_type == "knowledge_base"
    assert doc.title == "Wiki: search"
    assert "hi" in doc.content
    assert doc.opportunity_id == "opp-1"
    assert session.flushed == 1


async def test_record_retrieval_updates_existing_document():
    existing = SimpleNamespace(content="old")
    session = _FakeSession(existing=existing)
    await recording.record_retrieval(session, "opp-1", "Wiki", "search", {}, "new content")

    assert session.added == []
    assert existing.content == "new content"


async def test_record_retrieval_skips_without_opportunity():
    session = _FakeSession()
    await recording.record_retrieval(session, None, "Wiki", "search", {}, "content")
    assert session.added == []
    assert session.flushed == 0


class _FakeWrapped:
    async def call_tool(self, name, tool_args, ctx, tool):
        return "TOOL RESULT"


async def test_recording_toolset_records_and_delegates():
    session = _FakeSession(existing=None)
    toolset = recording.RecordingToolset(
        wrapped=_FakeWrapped(),
        session=session,
        opportunity_id="opp-9",
        integration_name="Docs",
    )

    result = await toolset.call_tool("kb_docs_search", {"q": "x"}, ctx=None, tool=None)

    assert result == "TOOL RESULT"
    assert len(session.added) == 1
    assert session.added[0].title == "Docs: kb_docs_search"
