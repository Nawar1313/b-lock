from __future__ import annotations
from contextlib import asynccontextmanager
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine, AsyncSession
from app.config import settings

# SQLite under WAL handles a single writer + many readers fine, but the
# aiosqlite driver still wants a small pool. No pool_size on SQLite.
engine = create_async_engine(settings.db_url, pool_pre_ping=True)
SessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


@asynccontextmanager
async def get_session():
    async with SessionLocal() as s:
        yield s
