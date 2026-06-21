"""Tools the agent can invoke. Each returns a JSON-serializable dict.

Tools read SQLite directly (read-only path) so the model gets fresh numbers
without going through the Go API. This avoids a network hop and the auth
dance, but also means we never let the model write — only read.
"""
from __future__ import annotations
from typing import Any

from sqlalchemy import text
from app.db import get_session


async def get_inventory_status() -> dict[str, Any]:
    async with get_session() as s:
        row = (await s.execute(text("""
            SELECT
              COUNT(*)                                              AS total,
              SUM(CASE WHEN status='good' THEN 1 ELSE 0 END)        AS good,
              SUM(CASE WHEN status='low'  THEN 1 ELSE 0 END)        AS low,
              SUM(CASE WHEN status='out'  THEN 1 ELSE 0 END)        AS gone
            FROM products
        """))).mappings().one()
    return {
        "total":     int(row["total"]),
        "available": int(row["good"] or 0),
        "low":       int(row["low"] or 0),
        "out":       int(row["gone"] or 0),
    }


async def get_low_stock_items(limit: int = 20) -> list[dict[str, Any]]:
    async with get_session() as s:
        rows = (await s.execute(text("""
            SELECT sku, name, category, quantity, min_qty, supplier, status
            FROM products
            WHERE status IN ('low','out')
            ORDER BY (CAST(quantity AS REAL) / NULLIF(min_qty,0)) ASC
            LIMIT :n
        """), {"n": limit})).mappings().all()
    return [dict(r) for r in rows]


async def get_top_products(period: str = "week", n: int = 5) -> list[dict[str, Any]]:
    days = {"day": 1, "week": 7, "month": 30}.get(period, 7)
    async with get_session() as s:
        rows = (await s.execute(text(f"""
            SELECT p.name, p.category, SUM(ii.qty) AS units, SUM(ii.line_total) AS revenue
            FROM invoice_items ii
            JOIN invoices i ON i.id = ii.invoice_id AND i.status != 'cancelled'
            JOIN products p ON p.id = ii.product_id
            WHERE i.issued_at >= datetime('now', '-{days} days')
            GROUP BY p.id ORDER BY revenue DESC LIMIT :n
        """), {"n": n})).mappings().all()
    return [dict(r) for r in rows]


async def get_sales_report(period: str = "week") -> dict[str, Any]:
    days = {"day": 1, "week": 7, "month": 30}.get(period, 7)
    async with get_session() as s:
        cur = (await s.execute(text(f"""
            SELECT COALESCE(SUM(revenue),0) AS revenue,
                   COALESCE(SUM(orders_count),0) AS orders,
                   COALESCE(SUM(items_sold),0) AS items
            FROM sales_daily
            WHERE date >= date('now', '-{days} days')
        """))).mappings().one()
        prev = (await s.execute(text(f"""
            SELECT COALESCE(SUM(revenue),0) AS revenue,
                   COALESCE(SUM(orders_count),0) AS orders
            FROM sales_daily
            WHERE date >= date('now', '-{days*2} days')
              AND date <  date('now', '-{days} days')
        """))).mappings().one()
    rev, prev_rev = float(cur["revenue"] or 0), float(prev["revenue"] or 0)
    growth = ((rev - prev_rev) / prev_rev * 100) if prev_rev else 0.0
    return {
        "period":         period,
        "revenue":        rev,
        "orders":         int(cur["orders"] or 0),
        "items_sold":     int(cur["items"] or 0),
        "prev_revenue":   prev_rev,
        "growth_percent": round(growth, 1),
    }


