"""Deterministic question → tool router.

Small local models (qwen2.5:3b, llama3.2:3b) are unreliable at picking
the right tool from a list of 13 — they hallucinate tool names, malform
arguments, or just answer without calling anything. To make the
dashboard usable on 8GB-RAM hardware, we route common questions to the
correct tool deterministically by keyword and let the model do only what
it's good at: writing Arabic prose from a known data shape.

If `route(question)` returns None, runner.py falls back to the model's
own tool_calls (less reliable, but covers questions we didn't anticipate).
"""
from __future__ import annotations
import re
from typing import Any

# Each route is (compiled keyword pattern, tool name, default args).
# Order matters: the first match wins, so put specific patterns before
# general ones (e.g. "تقرير مبيعات اليوم" must match daily_close before
# "مبيعات" alone falls through to sales_report).
_ROUTES: list[tuple[re.Pattern, str, dict[str, Any]]] = [
    # — Daily close / today report —
    (re.compile(r"تقرير\s*(مبيعات\s*)?اليوم|إقفال\s*(اليوم|نهاية)|ملخص\s*اليوم|daily\s*close"), "get_daily_close", {}),

    # — Gross margin / profit —
    (re.compile(r"هامش\s*الربح|الربح\s*الإجمالي|كم\s*ربحنا|كم\s*أرباحنا|gross\s*margin|profit\s*margin"), "get_gross_margin", {"period": "month"}),

    # — Sales report (period-scoped) —
    (re.compile(r"مبيعات\s*الأسبوع|تقرير\s*الأسبوع|sales\s*week"), "get_sales_report", {"period": "week"}),
    (re.compile(r"مبيعات\s*الشهر|تقرير\s*الشهر|sales\s*month"), "get_sales_report", {"period": "month"}),
    (re.compile(r"ملخص\s*المبيعات|تقرير\s*المبيعات|sales\s*report"), "get_sales_report", {"period": "week"}),

    # — Top products —
    (re.compile(r"أكثر\s*(المنتجات\s*)?مبيع|الأكثر\s*مبيعا|أفضل\s*منتجات|best\s*seller|top\s*product"), "get_top_products", {"period": "week", "n": 5}),

    # — Reorder suggestions —
    (re.compile(r"ماذا\s*(أطلب|اطلب)|ما(ذا)?\s*الذي\s*أطلب|إعادة\s*طلب|اعادة\s*طلب|reorder|what\s*to\s*order"), "get_reorder_suggestions", {}),

    # — Expiring lots —
    (re.compile(r"(ينتهي|انتهاء|تنتهي)\s*(الصلاحية|قريب)|قارب(ت)?\s*(على\s*)?الانتهاء|صلاحية|expir"), "get_expiring_lots", {"days": 30}),

    # — Slow movers —
    (re.compile(r"بطيئة\s*الحركة|منتجات\s*بطيئة|الأبطأ|أبطأ\s*منتجات|slow\s*mover"), "get_slow_movers", {}),

    # — Promotion suggestions —
    (re.compile(r"اقترح\s*(عرضا|عرضاً|خصما|خصماً|عرض|خصم)|عرض\s*ترويجي|توصية\s*عرض|promotion|promo"), "suggest_promotion", {}),

    # — Lot status —
    (re.compile(r"حالة\s*الدفع(ات|ة)|الدفعات\s*النشطة|lot\s*status"), "get_lot_status", {}),

    # — Vendor spend —
    (re.compile(r"إنفاق\s*المورد|مصروف\s*الموردين|vendor\s*spend|supplier\s*spend"), "get_vendor_spend", {"period": "month"}),

    # — Cash flow —
    (re.compile(r"التدفق\s*النقدي|تدفق\s*نقدي|كاش\s*فلو|cash\s*flow"), "get_cash_flow", {"period": "month"}),

    # — Low stock items list (specific products) —
    # Must precede the general inventory_status route because "منتجات منخفضة"
    # is more specific than "كم منتج".
    (re.compile(r"منتجات\s*(منخفضة|تنخفض|قليلة|ناقصة)|نقص\s*(في\s*)?المخزون|تحت\s*الحد\s*الأدنى|low\s*stock"), "get_low_stock_items", {"limit": 20}),

    # — Inventory status (totals + status breakdown) —
    # Catches "كم منتج عندي", "حالة المخزون", "إجمالي المنتجات".
    (re.compile(r"كم\s*منتج|عدد\s*المنتجات|حالة\s*المخزون|إجمالي\s*المنتجات|إحصاء\s*المنتجات|inventory\s*status|how\s*many\s*product"), "get_inventory_status", {}),
]


