import { useEffect, useRef, useState } from 'react';
import { Bot, Send, X, Sparkles, Wrench, AlertTriangle } from 'lucide-react';
import { useAuthStore } from '@/store/auth';
import { useUIStore } from '@/store/ui';
import { Spinner } from './ui/Spinner';
import { PulseRings } from './effects/Effects';

// Fallback to relative path — Vite proxy in dev (`/ai` → :8001) and same-origin in prod both work.
const AI_URL = import.meta.env.VITE_AI_URL || '';

interface Msg { role: 'user' | 'assistant' | 'tool'; text: string; }

const SUGGESTIONS = [
  'تحقق من المخزون',
  'اقترح عروض ترويجية',
  'تقرير مبيعات اليوم',
  'أكثر المنتجات مبيعاً',
];

/**
 * Floating chat panel for the local AI agent. Toggled exclusively from the
 * sidebar pill ("الوكيل الذكي") — there is no second floating launcher,
 * so the user only sees one entry point.
 *
 * Positioned at the bottom-LEFT in RTL (above the FAB) so it doesn't
 * overlap the sidebar's bottom area.
 */
export function AIChat() {
  const open = useUIStore((s) => s.aiChatOpen);
  const setOpen = useUIStore((s) => s.setAIChatOpen);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const [healthError, setHealthError] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([
    { role: 'assistant', text: 'مرحباً! أنا مساعدك الذكي لـ Block 🛒 كيف يمكنني مساعدتك اليوم؟' },
  ]);
  const [sessionId, setSessionId] = useState<number | null>(null);
  const token = useAuthStore((s) => s.accessToken);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, open]);

  // Probe the AI service whenever the panel opens. If Ollama isn't running
  // or the model isn't pulled, surface that *before* the user types — the
  // raw network error is opaque.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch(`${AI_URL}/ai/health`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r)))
      .then((data) => {
        if (cancelled) return;
        if (!data.ok) {
          setHealthError('خدمة Ollama غير متصلة. شغّل تطبيق Ollama ثم حاول مرة أخرى.');
        } else if (!data.model_present) {
          setHealthError(`النموذج ${data.model || 'gemma4:e4b'} غير مثبت. شغّل: ollama pull ${data.model || 'gemma4:e4b'}`);
        } else {
          setHealthError(null);
        }
      })
      .catch(() => { if (!cancelled) setHealthError('تعذر الاتصال بخدمة المساعد الذكي على المنفذ 8001.'); });
    return () => { cancelled = true; };
  }, [open]);

  async function send(text: string) {
    if (!text.trim() || busy) return;
    setMsgs((m) => [...m, { role: 'user', text }]);
    setDraft('');
    setBusy(true);

    try {
      const res = await fetch(`${AI_URL}/ai/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ session_id: sessionId, message: text }),
      });
      if (!res.ok || !res.body) throw new Error(await res.text());
      if (res.headers.get('x-session-id')) {
        setSessionId(Number(res.headers.get('x-session-id')));
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let assistant = '';
      setMsgs((m) => [...m, { role: 'assistant', text: '' }]);

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const ln of lines) {
          if (!ln.startsWith('data:')) continue;
          const data = ln.slice(5).trim();
          if (data === '[DONE]') continue;
          try {
            const obj = JSON.parse(data);
            if (obj.delta) {
              assistant += obj.delta;
              setMsgs((m) => {
                const copy = [...m];
                copy[copy.length - 1] = { role: 'assistant', text: assistant };
                return copy;
              });
            } else if (obj.tool) {
              setMsgs((m) => [...m, { role: 'tool', text: obj.tool }, { role: 'assistant', text: '' }]);
              assistant = '';
            } else if (obj.error) {
              // Surface model/Ollama errors in-place so the user knows what broke.
              assistant = `⚠️ ${obj.error}`;
              setMsgs((m) => {
                const copy = [...m];
                copy[copy.length - 1] = { role: 'assistant', text: assistant };
                return copy;
              });
            }
          } catch { /* mid-stream JSON parse — ignore */ }
        }
      }
    } catch {
      setMsgs((m) => [
        ...m,
        { role: 'assistant', text: 'عذراً، حدث خطأ أثناء الاتصال. تأكد من تشغيل Ollama وتثبيت النموذج المطلوب.' },
      ]);
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed bottom-24 inset-inline-end-5 w-[380px] max-w-[calc(100vw-2.5rem)] h-[540px] max-h-[calc(100vh-9rem)] z-40 flex flex-col rounded-[22px] overflow-hidden"
      style={{
        background: 'var(--card)',
        border: '1px solid var(--border)',
        boxShadow: '0 16px 48px rgba(29, 32, 29, 0.18)',
        animation: 'fadeScaleIn 0.18s ease',
      }}
    >
      {/* Chalkboard header */}
      <div
        className="px-4 py-3 flex items-center gap-2.5 shrink-0"
        style={{ background: 'var(--pine)' }}
      >
        <div
          className="w-9 h-9 rounded-xl grid place-items-center shrink-0"
          style={{ background: 'rgba(255,255,255,0.15)' }}
        >
          <Bot size={18} className="text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[13.5px] font-bold text-white flex items-center gap-1.5">
            المساعد الذكي
            <Sparkles size={11} className="text-white/80" />
          </div>
          <div className="text-[10.5px] text-white/75 flex items-center gap-1.5 mt-0.5">
            <PulseRings color="rgba(255,255,255,0.85)" size={6} />
            يعمل محلياً · بدون إنترنت
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="grid place-items-center w-7 h-7 rounded-lg text-white/90 hover:bg-white/15 transition-colors shrink-0"
          aria-label="إغلاق"
        >
          <X size={15} />
        </button>
      </div>

      {/* Health error banner */}
      {healthError && (
        <div
          className="flex items-start gap-2 px-3.5 py-2 text-[11.5px] border-b shrink-0 leading-snug"
          style={{
            background: 'rgba(245,158,11,0.10)',
            borderColor: 'rgba(245,158,11,0.35)',
            color: 'var(--yellow)',
          }}
        >
          <AlertTriangle size={13} className="shrink-0 mt-0.5" />
          <span>{healthError}</span>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2">
        {msgs.map((m, i) => {
          if (m.role === 'tool') {
            return (
              <div
                key={i}
                className="self-center text-[10.5px] text-[var(--text3)] flex items-center gap-1.5 px-2"
              >
                <Wrench size={11} />
                {m.text}
              </div>
            );
          }
          const isUser = m.role === 'user';
          const isEmptyStreaming = !m.text && busy && i === msgs.length - 1;
          return (
            <div
              key={i}
              className={`max-w-[85%] text-[13px] px-3.5 py-2.5 leading-relaxed ${
                isUser
                  ? 'self-end font-medium rounded-2xl rounded-bl-sm'
                  : 'self-start bg-[var(--card-2)] border border-[var(--border-2)] rounded-2xl rounded-br-sm'
              }`}
              style={isUser ? { background: 'var(--brand)', color: 'var(--pine)' } : undefined}
            >
              {isEmptyStreaming ? (
                <span className="inline-flex gap-1 items-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent2)]" style={{ animation: 'pulse-soft 1s infinite' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent2)]" style={{ animation: 'pulse-soft 1s infinite 0.2s' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent2)]" style={{ animation: 'pulse-soft 1s infinite 0.4s' }} />
                </span>
              ) : (
                m.text
              )}
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Suggestions */}
      <div className="px-3 py-2 border-t border-[var(--border-2)] flex flex-wrap gap-1.5 shrink-0">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => send(s)}
            disabled={busy}
            className="text-[11px] px-2.5 py-1 rounded-lg bg-[var(--card-2)] border border-[var(--border-strong)] hover:bg-[var(--brand-tint)] hover:border-[var(--brand-2)] hover:text-[var(--brand-deep)] transition-colors disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>

      {/* Input */}
      <div className="p-3 flex gap-2 border-t border-[var(--border-2)] shrink-0">
        <input
          className="input flex-1 !py-2"
          placeholder="اكتب رسالتك..."
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send(draft)}
          disabled={busy}
        />
        <button
          type="button"
          onClick={() => send(draft)}
          disabled={busy || !draft}
          className="btn-primary !py-2 !px-3.5 disabled:opacity-50"
          aria-label="إرسال"
        >
          {busy ? <Spinner size={16} /> : <Send size={16} />}
        </button>
      </div>
    </div>
  );
}
