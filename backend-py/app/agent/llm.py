"""Provider dispatcher.

Selects the LLM client at import time based on `AI_PROVIDER` in .env.
All agent code (`runner.py`, `scheduler/jobs.py`, `main.py`) imports
chat_once / chat_stream / health from here — so switching providers is a
one-line .env change, not a code change.
"""
from __future__ import annotations

from app.config import settings

if settings.ai_provider == "ollama":
    from app.agent.ollama import chat_once, chat_stream, health  # noqa: F401
else:
    # Default to Gemini for any other value (including the documented "gemini").
    from app.agent.gemini import chat_once, chat_stream, health  # noqa: F401

__all__ = ["chat_once", "chat_stream", "health"]
