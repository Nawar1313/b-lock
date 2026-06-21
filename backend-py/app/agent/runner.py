"""Agent loop using OpenAI-style native tool-calling.

Each hop is one non-streaming `chat_once` call. If the model returns
`tool_calls`, we run them, append a `role: tool` result message for each
(referenced by `tool_call_id`), and loop. When the model returns plain
`content` instead, that's the final answer — yielded to the SSE stream
and we exit.

The provider behind `chat_once` is chosen by AI_PROVIDER in .env. Gemini's
OpenAI-compat endpoint and Ollama's native tools API both speak this
shape, so the loop is provider-agnostic.
"""
from __future__ import annotations
import json
import re
from typing import AsyncIterator

import httpx

from app.agent.llm import chat_once
from app.agent.prompts import system_prompt_for
from app.agent.router import route as route_question, format_answer
from app.agent.tools import TOOLS, TOOL_SCHEMAS
from app.config import settings

MAX_TOOL_HOPS = 4

# Matches references like `get_daily_close` or `suggest_promotion` in prose.
# Used to detect when a small model "talks about" a tool without calling it.
_TOOL_MENTION_RX = re.compile(r"\b(get_[a-z_]+|suggest_promotion)\b")


def _humanize_llm_error(body: str) -> str:
    # Provider error bodies are JSON-ish; pull out whatever the API put in `error`.
    try:
        parsed = json.loads(body) or {}
        err = parsed.get("error", parsed)
        msg = err.get("message", "") if isinstance(err, dict) else str(err)
    except Exception:
        msg = body
    low = msg.lower()

    if settings.ai_provider == "gemini":
        if "api key" in low or "api_key" in low or "unauthenticated" in low or "permission" in low:
            return "مفتاح Gemini API غير صحيح أو غير مضبوط. تحقق من GEMINI_API_KEY في .env."
        if "quota" in low or "resource_exhausted" in low or "rate" in low:
            return "تم تجاوز حصة Gemini المجانية. انتظر دقيقة أو غيّر النموذج/المفتاح."
        if "model" in low and ("not found" in low or "does not exist" in low):
            return f"نموذج Gemini غير موجود ({settings.gemini_model}). راجع GEMINI_MODEL في .env."
        if "connection" in low or "timeout" in low or "timed out" in low:
            return "تعذّر الاتصال بـ Gemini API. تحقق من الإنترنت."
        return msg or "خطأ غير معروف من Gemini."

    # ollama
    if "more system memory" in low:
        return f"الذاكرة الحرة في الجهاز غير كافية لتحميل النموذج. {msg}"
    if "model" in low and "not found" in low:
        return f"النموذج غير مثبت في Ollama. {msg}"
    if "does not support tools" in low:
        return (
            "النموذج الحالي لا يدعم استدعاء الأدوات. "
            "غيّر OLLAMA_MODEL في .env إلى نموذج يدعم tools مثل qwen2.5:3b."
        )
    if "connection" in low or "refused" in low:
        return "تعذّر الاتصال بخدمة Ollama. هل التطبيق يعمل؟"
    return msg or "خطأ غير معروف من النموذج."


def _coerce_args(raw) -> dict:
    """Ollama returns tool arguments either as a dict (newer builds) or a
    JSON string (older builds). Normalize to dict."""
    if isinstance(raw, dict):
        return raw
    if isinstance(raw, str):
        try:
            v = json.loads(raw)
            return v if isinstance(v, dict) else {}
        except json.JSONDecodeError:
            return {}
    return {}


async def _run_tool(name: str, args: dict) -> object:
    fn, _ = TOOLS[name]
    try:
        return await fn(**args)
    except TypeError:
        # Model passed unexpected kwargs — drop them.
        return await fn()
    except Exception as e:
        return {"error": str(e)}


