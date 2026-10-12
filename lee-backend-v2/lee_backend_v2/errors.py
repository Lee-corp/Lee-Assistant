"""FastAPI exception handlers shared across the app."""

from fastapi import Request
from fastapi.responses import JSONResponse

from lee_shared.services.integrations import UserNotFoundError


async def user_not_found_handler(request: Request, exc: UserNotFoundError) -> JSONResponse:
    """Map a missing authenticated user to 404 instead of a 500.

    Integration-gating helpers (``get_enabled_integrations`` and friends) raise
    ``UserNotFoundError`` when the JWT's user row no longer exists. Several call
    sites (chat, chat attachments, Modjo, MEDDIC) invoke them without catching
    it, so this handler turns that edge case into a clean 404.
    """
    return JSONResponse(status_code=404, content={"detail": "User not found"})
