import logging
import os
from pathlib import Path

import logfire
from fastapi import FastAPI, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.concurrency import asynccontextmanager
from fastapi.staticfiles import StaticFiles
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

from lee_shared.core.config import load_settings
from lee_shared.core.database import connect_db, disconnect_db
from lee_shared.services.integrations import UserNotFoundError
from lee_backend_v2.errors import user_not_found_handler
from lee_backend_v2.routers.auth import router as auth_router, page_router
from lee_backend_v2.routers.users import router as users_router
from lee_backend_v2.routers.opportunities import router as opportunities_router
from lee_backend_v2.routers.chat import router as chat_router
from lee_backend_v2.routers.reminders import router as reminders_router
from lee_backend_v2.routers.modjo import router as modjo_router
from lee_backend_v2.routers.knowledge_base import router as knowledge_base_router
from lee_backend_v2.routers.integrations import router as integrations_router
from lee_backend_v2.routers.chat_attachments import router as chat_attachments_router
from lee_backend_v2.routers.mcp import router as mcp_router

logger = logging.getLogger(__name__)
limiter = Limiter(key_func=get_remote_address)

# Load settings early so logfire can be configured at module level
_settings = load_settings()

if _settings.app_env == "dev":
    logger.warning("Enabling Insecure OAuth transport. Make sure this is a dev environment.")
    os.environ["OAUTHLIB_INSECURE_TRANSPORT"] = "1"

# Configure logfire before app creation so instrumentation wraps all routes
logfire.configure(
    service_name="lee-backend",
    token=_settings.logfire_token
)
logfire.instrument_pydantic_ai()


@asynccontextmanager
async def lifespan(app: FastAPI):

    if _settings.app_env == 'prod':
        app.docs_url = None
        app.redoc_url = None

    # Add rate limiter to the app
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)  # type: ignore[invalid-argument-type]

    connect_db(str(_settings.db))

    logger.info("Application startup complete")

    yield

    # Shutdown
    logfire.shutdown()

    await disconnect_db()

    logger.info("Application shutdown complete")


app = FastAPI(
    title="Lee Backend",
    description="API for lee assistant extension",
    version="1.0.0",
    lifespan=lifespan
)


# Add GZip compression for responses larger than 1KB
app.add_middleware(GZipMiddleware, minimum_size=1000)  # type: ignore[invalid-argument-type]

# A missing authenticated user (deleted account) surfaces from the integration
# gating helpers as a 404 rather than a 500.
app.add_exception_handler(UserNotFoundError, user_not_found_handler)

# Serve static assets (logos, etc.)
app.mount(
    "/static",
    StaticFiles(directory=str(Path(__file__).resolve().parent / "static")),
    name="static",
)

app.include_router(auth_router)
app.include_router(page_router)
app.include_router(users_router)
app.include_router(opportunities_router)
app.include_router(chat_router)
app.include_router(reminders_router)
app.include_router(modjo_router)
app.include_router(knowledge_base_router)
app.include_router(integrations_router)
app.include_router(chat_attachments_router)
app.include_router(mcp_router)

# Mount the remote MCP server (Streamable HTTP). Availability is governed by
# the ``mcp`` integration (admin kill switch + the user's own preference), so
# there is no deploy-time flag. If the auth provider cannot be built (e.g. the
# Google credentials are missing) the feature is left unavailable rather than
# crashing the API.
try:
    from lee_backend_v2.services.mcp.server import build_http_app

    app.mount("/mcp", build_http_app())
    logger.info("Mounted MCP server at /mcp")
except Exception:
    logger.exception("Failed to mount MCP server; MCP will be unavailable")


@limiter.limit("10/minute")
@app.get("/health")
async def health(request: Request):
    from sqlalchemy import text
    from lee_shared.core.database import get_db_read_session

    try:
        async with get_db_read_session() as session:
            await session.execute(text("SELECT 1"))
        return {"status": "healthy"}
    except Exception as e:
        return {"status": "unhealthy", "detail": str(e)}

# Instrument FastAPI after all routes are registered
logfire.instrument_fastapi(app)
