from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

from lee_backend_v2.services.mcp.identity import resolve_lee_user_id


def _session(*results):
    session = MagicMock()
    session.execute = AsyncMock(side_effect=list(results))
    return session


def _result(scalar_one=None):
    result = MagicMock()
    result.scalar_one_or_none.return_value = scalar_one
    return result


async def test_resolves_by_linked_oauth_subject():
    session = _session(_result(scalar_one=SimpleNamespace(user_id="user-1")))

    user_id = await resolve_lee_user_id(session, subject="google-sub")

    assert user_id == "user-1"


async def test_falls_back_to_email():
    # First (subject -> oauth) lookup misses, second (email) matches.
    session = _session(
        _result(scalar_one=None),
        _result(scalar_one=SimpleNamespace(user_id="user-2")),
    )

    user_id = await resolve_lee_user_id(
        session, subject="google-sub", email="a@b.com"
    )

    assert user_id == "user-2"


async def test_returns_none_when_unmatched():
    session = _session(_result(scalar_one=None), _result(scalar_one=None))

    user_id = await resolve_lee_user_id(session, subject="x", email="a@b.com")

    assert user_id is None


async def test_returns_none_for_empty_identity():
    session = _session()

    user_id = await resolve_lee_user_id(session)

    assert user_id is None
