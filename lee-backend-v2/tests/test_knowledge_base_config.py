from types import SimpleNamespace

from lee_shared.models import KnowledgeBaseProviderType
from lee_shared.services.knowledge_base.config import (
    get_knowledge_base_configs,
    provider_type_value,
    validate_http_url,
)


class _FakeResult:
    def __init__(self, rows):
        self._rows = rows

    def scalars(self):
        return self

    def all(self):
        return self._rows


class _FakeSession:
    def __init__(self, rows):
        self._rows = rows
        self.executed = 0

    async def execute(self, *args, **kwargs):
        self.executed += 1
        return _FakeResult(self._rows)


async def test_get_configs_returns_empty_without_org():
    session = _FakeSession([SimpleNamespace(name="x")])
    assert await get_knowledge_base_configs(session, None) == []
    assert session.executed == 0


async def test_get_configs_returns_enabled_rows():
    rows = [SimpleNamespace(name="wiki"), SimpleNamespace(name="docs")]
    session = _FakeSession(rows)
    result = await get_knowledge_base_configs(session, "org-1")
    assert result == rows
    assert session.executed == 1


def test_provider_type_value_handles_enum_and_string():
    assert provider_type_value(SimpleNamespace(provider_type=KnowledgeBaseProviderType.mcp)) == "mcp"
    assert (
        provider_type_value(SimpleNamespace(provider_type="http_prompt"))
        == "http_prompt"
    )


def test_validate_http_url_accepts_absolute_http():
    assert validate_http_url("https://kb.example.com/query") == "https://kb.example.com/query"
    assert validate_http_url("http://localhost:8080/mcp") == "http://localhost:8080/mcp"


def test_validate_http_url_rejects_other_schemes():
    for bad in ("file:///etc/passwd", "ftp://host/x", "/relative/path", "//host/x", ""):
        try:
            validate_http_url(bad)
        except ValueError:
            continue
        raise AssertionError(f"expected ValueError for {bad!r}")
