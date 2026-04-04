import contextlib
import logging
from typing import Dict, Tuple
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker, AsyncEngine
from sqlalchemy.orm import declarative_base


logger = logging.getLogger(__name__)


database: Tuple[AsyncEngine, async_sessionmaker[AsyncSession]]|None = None


def connect_db(database_url: str, echo: bool = False):
    """
    Initializes the global engine and session factory.
    Example URL: mssql+aioodbc://user:pass@host/db?driver=ODBC+Driver+17+for+SQL+Server
    """
    global database

    if database:
        engine, _ = database
        engine.dispose(close=True)

    _engine = create_async_engine(
        database_url,
        echo=echo,
        future=True,
        pool_pre_ping=True,
        pool_recycle=300,
    )
    _SessionFactory = async_sessionmaker(
        bind=_engine, 
        expire_on_commit=False, 
        class_=AsyncSession
    )
    database = (_engine, _SessionFactory)
    logger.info(f"Database engine initialized.")

async def disconnect_db():
    global database

    if not database:
        return

    engine, _ = database

    await engine.dispose(close=True)
    logger.info(f"Database engine disposed.")

@contextlib.asynccontextmanager
async def get_db_transaction_session():
    """
    Provides a transactional scope around a series of operations.
    Usage: async with get_db_transaction_session() as session: ...
    """
    global database

    if not database:
        raise IOError("Database not connected. Call connect_db() first.")

    _, _SessionFactory = database

    async with _SessionFactory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()

@contextlib.asynccontextmanager
async def get_db_read_session():
    """
    Provides a lightweight session for read-only operations.
    Does not attempt to commit or rollback.
    """
    global database

    if not database:
        raise IOError("Database not connected. Call connect_db() first.")

    _, _SessionFactory = database
    
    # We use a standard session but skip the transactional overhead
    async with _SessionFactory() as session:
        try:
            yield session
        finally:
            # We only close the session to return it to the pool
            await session.close()
