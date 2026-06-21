"""One generator function per InsightReport.kind.

Each `make_*` returns `(summary: str, body: dict)`. The `body` is the raw
tool output (what the dashboard renders as KPI chips on the InsightCard);
the `summary` is a 3-5 sentence Arabic prose recap written by Gemma.
"""
from __future__ import annotations
import json
from typing import Any, Awaitable, Callable

from app.agent import tools
from app.agent.llm import chat_stream

# ─── helpers ──────────────────────────────────────────────────────────────


async def _summarize(role_frame: str, payload: dict[str, Any]) -> str:
    """Single-shot prompt → plain Arabic summary. The role_frame guides
    tone (financial / inventory / sales). We don't expose tools here —
    the data is already gathered.
    """
    sys = f"""أنت مساعد تقارير لمتجر بقالة "Block".
{role_frame}
- اكتب ملخصاً عربياً واضحاً بـ 3 إلى 5 جمل.
- ابدأ بالاستنتاج الأهم. ثم قدّم رقماً أو رقمين داعمَين.
- اختم بتوصية عملية واحدة محددة.
- استخدم نصاً عادياً (بدون JSON أو وسوم HTML)."""

    user = f"البيانات:\n```json\n{json.dumps(payload, ensure_ascii=False, indent=2)}\n```\nاكتب الملخص الآن."

    chunks: list[str] = []
    async for d in chat_stream([
        {"role": "system", "content": sys},
        {"role": "user", "content": user},
    ]):
        chunks.append(d)
    return "".join(chunks).strip() or "لا يمكن توليد الملخص."


# ─── jobs ────────────────────────────────────────────────────────────────


async def make_daily_close() -> tuple[str, dict]:
    body = await tools.get_daily_close()
    summary = await _summarize(
        "أنت محاسب مالي. ركّز على الإيراد والتكلفة وهامش الربح.",
        body,
    )
    return summary, body


async def make_weekly_sales() -> tuple[str, dict]:
    sales = await tools.get_sales_report("week")
    top = await tools.get_top_products("week", 5)
    body = {"sales": sales, "top_products": top}
    summary = await _summarize(
        "أنت مدير مبيعات. ابرز النمو، أفضل المنتجات، وفرصة العرض القادمة.",
        body,
    )
    return summary, body


async def make_reorder() -> tuple[str, dict]:
    items = await tools.get_reorder_suggestions()
    body = {"reorder_items": items, "count": len(items)}
    if not items:
        return "كل المخزون فوق الحد الأدنى — لا حاجة لإعادة طلب الآن.", body
    summary = await _summarize(
        "أنت مدير مخزون. ركّز على ما يجب طلبه أولاً والكميات المقترحة.",
        body,
    )
    return summary, body


async def make_expiring_lots() -> tuple[str, dict]:
    body = await tools.get_expiring_lots(30)
    if body["lot_count"] == 0:
        return "لا توجد دفعات قاربت على انتهاء الصلاحية خلال الـ30 يوماً القادمة.", body
    summary = await _summarize(
        "أنت مدير مخزون. ركّز على الخسائر المحتملة من انتهاء الصلاحية وكيفية تجنبها.",
        body,
    )
    return summary, body


async def make_slow_movers() -> tuple[str, dict]:
    items = await tools.get_slow_movers(30, 60)
    body = {"slow_movers": items, "count": len(items)}
    if not items:
        return "لا توجد منتجات بطيئة الحركة بمعايير اليوم — كل شيء يدور بشكل صحي.", body
    summary = await _summarize(
        "أنت مدير مبيعات. اقترح حملات أو خصومات على هذه المنتجات.",
        body,
    )
    return summary, body


async def make_vendor_spend() -> tuple[str, dict]:
    body = await tools.get_vendor_spend("month")
    summary = await _summarize(
        "أنت محاسب مالي. ابرز الموردين الأكبر إنفاقاً وأي تركيز مخاطر.",
        body,
    )
    return summary, body


async def make_cash_flow() -> tuple[str, dict]:
    body = await tools.get_cash_flow("month")
    summary = await _summarize(
        "أنت محاسب مالي. ركّز على صافي التدفق النقدي والاتجاه.",
        body,
    )
    return summary, body


JobFn = Callable[[], Awaitable[tuple[str, dict]]]
JOB_REGISTRY: dict[str, JobFn] = {
    "daily_close":   make_daily_close,
    "weekly_sales":  make_weekly_sales,
    "reorder":       make_reorder,
    "expiring_lots": make_expiring_lots,
    "slow_movers":   make_slow_movers,
    "vendor_spend":  make_vendor_spend,
    "cash_flow":     make_cash_flow,
}
