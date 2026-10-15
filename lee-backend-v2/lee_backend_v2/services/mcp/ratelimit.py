"""A small in-process rate limiter for the mounted MCP app.

The rest of the API is rate-limited per route with slowapi, but a mounted ASGI
sub-application isn't covered by that. This wraps the MCP app with a fixed-window
limit keyed on the client's bearer token (falling back to the client IP).
"""

from __future__ import annotations

import hashlib
import time

DEFAULT_LIMIT = 120
DEFAULT_WINDOW_SECONDS = 60
_MAX_TRACKED_CLIENTS = 10_000


class McpRateLimitMiddleware:
    """Fixed-window per-client limiter (bearer token, else client IP)."""

    def __init__(
        self,
        app,
        *,
        limit: int = DEFAULT_LIMIT,
        window_seconds: int = DEFAULT_WINDOW_SECONDS,
    ) -> None:
        self.app = app
        self.limit = limit
        self.window = window_seconds
        self._windows: dict[str, tuple[float, int]] = {}

    @staticmethod
    def _client_key(scope) -> str:
        headers = {
            key.decode("latin-1").lower(): value
            for key, value in scope.get("headers") or []
        }
        auth = headers.get("authorization")
        if auth:
            # Hash so raw bearer tokens are not retained as dict keys.
            digest = hashlib.sha256(auth).hexdigest()
            return f"token:{digest}"
        client = scope.get("client")
        return f"ip:{client[0] if client else 'unknown'}"

    def _prune(self, now: float) -> None:
        stale = [
            key
            for key, (start, _) in self._windows.items()
            if now - start >= self.window
        ]
        for key in stale:
            self._windows.pop(key, None)

    def _is_allowed(self, key: str) -> bool:
        now = time.monotonic()
        if len(self._windows) > _MAX_TRACKED_CLIENTS:
            self._prune(now)
        start, count = self._windows.get(key, (now, 0))
        if now - start >= self.window:
            start, count = now, 0
        count += 1
        self._windows[key] = (start, count)
        return count <= self.limit

    async def __call__(self, scope, receive, send) -> None:
        if scope.get("type") != "http" or self._is_allowed(self._client_key(scope)):
            await self.app(scope, receive, send)
            return

        body = b'{"error":"rate_limited","detail":"Too many MCP requests."}'
        await send(
            {
                "type": "http.response.start",
                "status": 429,
                "headers": [
                    (b"content-type", b"application/json"),
                    (b"content-length", str(len(body)).encode()),
                ],
            }
        )
        await send({"type": "http.response.body", "body": body})


__all__ = ["McpRateLimitMiddleware", "DEFAULT_LIMIT", "DEFAULT_WINDOW_SECONDS"]
