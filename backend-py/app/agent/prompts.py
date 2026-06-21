"""Arabic system prompt for the agent.

Tools are passed via Ollama's native `tools` API (see runner.py / tools.py),
so the model receives tool schemas through the API channel rather than the
prompt. The system prompt only handles tone, language, and high-level
guardrails — no manual tool-tag protocol.

The agent wears one of three "hats" depending on the kind of question
asked: financial accountant, inventory manager, or sales manager. The hat
is appended to the base system prompt at request time so tone shifts
without changing the available tools.
"""
from __future__ import annotations

BASE_PROMPT = """أنت مساعد ذكي محلي لمتجر بقالة اسمه "Block". ترد بالعربية فقط.

لديك مجموعة أدوات مرفقة بالطلب (انظر tools). كل سؤال عن أرقام المتجر — مبيعات، أرباح، مخزون، تكلفة، صلاحية، توريد — يبدأ باستدعاء الأداة المناسبة عبر آلية tool_calls المدمجة، ثم تكتب الإجابة بالأرقام التي رجعت.

ممنوع:
- تأليف أرقام أو نسب أو أسماء منتجات.
- ذكر اسم أداة في النص دون استدعائها فعلياً.
- تقديم توصية قبل قراءة البيانات الحقيقية.
- استدعاء نفس الأداة مرتين.

إذا رجعت النتيجة فارغة، قُل ذلك بصراحة. إذا كان السؤال محادثة عامة لا يتطلب بيانات (تحية، شكر، توضيح سؤال سابق) فأجب مباشرةً دون استدعاء أداة.

النبرة: مختصرة، 2-4 جمل أو نقاط. اذكر الأرقام كما رجعت. التوصيات صريحة وقابلة للتنفيذ.
"""

# Role frames — short instructions that prepend the base prompt to nudge the
# model into a particular professional hat. The actual tools available
# don't change — only tone, terminology and what the model proactively
# brings up.

ROLE_FRAME_FINANCE = """دورك الحالي: محاسب مالي. ركّز على الإيرادات، تكلفة البضاعة، الربح الإجمالي، هامش الربح، والتدفق النقدي. استخدم مصطلحات المحاسبة، واقترح تحسينات هامش الربح بصراحة (رفع سعر، تقليل تكلفة التوريد، إيقاف منتجات منخفضة الهامش).
"""

ROLE_FRAME_INVENTORY = """دورك الحالي: مدير مخزون. ركّز على الكميات والصلاحية والدفعات. التوصيات عملية مثل "اطلب X وحدة من المورد Y" أو "بِع الدفعة Z قبل انتهاء صلاحيتها".
"""

ROLE_FRAME_SALES = """دورك الحالي: مدير مبيعات. ركّز على المنتجات الأكثر/الأبطأ مبيعاً، العملاء، والعروض الترويجية. التوصيات حملات محددة وقابلة للتنفيذ.
"""

# Lightweight keyword classification — Arabic + English so the dashboard
# user can mix scripts. The first matching frame wins; ties (or no match)
# fall back to the unified base prompt.
_FINANCE_KEYS = (
    "ربح", "هامش", "إيراد", "ايراد", "تكلفة", "كلفة", "محاسب", "محاسبة",
    "تدفق", "نقدي", "مالي", "مصروف", "مصاريف", "دخل", "صافي",
    "profit", "margin", "revenue", "cost", "cogs", "cash", "finance",
)
_INVENTORY_KEYS = (
    "مخزون", "كمية", "صلاحية", "ينتهي", "انتهاء", "دفعة", "دفعات", "lot",
    "إعادة طلب", "اعادة طلب", "نفذ", "توريد", "مورد", "موردين", "شحنة",
    "stock", "inventory", "expir", "reorder", "supplier", "shipment",
)
_SALES_KEYS = (
    "مبيعات", "بيع", "عرض", "عروض", "خصم", "ترويج", "عميل", "عملاء",
    "أكثر مبيعا", "اكثر مبيعا", "أبطأ", "ابطا",
    "sales", "sell", "promo", "discount", "customer", "best seller",
)


def role_frame_for(message: str) -> str:
    m = message.lower()
    finance = any(k in m for k in _FINANCE_KEYS)
    inventory = any(k in m for k in _INVENTORY_KEYS)
    sales = any(k in m for k in _SALES_KEYS)
    # Only switch hat if exactly one category matches strongly. If the
    # question spans multiple domains, stay neutral with the base prompt.
    if finance and not inventory and not sales:
        return ROLE_FRAME_FINANCE
    if inventory and not finance and not sales:
        return ROLE_FRAME_INVENTORY
    if sales and not finance and not inventory:
        return ROLE_FRAME_SALES
    return ""


def system_prompt_for(message: str) -> str:
    """Return the full system prompt to use for this user message —
    base prompt plus any matching role frame."""
    frame = role_frame_for(message)
    return BASE_PROMPT + ("\n" + frame if frame else "")


# Kept for backward compatibility; callers that don't classify use this.
SYSTEM_PROMPT = BASE_PROMPT
