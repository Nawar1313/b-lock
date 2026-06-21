"""Thin async client around Ollama's /api/chat endpoint."""
from __future__ import annotations
import json
from typing import AsyncIterator

import httpx

from app.config import settings


async def chat_stream(messages: list[dict]) -> AsyncIterator[str]:
    """Yields raw text deltas from Ollama. Caller assembles them.

    Ollama responds with one JSON object per line (NDJSON). When a chunk has
    `done: true`, we stop. The `message.content` field holds the latest token(s).
    """
    payload = {
        "model":   settings.ollama_model,
        "messages": messages,
        "stream":   True,
        "options":  {"temperature": 0.3, "num_ctx": 2048},
    }
    timeout = httpx.Timeout(settings.ollama_timeout, connect=5.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        async with client.stream("POST", f"{settings.ollama_host}/api/chat", json=payload) as r:
            if not r.is_success:
                # Read body inside the stream context, then raise — otherwise the
                # response is closed by the time the caller catches the error.
                body = (await r.aread()).decode("utf-8", "replace")
                raise httpx.HTTPStatusError(body, request=r.request, response=r)
            async for line in r.aiter_lines():
                if not line:
                    continue
                try:
                    obj = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if obj.get("done"):
                    return
                msg = obj.get("message") or {}
                if (text := msg.get("content")):
                    yield text


async def chat_once(messages: list[dict], tools: list[dict] | None = None) -> dict:
    """Single non-streaming chat call. Returns the `message` dict from Ollama,
    which may contain `content` (str) and/or `tool_calls` (list of native
    tool-call objects, when the model is using the tools API).

    Used by the agent runner — native tool calling needs the complete message
    in one shot so we can branch on tool_calls vs content. Latency is fine
    for a 3B model on local hardware (typically 2-5s per round)."""
    payload: dict = {
        "model":   settings.ollama_model,
        "messages": messages,
        "stream":   False,
        "options":  {"temperature": 0.3, "num_ctx": 2048},
    }
    if tools:
        payload["tools"] = tools
    timeout = httpx.Timeout(settings.ollama_timeout, connect=5.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        r = await client.post(f"{settings.ollama_host}/api/chat", json=payload)
        if not r.is_success:
            raise httpx.HTTPStatusError(r.text, request=r.request, response=r)
        return (r.json() or {}).get("message") or {}


async def health() -> dict:
    """Returns {ok: bool, model_present: bool}."""
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            r = await client.get(f"{settings.ollama_host}/api/tags")
            r.raise_for_status()
            tags = r.json().get("models", [])
            present = any(t.get("name", "").startswith(settings.ollama_model) for t in tags)
            return {"ok": True, "model_present": present, "model": settings.ollama_model}
    except Exception as e:
        return {"ok": False, "error": str(e), "model": settings.ollama_model}
