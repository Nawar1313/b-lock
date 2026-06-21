"""Thin async client around Gemini's OpenAI-compatible /chat/completions.

Google exposes an OpenAI-compatible surface at
`generativelanguage.googleapis.com/v1beta/openai/`. The tool-call shape the
agent already uses (OpenAI-style `tools` / `tool_calls`) works without
translation, so this module mirrors the public interface of `ollama.py`
(chat_stream, chat_once, health) — the rest of the agent code doesn't care
which provider is behind it.
"""
from __future__ import annotations
import json
from typing import AsyncIterator

import httpx

from app.config import settings

_BASE = "https://generativelanguage.googleapis.com/v1beta/openai"


def _headers() -> dict:
    if not settings.gemini_api_key:
        raise RuntimeError(
            "GEMINI_API_KEY غير مضبوط في .env. احصل على مفتاح من "
            "https://aistudio.google.com/apikey ثم أضفه."
        )
    return {
        "Authorization": f"Bearer {settings.gemini_api_key}",
        "Content-Type": "application/json",
    }


async def chat_stream(messages: list[dict]) -> AsyncIterator[str]:
    """Yields raw text deltas from Gemini (OpenAI SSE format).

    Used by the insight scheduler — single-turn prose generation, no tools.
    """
    payload = {
        "model": settings.gemini_model,
        "messages": messages,
        "stream": True,
        "temperature": 0.3,
    }
    timeout = httpx.Timeout(settings.gemini_timeout, connect=10.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        async with client.stream(
            "POST", f"{_BASE}/chat/completions",
            json=payload, headers=_headers(),
        ) as r:
            if not r.is_success:
                body = (await r.aread()).decode("utf-8", "replace")
                raise httpx.HTTPStatusError(body, request=r.request, response=r)
            async for line in r.aiter_lines():
                if not line or not line.startswith("data:"):
                    continue
                data = line[5:].strip()
                if data == "[DONE]":
                    return
                try:
                    obj = json.loads(data)
                except json.JSONDecodeError:
                    continue
                choices = obj.get("choices") or []
                if not choices:
                    continue
                delta = choices[0].get("delta") or {}
                if text := delta.get("content"):
                    yield text


async def chat_once(messages: list[dict], tools: list[dict] | None = None) -> dict:
    """Single non-streaming chat call. Returns the `message` dict from the
    OpenAI-compat response: {role, content, tool_calls?}.

    Shape matches what `app/agent/ollama.py:chat_once` returned, so the
    agent runner can iterate hops the same way regardless of provider.
    """
    payload: dict = {
        "model": settings.gemini_model,
        "messages": messages,
        "stream": False,
        "temperature": 0.3,
    }
    if tools:
        payload["tools"] = tools
    timeout = httpx.Timeout(settings.gemini_timeout, connect=10.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        r = await client.post(
            f"{_BASE}/chat/completions",
            json=payload, headers=_headers(),
        )
        if not r.is_success:
            raise httpx.HTTPStatusError(r.text, request=r.request, response=r)
        choices = (r.json() or {}).get("choices") or []
        if not choices:
            return {}
        return choices[0].get("message") or {}


async def health() -> dict:
    """Returns {ok, model_present, model}. Lists models to confirm key
    works and the configured model is actually available."""
    if not settings.gemini_api_key:
        return {
            "ok": False,
            "error": "GEMINI_API_KEY not set",
            "model": settings.gemini_model,
        }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(f"{_BASE}/models", headers=_headers())
            r.raise_for_status()
            models = (r.json() or {}).get("data") or []
            wanted = settings.gemini_model
            # OpenAI-compat returns IDs like "models/gemini-2.0-flash".
            present = any(
                (m.get("id") or "").endswith(wanted) or (m.get("id") or "") == wanted
                for m in models
            )
            return {
                "ok": True,
                "model_present": present,
                "model": settings.gemini_model,
            }
    except Exception as e:
        return {
            "ok": False,
            "error": str(e),
            "model": settings.gemini_model,
        }