async def suggest_promotion(category: str | None = None) -> dict[str, Any]:
    """Picks under-target products in a category, suggests a discount %."""
    async with get_session() as s:
        params: dict[str, Any] = {}
        cat_clause = ""
        if category:
            cat_clause = "AND p.category = :cat"
            params["cat"] = category
        rows = (await s.execute(text(f"""
            SELECT p.id, p.name, p.category, pp.units_sold, pp.target,
                   ROUND((CAST(pp.units_sold AS REAL) / NULLIF(pp.target,0)) * 100, 0) AS attainment
            FROM product_performance pp
            JOIN products p ON p.id = pp.product_id
            WHERE pp.date = (SELECT MAX(date) FROM product_performance)
              AND pp.units_sold < pp.target {cat_clause}
            ORDER BY attainment ASC LIMIT 3
        """), params)).mappings().all()
    candidates = [dict(r) for r in rows]
    suggestions = []
    for c in candidates:
        gap = 100 - int(c["attainment"] or 0)
        # Loose heuristic: bigger gap → bigger discount, capped at 25%.
        discount = min(25, max(5, gap // 4))
        suggestions.append({
            "product":         c["name"],
            "category":        c["category"],
            "attainment_pct":  c["attainment"],
            "suggested_discount_percent": discount,
            "rationale": f"المبيعات أقل من الهدف بـ {gap}%، خصم {discount}% قد يحفز الطلب.",
        })
    return {"category": category or "all", "suggestions": suggestions}


# ─── Lot / inventory tracking ─────────────────────────────────────────────

async def get_lot_status(product_id: int | None = None) -> list[dict[str, Any]]:
    """Active lots with remaining qty and days-to-expiration. If product_id
    is omitted, returns lots across all products (capped at 50)."""
    async with get_session() as s:
        params: dict[str, Any] = {}
        where = "WHERE l.remaining_qty > 0"
        if product_id:
            where += " AND l.product_id = :pid"
            params["pid"] = product_id
        rows = (await s.execute(text(f"""
            SELECT l.id, p.name AS product, p.sku, l.remaining_qty,
                   l.unit_cost, l.expiration_date,
                   CASE WHEN l.expiration_date IS NULL THEN NULL
                        ELSE CAST(julianday(l.expiration_date) - julianday('now') AS INTEGER)
                   END AS days_to_expire
            FROM lots l JOIN products p ON p.id = l.product_id
            {where}
            ORDER BY l.expiration_date IS NULL ASC, l.expiration_date ASC
            LIMIT 50
        """), params)).mappings().all()
    return [dict(r) for r in rows]


async def get_expiring_lots(days: int = 30) -> dict[str, Any]:
    """Lots expiring within N days, with total value at risk."""
    async with get_session() as s:
        rows = (await s.execute(text(f"""
            SELECT p.name AS product, p.sku, l.remaining_qty,
                   l.unit_cost, l.expiration_date,
                   l.remaining_qty * l.unit_cost AS value_at_risk,
                   CAST(julianday(l.expiration_date) - julianday('now') AS INTEGER) AS days_to_expire
            FROM lots l JOIN products p ON p.id = l.product_id
            WHERE l.remaining_qty > 0
              AND l.expiration_date IS NOT NULL
              AND l.expiration_date <= datetime('now', '+{int(days)} days')
            ORDER BY l.expiration_date ASC
            LIMIT 25
        """))).mappings().all()
    items = [dict(r) for r in rows]
    total = sum(float(it["value_at_risk"] or 0) for it in items)
    return {"days": days, "lot_count": len(items), "total_value_at_risk": round(total, 2), "lots": items}


# ─── Financial accountant tools ───────────────────────────────────────────

async def get_gross_margin(period: str = "month") -> dict[str, Any]:
    """Revenue, COGS, gross profit, gross margin % for the period."""
    days = {"day": 1, "week": 7, "month": 30}.get(period, 30)
    async with get_session() as s:
        row = (await s.execute(text(f"""
            SELECT COALESCE(SUM(subtotal),0) AS revenue,
                   COALESCE(SUM(cogs),0) AS cogs,
                   COALESCE(SUM(gross_profit),0) AS gross_profit,
                   COALESCE(SUM(tax),0) AS tax,
                   COUNT(*) AS orders
            FROM invoices
            WHERE status != 'cancelled' AND issued_at >= datetime('now', '-{days} days')
        """))).mappings().one()
    rev = float(row["revenue"] or 0)
    gp = float(row["gross_profit"] or 0)
    gm = (gp / rev * 100) if rev else 0.0
    return {
        "period":           period,
        "revenue":          round(rev, 2),
        "cogs":             round(float(row["cogs"] or 0), 2),
        "gross_profit":     round(gp, 2),
        "gross_margin_pct": round(gm, 1),
        "tax":              round(float(row["tax"] or 0), 2),
        "orders":           int(row["orders"] or 0),
    }


async def get_vendor_spend(period: str = "month", supplier_id: int | None = None) -> dict[str, Any]:
    """Money out per supplier for the period (from posted shipments)."""
    days = {"day": 1, "week": 7, "month": 30, "quarter": 90}.get(period, 30)
    async with get_session() as s:
        params: dict[str, Any] = {}
        sup_clause = ""
        if supplier_id:
            sup_clause = "AND sh.supplier_id = :sid"
            params["sid"] = supplier_id
        rows = (await s.execute(text(f"""
            SELECT s.id AS supplier_id, s.name AS supplier,
                   COALESCE(SUM(sh.total_cost),0) AS total_cost,
                   COUNT(sh.id) AS shipments
            FROM suppliers s
            LEFT JOIN shipments sh ON sh.supplier_id = s.id
                 AND sh.received_at >= datetime('now', '-{days} days')
                 AND sh.status != 'cancelled'
                 {sup_clause}
            GROUP BY s.id ORDER BY total_cost DESC
        """), params)).mappings().all()
    items = [dict(r) for r in rows if float(r["total_cost"] or 0) > 0]
    return {"period": period, "total_spend": round(sum(float(r["total_cost"]) for r in items), 2), "by_supplier": items}


async def get_cash_flow(period: str = "month") -> dict[str, Any]:
    """Money in (sales subtotal) vs money out (shipment cost) for the period."""
    days = {"day": 1, "week": 7, "month": 30}.get(period, 30)
    async with get_session() as s:
        money_in = (await s.execute(text(f"""
            SELECT COALESCE(SUM(subtotal),0) AS v
            FROM invoices
            WHERE status != 'cancelled' AND issued_at >= datetime('now', '-{days} days')
        """))).scalar()
        money_out = (await s.execute(text(f"""
            SELECT COALESCE(SUM(total_cost),0) AS v
            FROM shipments
            WHERE status != 'cancelled' AND received_at >= datetime('now', '-{days} days')
        """))).scalar()
    cin = float(money_in or 0)
    cout = float(money_out or 0)
    return {
        "period":   period,
        "money_in": round(cin, 2),
        "money_out": round(cout, 2),
        "net":      round(cin - cout, 2),
    }


async def get_daily_close(date: str | None = None) -> dict[str, Any]:
    """End-of-day snapshot: revenue, COGS, GP, items sold, top movers, low stock count.
    `date` is YYYY-MM-DD; defaults to today.
    """
    where_d = "date(issued_at) = date('now', 'localtime')"
    params: dict[str, Any] = {}
    if date:
        where_d = "date(issued_at) = :d"
        params["d"] = date
    async with get_session() as s:
        agg = (await s.execute(text(f"""
            SELECT COALESCE(SUM(subtotal),0) AS revenue,
                   COALESCE(SUM(cogs),0) AS cogs,
                   COALESCE(SUM(gross_profit),0) AS gross_profit,
                   COUNT(*) AS orders
            FROM invoices WHERE status != 'cancelled' AND {where_d}
        """), params)).mappings().one()
        items = (await s.execute(text(f"""
            SELECT COALESCE(SUM(qty),0) AS items
            FROM invoice_items ii
            JOIN invoices i ON i.id = ii.invoice_id AND i.status != 'cancelled'
            WHERE {where_d.replace('issued_at','i.issued_at')}
        """), params)).scalar()
        top = (await s.execute(text(f"""
            SELECT p.name AS product, SUM(ii.qty) AS units, SUM(ii.line_total) AS revenue
            FROM invoice_items ii
            JOIN invoices i ON i.id = ii.invoice_id AND i.status != 'cancelled'
            JOIN products p ON p.id = ii.product_id
            WHERE {where_d.replace('issued_at','i.issued_at')}
            GROUP BY p.id ORDER BY revenue DESC LIMIT 5
        """), params)).mappings().all()
        low = (await s.execute(text("""
            SELECT COUNT(*) FROM products WHERE status IN ('low','out')
        """))).scalar()
    rev = float(agg["revenue"] or 0)
    gp = float(agg["gross_profit"] or 0)
    return {
        "date":             date or "today",
        "revenue":          round(rev, 2),
        "cogs":             round(float(agg["cogs"] or 0), 2),
        "gross_profit":     round(gp, 2),
        "gross_margin_pct": round((gp / rev * 100) if rev else 0, 1),
        "orders":           int(agg["orders"] or 0),
        "items_sold":       int(items or 0),
        "low_stock_count":  int(low or 0),
        "top_movers":       [dict(r) for r in top],
    }


# ─── Inventory manager tools ──────────────────────────────────────────────

async def get_reorder_suggestions() -> list[dict[str, Any]]:
    """Products at/below min_qty, joined with average daily sale rate from
    the last 30 days. The model can use the rate to decide order quantity.
    """
    async with get_session() as s:
        rows = (await s.execute(text("""
            SELECT p.id, p.sku, p.name, p.category, p.quantity, p.min_qty,
                   p.supplier, p.status,
                   COALESCE((
                       SELECT SUM(ii.qty)
                       FROM invoice_items ii
                       JOIN invoices i ON i.id = ii.invoice_id
                            AND i.status != 'cancelled'
                            AND i.issued_at >= datetime('now', '-30 days')
                       WHERE ii.product_id = p.id
                   ), 0) AS sold_30d
            FROM products p
            WHERE p.status IN ('low','out')
            ORDER BY (p.quantity * 1.0) / NULLIF(p.min_qty,0) ASC
            LIMIT 20
        """))).mappings().all()
    out = []
    for r in rows:
        d = dict(r)
        d["avg_daily_sale"] = round(float(d["sold_30d"]) / 30.0, 2)
        # Suggest 21 days of cover from current min_qty + sale rate.
        d["suggested_reorder_qty"] = max(d["min_qty"], int(d["avg_daily_sale"] * 21))
        out.append(d)
    return out


async def get_slow_movers(days: int = 30, min_stock_days: int = 60) -> list[dict[str, Any]]:
    """Products whose current stock would last more than `min_stock_days`
    at the recent sales rate — candidates for promotion or de-stocking.
    """
    async with get_session() as s:
        rows = (await s.execute(text(f"""
            SELECT p.id, p.sku, p.name, p.category, p.quantity, p.price,
                   COALESCE((
                       SELECT SUM(ii.qty)
                       FROM invoice_items ii
                       JOIN invoices i ON i.id = ii.invoice_id
                            AND i.status != 'cancelled'
                            AND i.issued_at >= datetime('now', '-{int(days)} days')
                       WHERE ii.product_id = p.id
                   ), 0) AS sold
            FROM products p
            WHERE p.quantity > 0
        """))).mappings().all()
    out = []
    for r in rows:
        d = dict(r)
        rate = float(d["sold"]) / max(1, days)
        if rate <= 0:
            cover = float("inf")
        else:
            cover = d["quantity"] / rate
        if cover >= min_stock_days:
            d["avg_daily_sale"] = round(rate, 2)
            d["days_of_cover"] = "∞" if cover == float("inf") else int(cover)
            d["tied_up_value"] = round(d["quantity"] * d["price"], 2)
            out.append(d)
    out.sort(key=lambda x: x["tied_up_value"], reverse=True)
    return out[:15]


# Registry consumed by runner.py
TOOLS = {
    "get_inventory_status":   (get_inventory_status,   "إجمالي عدد المنتجات وحالاتها (متوفر/منخفض/نفذ)."),
    "get_low_stock_items":    (get_low_stock_items,    "قائمة المنتجات تحت الحد الأدنى. arg: limit (int)."),
    "get_top_products":       (get_top_products,       "الأكثر مبيعاً. args: period (day|week|month), n (int)."),
    "get_sales_report":       (get_sales_report,       "ملخص مبيعات الفترة + المقارنة. arg: period."),
    "suggest_promotion":      (suggest_promotion,      "توصية عرض ترويجي. arg: category (اختياري)."),
    "get_lot_status":         (get_lot_status,         "حالة الدفعات (lots): الكمية المتبقية وأيام الصلاحية. arg: product_id (اختياري)."),
    "get_expiring_lots":      (get_expiring_lots,      "دفعات قاربت على انتهاء الصلاحية مع القيمة بالخطر. arg: days (int، افتراضي 30)."),
    "get_gross_margin":       (get_gross_margin,       "الإيرادات والتكلفة والربح الإجمالي وهامش الربح للفترة. arg: period (day|week|month)."),
    "get_vendor_spend":       (get_vendor_spend,       "إنفاق على الموردين. args: period, supplier_id (اختياري)."),
    "get_cash_flow":          (get_cash_flow,          "النقد الداخل (مبيعات) مقابل الخارج (شحنات) للفترة. arg: period."),
    "get_daily_close":        (get_daily_close,        "إقفال نهاية اليوم: إيرادات، تكلفة، ربح، أكثر بيعاً، نقص. arg: date (YYYY-MM-DD، اختياري)."),
    "get_reorder_suggestions":(get_reorder_suggestions,"منتجات تحت الحد الأدنى مع كمية مقترحة للطلب بناءً على معدل البيع."),
    "get_slow_movers":        (get_slow_movers,        "منتجات بطيئة الحركة (مخزون عالٍ + بيع منخفض). args: days, min_stock_days."),
}


# JSON-schema flavored definitions consumed by Ollama's native `tools` API.
# Built from TOOLS so descriptions stay in one place.
_PERIOD = {"type": "string", "enum": ["day", "week", "month"]}
_PERIOD_EXT = {"type": "string", "enum": ["day", "week", "month", "quarter"]}

_PARAMS = {
    "get_inventory_status":    {"type": "object", "properties": {}},
    "get_low_stock_items":     {"type": "object", "properties": {"limit": {"type": "integer", "minimum": 1, "maximum": 100}}},
    "get_top_products":        {"type": "object", "properties": {"period": _PERIOD, "n": {"type": "integer", "minimum": 1, "maximum": 20}}},
    "get_sales_report":        {"type": "object", "properties": {"period": _PERIOD}},
    "suggest_promotion":       {"type": "object", "properties": {"category": {"type": "string"}}},
    "get_lot_status":          {"type": "object", "properties": {"product_id": {"type": "integer"}}},
    "get_expiring_lots":       {"type": "object", "properties": {"days": {"type": "integer", "minimum": 1, "maximum": 365}}},
    "get_gross_margin":        {"type": "object", "properties": {"period": _PERIOD}},
    "get_vendor_spend":        {"type": "object", "properties": {"period": _PERIOD_EXT, "supplier_id": {"type": "integer"}}},
    "get_cash_flow":           {"type": "object", "properties": {"period": _PERIOD}},
    "get_daily_close":         {"type": "object", "properties": {"date": {"type": "string", "description": "YYYY-MM-DD"}}},
    "get_reorder_suggestions": {"type": "object", "properties": {}},
    "get_slow_movers":         {"type": "object", "properties": {"days": {"type": "integer"}, "min_stock_days": {"type": "integer"}}},
}

TOOL_SCHEMAS = [
    {
        "type": "function",
        "function": {
            "name": name,
            "description": desc,
            "parameters": _PARAMS.get(name, {"type": "object", "properties": {}}),
        },
    }
    for name, (_, desc) in TOOLS.items()
]