def route(question: str) -> tuple[str, dict[str, Any]] | None:
    """Return (tool_name, args) for a recognized question pattern, else None."""
    q = question.strip().lower()
    for pattern, tool, args in _ROUTES:
        if pattern.search(q):
            return tool, dict(args)  # copy so callers can't mutate defaults
    return None


# ── Deterministic answer formatters ────────────────────────────────────────
# Each formatter turns a tool result into Arabic prose without going through
# the model — the model is too unreliable at this scale to be in the critical
# path. Templates trade flexibility for correctness and instant responses.

def _fmt_num(n: Any) -> str:
    """Render numbers with thousands separators; ints stay int."""
    try:
        v = float(n)
    except (TypeError, ValueError):
        return str(n)
    if v == int(v):
        return f"{int(v):,}"
    return f"{v:,.2f}"


_PERIOD_AR = {"day": "اليوم", "week": "الأسبوع", "month": "الشهر", "quarter": "الربع"}


def _bullets(items: list[str]) -> str:
    return "\n".join(f"• {x}" for x in items)


def format_answer(tool: str, result: Any, args: dict[str, Any]) -> str:
    """Convert a tool's structured result into a short Arabic answer."""
    # Error shape coming back from the tool layer.
    if isinstance(result, dict) and result.get("error"):
        return f"تعذّر جلب البيانات: {result['error']}"

    if tool == "get_inventory_status":
        r = result
        return (
            f"إجمالي المنتجات: {_fmt_num(r['total'])}.\n"
            f"• متوفر: {_fmt_num(r['available'])}\n"
            f"• منخفض: {_fmt_num(r['low'])}\n"
            f"• نفذ: {_fmt_num(r['out'])}"
        )

    if tool == "get_low_stock_items":
        if not result:
            return "لا توجد منتجات تحت الحد الأدنى حالياً."
        lines = [
            f"{r['name']} ({r['sku']}) — متبقي {_fmt_num(r['quantity'])} من حد أدنى {_fmt_num(r['min_qty'])}"
            for r in result[:8]
        ]
        more = f"\n…و{len(result) - 8} منتج آخر." if len(result) > 8 else ""
        return f"المنتجات تحت الحد الأدنى ({len(result)}):\n{_bullets(lines)}{more}"

    if tool == "get_top_products":
        if not result:
            return "لا توجد مبيعات في هذه الفترة."
        period = _PERIOD_AR.get(args.get("period", "week"), "الأسبوع")
        lines = [
            f"{r['name']} — {_fmt_num(r['units'])} وحدة، إيراد {_fmt_num(r['revenue'])}"
            for r in result
        ]
        return f"الأكثر مبيعاً خلال {period}:\n{_bullets(lines)}"

    if tool == "get_sales_report":
        r = result
        period = _PERIOD_AR.get(r.get("period", "week"), "الفترة")
        growth = r.get("growth_percent", 0)
        sign = "+" if growth >= 0 else ""
        return (
            f"مبيعات {period}: إيراد {_fmt_num(r['revenue'])}، "
            f"{_fmt_num(r['orders'])} طلب، {_fmt_num(r['items_sold'])} منتج مباع. "
            f"النمو مقارنة بالفترة السابقة: {sign}{growth}%."
        )

    if tool == "get_gross_margin":
        r = result
        period = _PERIOD_AR.get(r.get("period", "month"), "الشهر")
        return (
            f"خلال {period}: إيراد {_fmt_num(r['revenue'])}، "
            f"تكلفة {_fmt_num(r['cogs'])}، ربح إجمالي {_fmt_num(r['gross_profit'])}. "
            f"هامش الربح: {r['gross_margin_pct']}%."
        )

    if tool == "get_daily_close":
        r = result
        date = r.get("date", "اليوم")
        if r["orders"] == 0:
            return f"لا توجد مبيعات مسجلة لـ {date}. عدد المنتجات تحت الحد الأدنى: {_fmt_num(r['low_stock_count'])}."
        top = ""
        if r.get("top_movers"):
            tops = [f"{t['product']} ({_fmt_num(t['units'])} وحدة)" for t in r["top_movers"][:3]]
            top = "\nأكثر المنتجات حركة: " + "، ".join(tops) + "."
        return (
            f"إقفال {date}: إيراد {_fmt_num(r['revenue'])}، "
            f"تكلفة {_fmt_num(r['cogs'])}، ربح {_fmt_num(r['gross_profit'])} "
            f"(هامش {r['gross_margin_pct']}%). "
            f"{_fmt_num(r['orders'])} طلب، {_fmt_num(r['items_sold'])} منتج مباع. "
            f"منتجات تحت الحد الأدنى: {_fmt_num(r['low_stock_count'])}.{top}"
        )

    if tool == "get_reorder_suggestions":
        if not result:
            return "لا توجد منتجات تحتاج إعادة طلب الآن."
        lines = [
            f"{r['name']} ({r['sku']}) — اطلب {_fmt_num(r['suggested_reorder_qty'])} وحدة "
            f"(معدّل بيع {r['avg_daily_sale']}/يوم، متبقي {_fmt_num(r['quantity'])})"
            for r in result[:6]
        ]
        more = f"\n…و{len(result) - 6} منتج آخر." if len(result) > 6 else ""
        return f"توصيات إعادة الطلب:\n{_bullets(lines)}{more}"

    if tool == "get_expiring_lots":
        r = result
        if r["lot_count"] == 0:
            return f"لا توجد دفعات تنتهي خلال {r['days']} يوم."
        lines = [
            f"{lot['product']} — {_fmt_num(lot['remaining_qty'])} وحدة، تنتهي خلال {lot['days_to_expire']} يوم"
            for lot in r["lots"][:6]
        ]
        more = f"\n…و{r['lot_count'] - 6} دفعة أخرى." if r["lot_count"] > 6 else ""
        return (
            f"{_fmt_num(r['lot_count'])} دفعة تنتهي خلال {r['days']} يوم. "
            f"قيمة المخزون بالخطر: {_fmt_num(r['total_value_at_risk'])}.\n{_bullets(lines)}{more}"
        )

    if tool == "get_slow_movers":
        if not result:
            return "لا توجد منتجات بطيئة الحركة وفق المعايير الحالية."
        lines = [
            f"{r['name']} — متبقي {_fmt_num(r['quantity'])}، يكفي {r['days_of_cover']} يوم "
            f"(قيمة مجمّدة {_fmt_num(r['tied_up_value'])})"
            for r in result[:6]
        ]
        more = f"\n…و{len(result) - 6} منتج آخر." if len(result) > 6 else ""
        return f"منتجات بطيئة الحركة:\n{_bullets(lines)}{more}"

    if tool == "get_lot_status":
        if not result:
            return "لا توجد دفعات نشطة حالياً."
        lines = [
            f"{r['product']} ({r['sku']}) — {_fmt_num(r['remaining_qty'])} وحدة"
            + (f"، تنتهي خلال {r['days_to_expire']} يوم" if r.get("days_to_expire") is not None else "")
            for r in result[:8]
        ]
        more = f"\n…و{len(result) - 8} دفعة أخرى." if len(result) > 8 else ""
        return f"الدفعات النشطة ({len(result)}):\n{_bullets(lines)}{more}"

    if tool == "get_vendor_spend":
        r = result
        period = _PERIOD_AR.get(r.get("period", "month"), "الشهر")
        if not r.get("by_supplier"):
            return f"لا يوجد إنفاق على الموردين خلال {period}."
        lines = [
            f"{s['supplier']} — {_fmt_num(s['total_cost'])} ({_fmt_num(s['shipments'])} شحنة)"
            for s in r["by_supplier"][:5]
        ]
        return (
            f"إنفاق الموردين خلال {period}: إجمالي {_fmt_num(r['total_spend'])}.\n{_bullets(lines)}"
        )

    if tool == "get_cash_flow":
        r = result
        period = _PERIOD_AR.get(r.get("period", "month"), "الشهر")
        sign = "+" if r["net"] >= 0 else ""
        return (
            f"التدفق النقدي ({period}): داخل {_fmt_num(r['money_in'])}، "
            f"خارج {_fmt_num(r['money_out'])}، صافي {sign}{_fmt_num(r['net'])}."
        )

    if tool == "suggest_promotion":
        r = result
        if not r.get("suggestions"):
            return "لا توجد منتجات تستدعي عرضاً ترويجياً وفق الأداء الحالي."
        lines = [
            f"{s['product']} — خصم {s['suggested_discount_percent']}% "
            f"(الأداء {s['attainment_pct']}% من الهدف)"
            for s in r["suggestions"]
        ]
        return f"اقتراحات عروض ترويجية:\n{_bullets(lines)}"

    # Unknown tool — last-resort dump.
    return f"بيانات {tool}:\n{result}"
