from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from lee_backend_v2.routers import knowledge_base as kb_router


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

    def scalar_one_or_none(self):
        return self._value


class _FakeSession:
    def __init__(self, value):
        self._value = value

    async def execute(self, *args, **kwargs):
        return _FakeResult(self._value)


app = FastAPI()
app.include_router(kb_router.router)
app.dependency_overrides[kb_router.get_current_user] = lambda: {"user_id": "user-1"}
client = TestClient(app)


def test_context_returns_documents():
    doc = SimpleNamespace(
        id=1, title="Wiki: search", content="answer", created_at=None, updated_at=None
    )
    session = _FakeSession([doc])

    with patch.object(kb_router, "_verify_ownership", new=AsyncMock()):
        with patch.object(kb_router, "get_db_read_session", return_value=_AsyncCtx(session)):
            response = client.get("/knowledge-base/context/opp-1")

    assert response.status_code == 200
    body = response.json()
    assert body[0]["title"] == "Wiki: search"
    assert body[0]["content"] == "answer"


def test_context_requires_ownership():
    async def _raise(session, opportunity_id, user_id):
        raise HTTPException(status_code=404, detail="not yours")

    with patch.object(kb_router, "_verify_ownership", new=_raise):
        with patch.object(kb_router, "get_db_read_session", return_value=_AsyncCtx(_FakeSession([]))):
            response = client.get("/knowledge-base/context/opp-1")

    assert response.status_code == 404


def test_integrations_returns_enabled_configs():
    session = _FakeSession("org-1")
    config = SimpleNamespace(id="cfg-1", name="Merlin", provider_type="mcp", enabled=True)

    with patch.object(kb_router, "_verify_ownership", new=AsyncMock()):
        with patch.object(kb_router, "get_db_read_session", return_value=_AsyncCtx(session)):
            with patch.object(kb_router, "get_knowledge_base_configs", new=AsyncMock(return_value=[config])):
                response = client.get("/knowledge-base/integrations/opp-1")

    assert response.status_code == 200
    assert response.json() == [
        {
            "id": "cfg-1",
            "name": "Merlin",
            "provider_type": "mcp",
            "enabled": True,
            "auth_type": "none",
            "connected": False,
            "needs_reconnect": False,
            "expires_at": None,
        }
    ]


def test_oauth_connect_returns_authorization_url():
    integration = SimpleNamespace(
        id="cfg-1",
        org_id="org-1",
        name="Ringover",
        provider_type="mcp",
        config={"url": "https://mcp.ringover.example/mcp", "auth": {"type": "oauth"}},
    )
    oauth_client = SimpleNamespace()

    with patch.object(kb_router, "_ensure_knowledge_base_enabled", new=AsyncMock()):
        with patch.object(
            kb_router,
            "_get_integration_for_user",
            new=AsyncMock(return_value=integration),
        ):
            with patch.object(
                kb_router, "ensure_client", new=AsyncMock(return_value=oauth_client)
            ):
                with patch.object(
                    kb_router,
                    "encode_state",
                    return_value="signed-state",
                ):
                    with patch.object(
                        kb_router,
                        "build_authorization_url",
                        return_value="https://auth.example/authorize?x=1",
                    ):
                        with patch.object(
                            kb_router,
                            "get_db_transaction_session",
                            return_value=_AsyncCtx(AsyncMock()),
                        ):
                            response = client.post(
                                "/knowledge-base/oauth/cfg-1/connect",
                                json={"ext_id": "ext-1"},
                            )

    assert response.status_code == 200
    assert response.json() == {
        "authorization_url": "https://auth.example/authorize?x=1"
    }


def test_retrieve_returns_documents():
    from lee_shared.schemas import KnowledgeBaseDocument

    session = _FakeSession("org-1")
    docs = [KnowledgeBaseDocument(title="A", content="B")]

    with patch.object(kb_router, "_ensure_knowledge_base_enabled", new=AsyncMock()):
        with patch.object(kb_router, "_verify_ownership", new=AsyncMock()):
            with patch.object(kb_router, "get_db_read_session", return_value=_AsyncCtx(_FakeSession([]))):
                with patch.object(kb_router, "get_db_transaction_session", return_value=_AsyncCtx(session)):
                    with patch.object(kb_router, "retrieve_context", new=AsyncMock(return_value=docs)):
                        response = client.post(
                            "/knowledge-base/retrieve/opp-1", json={"query": "pricing"}
                        )

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["documents"][0]["content"] == "B"
