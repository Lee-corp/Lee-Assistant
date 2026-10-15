"""Tests for the per-client MCP rate limiter."""

from lee_backend_v2.services.mcp.ratelimit import McpRateLimitMiddleware


async def _ok_app(scope, receive, send):
    await send({"type": "http.response.start", "status": 200, "headers": []})
    await send({"type": "http.response.body", "body": b"ok"})


async def _request(middleware, token: str | None) -> int:
    messages: list[dict] = []

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(message):
        messages.append(message)

    headers = []
    if token is not None:
        headers.append((b"authorization", f"Bearer {token}".encode()))
    scope = {"type": "http", "headers": headers, "client": ("1.2.3.4", 1234)}

    await middleware(scope, receive, send)
    return next(m["status"] for m in messages if m["type"] == "http.response.start")


async def test_allows_up_to_limit_then_blocks():
    middleware = McpRateLimitMiddleware(_ok_app, limit=2, window_seconds=60)

    assert await _request(middleware, "token-a") == 200
    assert await _request(middleware, "token-a") == 200
    assert await _request(middleware, "token-a") == 429


async def test_limit_is_per_token():
    middleware = McpRateLimitMiddleware(_ok_app, limit=1, window_seconds=60)

    assert await _request(middleware, "token-a") == 200
    assert await _request(middleware, "token-b") == 200
    assert await _request(middleware, "token-a") == 429


async def test_falls_back_to_client_ip_without_token():
    middleware = McpRateLimitMiddleware(_ok_app, limit=1, window_seconds=60)

    assert await _request(middleware, None) == 200
    assert await _request(middleware, None) == 429
