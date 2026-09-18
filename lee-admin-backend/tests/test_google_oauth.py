import time

import jwt as jose_jwt
import pytest
from fastapi import HTTPException

from lee_shared.core.config import load_settings
from lee_admin_backend.services.google_oauth import _decode_state, _make_state

load_settings()  # populates the global settings cache used by the service


def test_state_decode_returns_verifier():
    state = _make_state()
    payload = jose_jwt.decode(state, load_settings().session.secret, algorithms=["HS256"])
    assert _decode_state(state) == payload["code_verifier"]


def test_state_rejects_tamper():
    state = _make_state() + "x"
    with pytest.raises(HTTPException) as exc:
        _decode_state(state)
    assert exc.value.status_code == 400


def test_state_rejects_expired():
    state = jose_jwt.encode(
        {"nonce": "n", "code_verifier": "v", "exp": time.time() - 10},
        load_settings().session.secret,
        algorithm="HS256",
    )
    with pytest.raises(HTTPException):
        _decode_state(state)
