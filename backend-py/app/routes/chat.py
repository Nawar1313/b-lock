from __future__ import annotations
import json
from typing import AsyncIterator

from fastapi import APIRouter, Body
from fastapi.responses import StreamingResponse
from sqlalchemy import text

from app.agent.runner import run
from app.db import get_session

router = APIRouter()


async def _load_history(session_id: int | None, limit: int = 20) -> list[dict]:
    if not session_id:
        return []
    async with get_session() as s:
        rows = (await s.execute(text("""
            SELECT role, content FROM chat_messages
            WHERE session_id = :sid AND role IN ('user','assistant')
            ORDER BY id DESC LIMIT :n
        """), {"sid": session_id, "n": limit})).all()
    return [{"role": r[0], "content": r[1]} for r in reversed(rows)]


async def _save_message(session_id: int, role: str, content: str) -> None:
    async with get_session() as s:
        await s.execute(text("""
            INSERT INTO chat_messages (session_id, role, content) VALUES (:sid, :r, :c)
        """), {"sid": session_id, "r": role, "c": content})
        await s.commit()


async def _ensure_session(session_id: int | None) -> int:
    if session_id:
        return session_id
    async with get_session() as s:
        # User id 1 by default until Phase 6 wires real auth into Python.
        result = await s.execute(text("INSERT INTO chat_sessions (user_id) VALUES (1)"))
        await s.commit()
        return result.lastrowid


@router.post("/chat")
async def chat(payload: dict = Body(...)):
    user_msg = (payload.get("message") or "").strip()
    if not user_msg:
        return {"error": "message required"}
    session_id = await _ensure_session(payload.get("session_id"))
    history = await _load_history(session_id)
    await _save_message(session_id, "user", user_msg)

    async def gen() -> AsyncIterator[bytes]:
        assistant_buf: list[str] = []
        try:
            async for ev in run(user_msg, history):
                if "delta" in ev:
                    assistant_buf.append(ev["delta"])
                yield f"data: {json.dumps(ev, ensure_ascii=False)}\n\n".encode("utf-8")
        finally:
            full = "".join(assistant_buf).strip()
            if full:
                await _save_message(session_id, "assistant", full)
            yield b"data: [DONE]\n\n"

    return StreamingResponse(
        gen(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "X-Session-Id": str(session_id),
        },
    )


@router.get("/sessions/{sid}")
async def get_session_history(sid: int):
    async with get_session() as s:
        rows = (await s.execute(text("""
            SELECT role, content, created_at FROM chat_messages
            WHERE session_id = :sid AND role IN ('user','assistant')
            ORDER BY id
        """), {"sid": sid})).mappings().all()
    return [dict(r) for r in rows]
