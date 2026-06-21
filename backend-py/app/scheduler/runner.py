"""Worker that drains pending InsightReport rows.

Both the cron-scheduled jobs and the manual `POST /insights/:kind/regenerate`
endpoint enqueue rows with `status='pending'`. This worker picks them up,
calls the matching generator from `jobs.JOB_REGISTRY`, and writes back
`summary` + `body_json` + `status='ready'` (or `'failed'` on error).

Single-flight per row: we update the row to a sentinel `'running'` status
in the same SELECT...UPDATE step before invoking the (potentially slow)
LLM call, so a second worker tick can't re-pick the same row.
"""
from __future__ import annotations
import json
import logging
from datetime import datetime

from sqlalchemy import text

from app.db import get_session
from app.scheduler.jobs import JOB_REGISTRY

log = logging.getLogger("scheduler.runner")


async def process_pending(batch_size: int = 5) -> int:
    """Returns number of rows processed this tick."""
    async with get_session() as s:
        # Snapshot the next batch of pending IDs.
        rows = (await s.execute(text("""
            SELECT id, kind FROM insight_reports
            WHERE status = 'pending'
            ORDER BY created_at ASC
            LIMIT :n
        """), {"n": batch_size})).mappings().all()

        if not rows:
            return 0

        ids = [int(r["id"]) for r in rows]
        # Claim them so a parallel worker (or a re-tick) doesn't double-run.
        # SQLite serializes writers, so this UPDATE is atomic. Build IN-list
        # placeholders manually since SQLAlchemy's expanding bindparams need
        # a different setup that's overkill for this small batch.
        placeholders = ",".join(f":i{i}" for i in range(len(ids)))
        params = {f"i{i}": v for i, v in enumerate(ids)}
        await s.execute(
            text(f"UPDATE insight_reports SET status = 'running' WHERE id IN ({placeholders}) AND status = 'pending'"),
            params,
        )
        await s.commit()

    processed = 0
    for r in rows:
        rid = int(r["id"])
        kind = str(r["kind"])
        await _run_one(rid, kind)
        processed += 1
    return processed


async def _run_one(report_id: int, kind: str) -> None:
    fn = JOB_REGISTRY.get(kind)
    if fn is None:
        log.warning("unknown insight kind: %s (id=%s)", kind, report_id)
        await _set_failed(report_id, f"unknown kind: {kind}")
        return

    try:
        summary, body = await fn()
    except Exception as e:
        log.exception("insight %s (id=%s) failed: %s", kind, report_id, e)
        await _set_failed(report_id, str(e))
        return

    async with get_session() as s:
        await s.execute(text("""
            UPDATE insight_reports
            SET status = 'ready',
                summary = :summary,
                body_json = :body,
                broadcasted = 0,
                created_at = :now
            WHERE id = :id
        """), {
            "summary": summary,
            "body": json.dumps(body, ensure_ascii=False),
            "now": datetime.utcnow(),
            "id": report_id,
        })
        await s.commit()
    log.info("insight ready: id=%s kind=%s (%d chars)", report_id, kind, len(summary))


async def _set_failed(report_id: int, error: str) -> None:
    async with get_session() as s:
        await s.execute(text("""
            UPDATE insight_reports
            SET status = 'failed',
                summary = :err,
                body_json = '{}'
            WHERE id = :id
        """), {"err": f"خطأ: {error[:200]}", "id": report_id})
        await s.commit()
