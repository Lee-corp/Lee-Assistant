import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI

from lee_shared.core.config import load_settings
from lee_shared.core.database import connect_db, disconnect_db
from lee_shared.dependencies import require_role
from lee_shared.models import UserRole

from lee_admin_backend.routers import (
    accounts,
    agent_runs,
    auth as auth_router,
    conversations,
    dashboard,
    documents,
    integrations,
    knowledge_base,
    opportunities,
    organizations,
    prompts,
    sync_status,
    users,
)

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = load_settings()
    connect_db(str(settings.db))
    logger.info("Admin backend started.")
    yield
    await disconnect_db()
    logger.info("Admin backend stopped.")


app = FastAPI(title="Lee Admin", lifespan=lifespan)

auth = Depends(require_role(UserRole.admin))

app.include_router(auth_router.router)
app.include_router(dashboard.router, dependencies=[auth])
app.include_router(users.router, dependencies=[auth])
app.include_router(accounts.router, dependencies=[auth])
app.include_router(opportunities.router, dependencies=[auth])
app.include_router(conversations.router, dependencies=[auth])
app.include_router(documents.router, dependencies=[auth])
app.include_router(prompts.router, dependencies=[auth])
app.include_router(sync_status.router, dependencies=[auth])
app.include_router(agent_runs.router, dependencies=[auth])
app.include_router(knowledge_base.router, dependencies=[auth])
app.include_router(organizations.router, dependencies=[auth])
app.include_router(integrations.router, dependencies=[auth])


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