async def run(user_message: str, history: list[dict]) -> AsyncIterator[dict]:
    """Yields {delta|tool|final|error} events for the SSE stream.

    Strategy:
      1. Try deterministic keyword routing. Small local models are
         unreliable at picking tools, so for recognized question patterns
         we skip tool selection entirely — run the tool directly, then
         ask the model only to write Arabic prose from the result.
      2. If routing didn't match, fall back to the model's own tool_calls.
         Less reliable, but covers questions we didn't anticipate.
    """
    # ── Path 1: deterministic route ──
    # Skip the model entirely. Small local models are too unreliable at
    # both tool selection and prose generation to be in the critical path.
    # We pick the tool by keyword, run it directly, and format the answer
    # from a template. Predictable, correct, instant.
    routed = route_question(user_message)
    # Debug: write what we got and what route returned to a file
    try:
        with open("C:/Users/Lenovo/Desktop/b-lock/_router_debug.log", "a", encoding="utf-8") as _f:
            _f.write(f"msg={user_message!r}  bytes={user_message.encode('utf-8').hex()[:60]}  routed={routed!r}\n")
    except Exception:
        pass
    if routed is not None:
        tool_name, args = routed
        yield {"tool": tool_name}
        result = await _run_tool(tool_name, args)
        answer = format_answer(tool_name, result, args)
        yield {"delta": answer}
        yield {"final": answer}
        return

    # ── Path 2: model-driven tool calling (fallback) ──
    messages: list[dict] = [
        {"role": "system", "content": system_prompt_for(user_message)},
    ]
    messages.extend(history)
    messages.append({"role": "user", "content": user_message})

    # Loop detection: if the model picks the same (name, args) twice we
    # treat it as a final-answer trigger using whatever data we already have.
    seen_calls: set[tuple[str, str]] = set()
    # One-shot retry budget for the "model talks about a tool instead of
    # calling it" failure mode. Small models do this surprisingly often.
    nudges_used = 0

    for hop in range(MAX_TOOL_HOPS):
        try:
            msg = await chat_once(messages, tools=TOOL_SCHEMAS)
        except httpx.HTTPStatusError as e:
            yield {"error": _humanize_llm_error(str(e))}
            return
        except httpx.ConnectError:
            if settings.ai_provider == "gemini":
                yield {"error": "تعذّر الاتصال بـ Gemini API. تحقق من الإنترنت."}
            else:
                yield {"error": "تعذّر الاتصال بـ Ollama على المنفذ 11434. هل التطبيق يعمل؟"}
            return
        except Exception as e:
            detail = f"{type(e).__name__}: {e}" if str(e) else type(e).__name__
            yield {"error": f"خطأ في تشغيل النموذج: {detail}"}
            return

        tool_calls = msg.get("tool_calls") or []
        content = (msg.get("content") or "").strip()

        if not tool_calls:
            # "Talks about a tool but doesn't call it" — common 3B-model bug.
            # If the model namedropped a tool name in its prose, give it
            # exactly one nudge to actually invoke it, then loop.
            mention = _TOOL_MENTION_RX.search(content)
            if mention and nudges_used < 1 and mention.group(1) in TOOLS:
                nudges_used += 1
                messages.append({"role": "assistant", "content": content})
                messages.append({
                    "role": "user",
                    "content": (
                        f"استدعِ الأداة {mention.group(1)} الآن عبر tool_calls. "
                        "لا تشرح ولا تكتب نصاً — فقط الاستدعاء."
                    ),
                })
                continue

            # Strip a stray <tool> fragment defensively (some models trained
            # on mixed protocols leak the old tag format).
            if "<tool>" in content:
                content = content.split("<tool>")[0].strip()
            if content:
                yield {"delta": content}
                yield {"final": content}
            else:
                fallback = "لم أتمكن من الحصول على إجابة. حاول إعادة صياغة السؤال."
                yield {"delta": fallback}
                yield {"final": fallback}
            return

        # Record this assistant turn so the next hop sees the tool calls.
        messages.append({
            "role": "assistant",
            "content": content,
            "tool_calls": tool_calls,
        })

        force_finalize = False
        for tc in tool_calls:
            fn_block = tc.get("function") or {}
            name = fn_block.get("name") or ""
            args = _coerce_args(fn_block.get("arguments"))
            # Gemini's OpenAI-compat requires tool_call_id on each tool result;
            # Ollama tolerates its absence but doesn't complain when it's there.
            tc_id = tc.get("id") or ""

            if name not in TOOLS:
                result: object = {"error": f"unknown tool: {name}"}
                yield {"tool": name or "unknown"}
            else:
                key = (name, json.dumps(args, sort_keys=True, ensure_ascii=False))
                if key in seen_calls:
                    force_finalize = True
                seen_calls.add(key)
                yield {"tool": name}
                result = await _run_tool(name, args)

            messages.append({
                "role": "tool",
                "tool_call_id": tc_id,
                "content": json.dumps(result, ensure_ascii=False),
            })

        if force_finalize:
            # The model is repeating itself — push a no-tools final pass.
            messages.append({
                "role": "user",
                "content": (
                    "بناءً على نتائج الأدوات أعلاه، اكتب الإجابة النهائية للمستخدم "
                    "بالعربية الآن. لا تستدعِ أي أدوات إضافية."
                ),
            })
            try:
                final_msg = await chat_once(messages, tools=None)
            except Exception as e:
                detail = f"{type(e).__name__}: {e}" if str(e) else type(e).__name__
                yield {"error": f"خطأ في تشغيل النموذج: {detail}"}
                return
            final_text = (final_msg.get("content") or "").strip()
            if not final_text:
                final_text = "تم جمع البيانات لكن لم يتمكن النموذج من صياغة إجابة نهائية."
            yield {"delta": final_text}
            yield {"final": final_text}
            return

    yield {"error": "تم الوصول للحد الأقصى لاستدعاءات الأدوات."}
