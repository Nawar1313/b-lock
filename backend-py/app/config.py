"""Loads the same .env that the Go service uses (one file, two consumers)."""
from __future__ import annotations
import os
from dataclasses import dataclass
from pathlib import Path
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")


def _resolve_db_path() -> str:
    """Resolve DATABASE_PATH against the repo root so the Python service
    sees the same SQLite file as the Go backend, regardless of where
    uvicorn is launched from."""
    raw = os.getenv("DATABASE_PATH", "db/block.db")
    p = Path(raw)
    if not p.is_absolute():
        p = (ROOT / raw).resolve()
    return str(p)


@dataclass(frozen=True)
class Settings:
    db_path: str = _resolve_db_path()
    # Provider switch — "gemini" (default, hosted Google API) or "ollama" (local).
    ai_provider: str = os.getenv("AI_PROVIDER", "gemini").strip().lower()
    # Ollama (local, used when AI_PROVIDER=ollama)
    ollama_host: str = os.getenv("OLLAMA_HOST", "http://127.0.0.1:11434")
    ollama_model: str = os.getenv("OLLAMA_MODEL", "gemma3n:e2b")
    ollama_timeout: int = int(os.getenv("OLLAMA_TIMEOUT_SECONDS", "120"))
    # Gemini (hosted Google API, used when AI_PROVIDER=gemini)
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "").strip()
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-2.0-flash").strip()
    gemini_timeout: int = int(os.getenv("GEMINI_TIMEOUT_SECONDS", "60"))
    cors_origin: str = os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")[0]

    @property
    def active_model(self) -> str:
        """Name of the model the active provider will call — used for logging
        and the /ai/health response so we don't have to branch at every site."""
        return self.gemini_model if self.ai_provider == "gemini" else self.ollama_model

    @property
    def db_url(self) -> str:
        # Async SQLite driver — read-mostly access from agent tools.
        return f"sqlite+aiosqlite:///{self.db_path}"


settings = Settings()
