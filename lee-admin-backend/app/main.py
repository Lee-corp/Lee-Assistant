import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

from lee_shared.core.config import load_settings
from lee_shared.core.database import connect_db, disconnect_db

from app.routers import (
    accounts,
    agent_runs,
    conversations,
    dashboard,
    documents,
    opportunities,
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

app.include_router(dashboard.router)
app.include_router(users.router)
app.include_router(accounts.router)
app.include_router(opportunities.router)
app.include_router(conversations.router)
app.include_router(documents.router)
app.include_router(prompts.router)
app.include_router(sync_status.router)
app.include_router(agent_runs.router)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
