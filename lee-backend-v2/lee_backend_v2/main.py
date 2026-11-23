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
from lee_backend_v2.routers.email_context import router as email_context_router
from lee_backend_v2.routers.weekly_digest import router as weekly_digest_router
from lee_backend_v2.routers.mcp import router as mcp_router
from lee_backend_v2.services.weekly_digest import (
    start_weekly_digest_scheduler,
    stop_weekly_digest_scheduler,
)
from lee_backend_v2.services.mcp.auth import (
    MCP_MOUNT_PATH,
    MCP_OAUTH_STORAGE_TABLE,
    MCP_PATH,
    build_auth,
    mcp_auth_mode,
    mcp_well_known_routes,
)
from lee_backend_v2.services.mcp.ratelimit import McpRateLimitMiddleware
from lee_backend_v2.services.mcp.server import build_mcp_server, set_available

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


# Build the MCP server (and its auth provider) before creating the FastAPI app
# so its lifespan can be composed into the app lifespan below. Starlette does
# not run the lifespan of a mounted sub-application, so without this the
# FastMCP session manager is never initialized and every authenticated MCP
# request fails with "StreamableHTTPSessionManager task group was not
# initialized". A missing auth provider (e.g. no Google credentials) simply
# leaves MCP unavailable instead of crashing the API.
mcp_app = None
mcp_auth_provider = None
try:
    mcp_auth_provider = build_auth(_settings)
    _mcp_server = build_mcp_server(auth=mcp_auth_provider, settings=_settings)
    mcp_app = _mcp_server.http_app(path=MCP_PATH, stateless_http=True)
except Exception:
    logger.exception("Failed to build MCP server; MCP will be unavailable")
    mcp_app = None
    mcp_auth_provider = None


async def _check_mcp_storage() -> None:
    """Surface a missing MCP OAuth storage migration at startup.

    ``PostgreSQLStore`` is built with ``auto_create=False``, so a missing table
    would otherwise only fail on the first OAuth request.
    """
    if mcp_app is None or mcp_auth_mode(_settings) != "oauth":
        return

    from sqlalchemy import text

    from lee_shared.core.database import get_db_read_session

    try:
        async with get_db_read_session() as session:
            exists = (
                await session.execute(
                    text("SELECT to_regclass(:name)"),
                    {"name": MCP_OAUTH_STORAGE_TABLE},
                )
            ).scalar()
        if exists is None:
            logger.error(
                "MCP OAuth storage table '%s' is missing; run "
                "'alembic upgrade head'. MCP connections will fail until then.",
                MCP_OAUTH_STORAGE_TABLE,
            )
    except Exception:
        logger.exception("Could not verify the MCP OAuth storage table.")


@asynccontextmanager
async def lifespan(app: FastAPI):

    if _settings.app_env == 'prod':
        app.docs_url = None
        app.redoc_url = None

    # Add rate limiter to the app
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)  # type: ignore[invalid-argument-type]

    connect_db(str(_settings.db))

    await _check_mcp_storage()

    weekly_digest_task = start_weekly_digest_scheduler()

    logger.info("Application startup complete")

    try:
        if mcp_app is not None:
            # Compose the MCP app's lifespan so its session manager starts.
            async with mcp_app.lifespan(app):
                yield
        else:
            yield
    finally:
        # Shutdown
        await stop_weekly_digest_scheduler(weekly_digest_task)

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
app.include_router(email_context_router)
app.include_router(weekly_digest_router)
app.include_router(mcp_router)

# Mount the remote MCP server (Streamable HTTP). Availability is governed by
# the ``mcp`` integration (admin kill switch + the user's own preference), so
# there is no deploy-time flag. The app was built above so its lifespan could be
# composed.
if mcp_app is not None:
    # Wrap the mounted app with a per-client rate limit (a mounted sub-app is
    # not covered by the route-level slowapi limiter).
    app.mount(MCP_MOUNT_PATH, McpRateLimitMiddleware(mcp_app))

    # RFC 8414/9728 require OAuth discovery metadata at the origin root; the
    # mount only serves it under /mcp, so expose the well-known routes at the
    # root too (matching the URLs the 401 challenge advertises).
    for route in mcp_well_known_routes(mcp_auth_provider):
        app.router.routes.append(route)

    set_available(True)
    logger.info("Mounted MCP server at %s", MCP_MOUNT_PATH)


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
