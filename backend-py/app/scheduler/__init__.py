"""Scheduled AI report generation.

Layout:
- jobs.py     — one async function per `InsightReport.kind`, each returning
                (summary_text, body_dict). Uses the same tools the chat agent
                does + a focused "report writer" prompt for the prose summary.
- runner.py   — the worker that polls `insight_reports` for pending rows
                (manual regenerate API + cron-enqueued rows) and runs the
                matching job to fill them in.
- __init__.py — APScheduler bootstrap: cron triggers that write a pending
                row at scheduled times. Worker picks them up.

The Go backend's ticker (services/ticker.go) sees `status='ready' AND
broadcasted=false` rows and emits an `insight.new` WebSocket event,
flipping `broadcasted=true` to avoid duplicates.
"""
from __future__ import annotations
import asyncio
import logging
from datetime import datetime, timedelta

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy import text

from app.db import get_session
from app.scheduler.runner import process_pending

log = logging.getLogger("scheduler")

_scheduler: AsyncIOScheduler | None = None
_worker_task: asyncio.Task | None = None


async def _enqueue(kind: str, period_days: int = 1) -> None:
    """Insert a pending InsightReport row. The worker fills it in."""
    now = datetime.utcnow()
    period_start = now - timedelta(days=period_days)
    async with get_session() as s:
        await s.execute(text("""
            INSERT INTO insight_reports
              (kind, period_start, period_end, status, summary, body_json, broadcasted, created_at)
            VALUES
              (:kind, :ps, :pe, 'pending', '', '', 0, :now)
        """), {"kind": kind, "ps": period_start, "pe": now, "now": now})
        await s.commit()
    log.info("enqueued insight: %s", kind)


async def _worker_loop():
    """Forever-loop that drains pending insight rows. Runs alongside the
    scheduler, not as a scheduled job, so it can react quickly to manual
    regenerate calls from the API.
    """
    while True:
        try:
            await process_pending()
        except Exception as e:
            log.exception("insight worker tick failed: %s", e)
        await asyncio.sleep(15)


def start():
    """Idempotent. Called once from FastAPI lifespan startup."""
    global _scheduler, _worker_task
    if _scheduler:
        return

    sched = AsyncIOScheduler()

    # End-of-day close — 23:00 every day.
    sched.add_job(_enqueue, CronTrigger(hour=23, minute=0),
                  args=["daily_close", 1], id="daily_close",
                  replace_existing=True, max_instances=1)
    # Expiring lots check — 06:00 every day.
    sched.add_job(_enqueue, CronTrigger(hour=6, minute=0),
                  args=["expiring_lots", 30], id="expiring_lots",
                  replace_existing=True, max_instances=1)
    # Weekly summaries — Monday 06:00.
    sched.add_job(_enqueue, CronTrigger(day_of_week="mon", hour=6, minute=10),
                  args=["weekly_sales", 7], id="weekly_sales",
                  replace_existing=True, max_instances=1)
    sched.add_job(_enqueue, CronTrigger(day_of_week="mon", hour=6, minute=15),
                  args=["reorder", 7], id="reorder",
                  replace_existing=True, max_instances=1)
    sched.add_job(_enqueue, CronTrigger(day_of_week="mon", hour=6, minute=20),
                  args=["vendor_spend", 7], id="vendor_spend",
                  replace_existing=True, max_instances=1)

    sched.start()
    _scheduler = sched

    loop = asyncio.get_event_loop()
    _worker_task = loop.create_task(_worker_loop())
    log.info("scheduler started")


def stop():
    global _scheduler, _worker_task
    if _scheduler:
        _scheduler.shutdown(wait=False)
        _scheduler = None
    if _worker_task:
        _worker_task.cancel()
        _worker_task = None
    log.info("scheduler stopped")
