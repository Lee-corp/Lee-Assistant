"""End-to-end tests for the mounted MCP ASGI app.

These guard the two failure modes that the in-memory unit tests miss: the
FastMCP lifespan must be composed into the parent app (otherwise authenticated
requests fail), and the OAuth discovery routes must be exposed at the origin
root (otherwise clients following the 401 challenge get a 404).
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.testclient import TestClient
from fastmcp.server.auth.providers.google import GoogleProvider
from fastmcp.server.auth.providers.jwt import StaticTokenVerifier

from lee_backend_v2.services.mcp.auth import (
    MCP_MOUNT_PATH,
    MCP_PATH,
    mcp_well_known_routes,
)
from lee_backend_v2.services.mcp.server import build_mcp_server

INITIALIZE = {
    "jsonrpc": "2.0",
    "id": 1,
    "method": "initialize",
    "params": {
        "protocolVersion": "2025-06-18",
        "capabilities": {},
        "clientInfo": {"name": "test", "version": "1"},
    },
}
BASE_HEADERS = {
    "Content-Type": "application/json",
    "Accept": "application/json, text/event-stream",
}


def _token_verifier() -> StaticTokenVerifier:
    return StaticTokenVerifier(
        tokens={
            "dev-token": {
                "client_id": "dev",
                "scopes": ["openid", "email"],
                "email": "user@example.com",
                "email_verified": True,
                "sub": "google-sub",
            }
        },
        required_scopes=["openid", "email"],
    )


def _google_provider() -> GoogleProvider:
    return GoogleProvider(
        client_id="client-id",
        client_secret="client-secret",
        base_url="https://api.example.com/v2/mcp",
        required_scopes=["openid", "email"],
        jwt_signing_key="x" * 32,
    )


def _mounted_app(auth, with_well_known: bool = True) -> FastAPI:
    server = build_mcp_server(auth=auth)
    mcp_app = server.http_app(path=MCP_PATH, stateless_http=True)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        # Compose the MCP app lifespan, exactly as main.py does.
        async with mcp_app.lifespan(app):
            yield

    app = FastAPI(lifespan=lifespan)
    app.mount(MCP_MOUNT_PATH, mcp_app)
    if with_well_known:
        for route in mcp_well_known_routes(auth):
            app.router.routes.append(route)
    return app


def test_authenticated_initialize_succeeds_with_composed_lifespan():
    app = _mounted_app(_token_verifier())

    with TestClient(app) as client:
        response = client.post(
            f"{MCP_MOUNT_PATH}/",
            json=INITIALIZE,
            headers={**BASE_HEADERS, "Authorization": "Bearer dev-token"},
        )

    # Without the composed lifespan this raises "session manager not
    # initialized" instead of returning a JSON-RPC result.
    assert response.status_code == 200
    assert '"result"' in response.text


def test_missing_token_is_rejected():
    app = _mounted_app(_token_verifier())

    with TestClient(app) as client:
        response = client.post(f"{MCP_MOUNT_PATH}/", json=INITIALIZE, headers=BASE_HEADERS)

    assert response.status_code == 401


def test_static_verifier_has_no_discovery_routes():
    assert mcp_well_known_routes(_token_verifier()) == []


def test_oauth_discovery_routes_cover_advertised_paths():
    paths = {getattr(route, "path", None) for route in mcp_well_known_routes(_google_provider())}

    assert "/.well-known/oauth-authorization-server/v2/mcp" in paths
    assert "/.well-known/oauth-protected-resource/v2/mcp/" in paths


def test_mounted_discovery_route_is_served_at_root():
    auth = _google_provider()
    app = _mounted_app(auth)

    with TestClient(app) as client:
        response = client.get("/.well-known/oauth-protected-resource/v2/mcp/")

    assert response.status_code == 200
