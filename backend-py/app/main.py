from __future__ import annotations
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.agent.llm import health as ai_health
from app.config import settings
from app.routes.chat import router as chat_router
from app import scheduler

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler.start()
    log.info("AI service ready (provider=%s, model=%s)", settings.ai_provider, settings.active_model)
    try:
        yield
    finally:
        scheduler.stop()


app = FastAPI(title="Block AI", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.cors_origin, "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Session-Id"],
)

app.include_router(chat_router, prefix="/ai", tags=["ai"])


@app.get("/ai/health")
async def health():
    return await ai_health()


@app.get("/")
async def root():
    return {"service": "block-ai", "provider": settings.ai_provider, "model": settings.active_model}
