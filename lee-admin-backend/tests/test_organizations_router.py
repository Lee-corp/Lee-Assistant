from types import SimpleNamespace
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from lee_admin_backend.routers import organizations as org_router
from lee_shared.models import UserRole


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


class _FakeSession:
    def __init__(self, *results):
        self._results = list(results)

    async def execute(self, *args, **kwargs):
        return _FakeResult(self._results.pop(0) if self._results else None)


app = FastAPI()
app.include_router(org_router.router)
client = TestClient(app)


def _user(org_id, first_name, account=None):
    return SimpleNamespace(
        id=f"user-{first_name}",
        org_id=org_id,
        first_name=first_name,
        last_name="Smith",
        account=account,
    )


def test_list_organizations_groups_users_by_org():
    orgs = [
        SimpleNamespace(id="org-1", name="Acme"),
        SimpleNamespace(id="org-2", name="Globex"),
    ]
    users = [
        _user("org-1", "Ada", SimpleNamespace(username="ada@acme.com", email="ada@acme.com", role=UserRole.user)),
        _user("org-1", "Bob", None),  # no account row
        _user("org-3", "Zed", None),  # belongs to an org not on this page
    ]
    # endpoint executes: count, org rows, user rows
    session = _FakeSession(len(orgs), orgs, users)

    with patch.object(org_router, "get_db_read_session", return_value=_AsyncCtx(session)):
        response = client.get("/organizations")

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 2

    by_name = {org["name"]: org for org in body["data"]}
    acme_users = by_name["Acme"]["users"]
    assert [u["first_name"] for u in acme_users] == ["Ada", "Bob"]
    assert acme_users[0]["username"] == "ada@acme.com"
    assert acme_users[0]["role"] == "user"
    assert acme_users[1]["username"] is None  # account-less user still listed
    assert by_name["Globex"]["users"] == []
