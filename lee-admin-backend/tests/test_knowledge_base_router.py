from datetime import datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from lee_admin_backend.routers import knowledge_base as kb_router


class _AsyncCtx:
    def __init__(self, value):
        self.value = value

    async def __aenter__(self):
        return self.value

    async def __aexit__(self, *args):
        return False


class _FakeResult:
    def __init__(self, value):
        self._value = value

    def scalars(self):
        return self

    def all(self):
        return self._value

    def scalar_one(self):
        return self._value

    def scalar_one_or_none(self):
        return self._value


class _FakeSession:
    def __init__(self, *results):
        self._results = list(results)
        self.added = []

    async def execute(self, *args, **kwargs):
        value = self._results.pop(0) if self._results else None
        return _FakeResult(value)

    def add(self, obj):
        self.added.append(obj)

    async def flush(self):
        return None

    async def refresh(self, obj):
        obj.id = "cfg-1"
        obj.created_at = datetime.now()
        obj.updated_at = datetime.now()

    async def delete(self, obj):
        return None


app = FastAPI()
app.include_router(kb_router.router)
client = TestClient(app)


def test_list_knowledge_bases():
    row = SimpleNamespace(
        id="cfg-1",
        org_id="org-1",
        name="Merlin",
        provider_type="mcp",
        enabled=True,
        config={"url": "https://mcp.example/mcp"},
        created_at=datetime.now(),
        updated_at=datetime.now(),
    )
    session = _FakeSession(1, [row])  # count, then rows

    with patch.object(kb_router, "get_db_read_session", return_value=_AsyncCtx(session)):
        response = client.get("/knowledge-base?org_id=org-1")

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 1
    assert body["data"][0]["name"] == "Merlin"


def test_get_knowledge_base_not_found():
    session = _FakeSession(None)
    with patch.object(kb_router, "get_db_read_session", return_value=_AsyncCtx(session)):
        response = client.get("/knowledge-base/cfg-missing")
    assert response.status_code == 404


def test_create_knowledge_base():
    session = _FakeSession()
    with patch.object(kb_router, "get_db_transaction_session", return_value=_AsyncCtx(session)):
        response = client.post(
            "/knowledge-base",
            json={
                "org_id": "org-1",
                "name": "Merlin",
                "provider_type": "mcp",
                "enabled": True,
                "config": {"url": "https://mcp.example/mcp"},
            },
        )

    assert response.status_code == 201
    assert len(session.added) == 1
    assert response.json()["name"] == "Merlin"


def test_create_rejects_invalid_provider_type():
    response = client.post(
        "/knowledge-base",
        json={
            "org_id": "org-1",
            "name": "Bad",
            "provider_type": "carrier_pigeon",
            "enabled": True,
            "config": {},
        },
    )

    assert response.status_code == 422


def test_update_rejects_invalid_provider_type():
    response = client.put("/knowledge-base/cfg-1", json={"provider_type": "bogus"})

    assert response.status_code == 422


def test_redact_config_hides_oauth_secrets():
    from lee_admin_backend.routers.knowledge_base import _redact_config

    redacted = _redact_config(
        {
            "url": "https://mcp.example/mcp",
            "auth": {
                "type": "oauth",
                "client_secret": "super-secret",
                "client": {"client_secret": "nested-secret"},
            },
        }
    )

    assert "client_secret" not in redacted["auth"]
    assert "client_secret" not in redacted["auth"]["client"]
    assert redacted["auth"]["type"] == "oauth"


def test_test_mcp_lists_tools():
    from lee_shared.schemas import KnowledgeBaseToolInfo

    config = SimpleNamespace(
        id="cfg-1",
        name="Merlin",
        provider_type="mcp",
        config={"url": "https://mcp.example/mcp"},
    )
    session = _FakeSession(config)
    tools = [KnowledgeBaseToolInfo(name="search", description="Search")]

    with patch.object(kb_router, "get_db_read_session", return_value=_AsyncCtx(session)):
        with patch.object(kb_router, "build_mcp_toolset", return_value=object()):
            with patch.object(kb_router, "discover_tools", new=AsyncMock(return_value=tools)):
                response = client.post("/knowledge-base/cfg-1/test")

    assert response.status_code == 200
    body = response.json()
    assert body["ok"] is True
    assert body["tools"][0]["name"] == "search"


def test_test_http_runs_sample_query():
    from lee_shared.schemas import KnowledgeBaseDocument

    config = SimpleNamespace(
        id="cfg-2",
        name="Wiki",
        provider_type="http_prompt",
        config={"url": "https://kb.example/q"},
    )
    session = _FakeSession(config)
    docs = [KnowledgeBaseDocument(title="A", content="B")]

    with patch.object(kb_router, "get_db_read_session", return_value=_AsyncCtx(session)):
        with patch.object(kb_router, "http_retrieve", new=AsyncMock(return_value=docs)):
            response = client.post("/knowledge-base/cfg-2/test")

    assert response.status_code == 200
    body = response.json()
    assert body["ok"] is True
    assert body["sample"][0]["content"] == "B"


def test_test_reports_failure():
    config = SimpleNamespace(
        id="cfg-3",
        name="Broken",
        provider_type="mcp",
        config={},
    )
    session = _FakeSession(config)

    with patch.object(kb_router, "get_db_read_session", return_value=_AsyncCtx(session)):
        with patch.object(kb_router, "build_mcp_toolset", side_effect=ValueError("no url")):
            response = client.post("/knowledge-base/cfg-3/test")

    assert response.status_code == 200
    body = response.json()
    assert body["ok"] is False
    assert "no url" in body["error"]


async def test_sync_org_feature_enables_when_config_present():
    from lee_shared.models import OrgFeatures

    org = SimpleNamespace(features=[])
    session = _FakeSession(org, 1)  # org row, then count of enabled configs

    await kb_router._sync_org_feature(session, "org-1")

    assert OrgFeatures.KnowledgeBase in org.features


async def test_sync_org_feature_removes_when_no_configs():
    from lee_shared.models import OrgFeatures

    org = SimpleNamespace(features=[OrgFeatures.KnowledgeBase, OrgFeatures.Modjo])
    session = _FakeSession(org, 0)

    await kb_router._sync_org_feature(session, "org-1")

    assert OrgFeatures.KnowledgeBase not in org.features
    assert OrgFeatures.Modjo in org.features
