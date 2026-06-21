import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, ChevronLeft, X } from 'lucide-react';

const KEY = 'block-tour-done';

interface Step {
  /** CSS selector to spotlight. */
  selector: string;
  title: string;
  body: string;
}

const STEPS: Step[] = [
  {
    selector: '[data-tour="palette"]',
    title: 'بحث سريع وأوامر',
    body: 'اضغط Ctrl + K في أي وقت لفتح لوحة الأوامر — تنقّل، ابحث منتجاً أو فاتورة، شغّل إجراءات سريعة كلها من نفس المكان.',
  },
  {
    selector: '[data-tour="ai"]',
    title: 'الوكيل الذكي',
    body: 'مساعد محلي يعمل بدون إنترنت. اسأله عن المخزون، اطلب اقتراح عرض، أو احصل على تقرير مبيعات فوري.',
  },
  {
    selector: '[data-tour="fab"]',
    title: 'إجراء سريع',
    body: 'الزر العائم يعطيك أهم إجراءات الصفحة بضغطة واحدة — فاتورة جديدة، إضافة منتج، إنشاء عرض.',
  },
];

/**
 * One-time onboarding tour. Renders a backdrop with a transparent
 * "hole" punched out around the highlighted element, plus a small card
 * pointing at it with a description. Shown once per browser; user can
 * dismiss at any step.
 */
export function SpotlightTour() {
  const [step, setStep] = useState<number>(-1);
  const [rect, setRect] = useState<DOMRect | null>(null);

  // Boot the tour 1.5s after mount so the page has time to settle.
  useEffect(() => {
    if (localStorage.getItem(KEY) === '1') return;
    const t = setTimeout(() => setStep(0), 1500);
    return () => clearTimeout(t);
  }, []);

  // Stable callbacks — defined first so the effects below can reference
  // them without stale-closure issues.
  const finish = useCallback(() => {
    localStorage.setItem(KEY, '1');
    setStep(-1);
  }, []);

  const advance = useCallback(() => {
    setStep((s) => {
      const next = s + 1;
      if (next >= STEPS.length) {
        localStorage.setItem(KEY, '1');
        return -1;
      }
      return next;
    });
  }, []);

  // Recompute the spotlight rect whenever the step changes. Also poll
  // briefly because some targets (e.g. FAB) mount asynchronously after
  // a route transition. If we still can't find the target after ~2.5s,
  // skip the step automatically so the tour never deadlocks.
  useEffect(() => {
    if (step < 0) return;
    const sel = STEPS[step].selector;
    const update = () => {
      const target = document.querySelector(sel);
      if (target) {
        setRect(target.getBoundingClientRect());
        return true;
      }
      setRect(null);
      return false;
    };
    let interval: number | undefined;
    let skip: number | undefined;
    if (!update()) {
      let tries = 0;
      interval = window.setInterval(() => {
        tries++;
        if (update() || tries >= 10) {
          if (interval) window.clearInterval(interval);
          interval = undefined;
        }
      }, 250);
      skip = window.setTimeout(() => {
        if (!document.querySelector(sel)) advance();
      }, 2700);
    }
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      if (interval) window.clearInterval(interval);
      if (skip) window.clearTimeout(skip);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [step, advance]);

  // Auto-advance on click of the highlighted target + dismiss on Escape.
  // We attach the click listener in CAPTURE phase so we observe even
  // clicks that other components stop-propagation on.
  useEffect(() => {
    if (step < 0) return;
    const sel = STEPS[step].selector;
    const onClick = (e: MouseEvent) => {
      const t = document.querySelector(sel);
      if (!t) return;
      if (t === e.target || t.contains(e.target as Node)) {
        // Brief delay so the user sees their click register on the
        // element before the tour shifts away.
        setTimeout(advance, 260);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
    };
    window.addEventListener('click', onClick, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [step, advance, finish]);

  if (step < 0) return null;
  const current = STEPS[step];

  // Place the card below the highlighted element, or above if it's
  // already near the bottom of the viewport.
  let cardTop = 0;
  let cardLeft = 0;
  if (rect) {
    const placeBelow = rect.bottom + 220 < window.innerHeight;
    cardTop = placeBelow ? rect.bottom + 14 : rect.top - 220;
    cardLeft = Math.min(Math.max(rect.left + rect.width / 2 - 170, 16), window.innerWidth - 356);
  }

  // The whole layer is pointer-events:none so clicks fall through to the
  // highlighted element underneath — that's the point of a tour, the
  // user should be able to actually click the thing being shown. Only
  // the tooltip card re-enables pointer events so its own buttons work.
  return createPortal(
    <div className="fixed inset-0 z-[55] pointer-events-none" style={{ animation: 'fadeScaleIn 0.2s ease' }}>
      <svg className="absolute inset-0 w-full h-full pointer-events-none">
        <defs>
          <mask id="tour-hole">
            <rect width="100%" height="100%" fill="white" />
            {rect && (
              <rect
                x={rect.left - 8}
                y={rect.top - 8}
                width={rect.width + 16}
                height={rect.height + 16}
                rx="14"
                ry="14"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgba(29,32,29,0.45)" mask="url(#tour-hole)" />
      </svg>

      {rect && (
        <span
          className="absolute pointer-events-none"
          style={{
            left: rect.left - 8,
            top: rect.top - 8,
            width: rect.width + 16,
            height: rect.height + 16,
            borderRadius: 14,
            boxShadow: '0 0 0 2px var(--brand)',
            animation: 'glowBeat 2.4s ease infinite',
          }}
        />
      )}

      {rect && (
        <div
          className="absolute card3d p-5 w-[340px] pointer-events-auto"
          style={{
            top: cardTop,
            left: cardLeft,
            background: 'var(--card)',
            boxShadow: '0 16px 48px rgba(29, 32, 29, 0.20)',
            animation: 'fadeScaleIn 0.18s ease',
          }}
        >
          <div className="flex items-start gap-3 mb-2">
            <div
              className="w-9 h-9 rounded-xl grid place-items-center shrink-0"
              style={{ background: 'var(--brand)' }}
            >
              <Sparkles size={16} className="text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-bold mb-0.5">{current.title}</div>
              <div className="text-[10.5px] text-[var(--text3)]">
                خطوة {step + 1} من {STEPS.length}
              </div>
            </div>
            <button type="button" onClick={finish} className="icon-btn" aria-label="تخطي">
              <X size={13} />
            </button>
          </div>
          <p className="text-[12.5px] text-[var(--text2)] leading-relaxed mb-4">{current.body}</p>
          <div className="flex justify-between items-center">
            <button type="button" onClick={finish} className="text-[11px] text-[var(--text3)] hover:text-[var(--text2)]">
              تخطي الجولة
            </button>
            <button
              type="button"
              onClick={advance}
              className="btn-primary !py-1.5 !text-[12px]"
            >
              {step + 1 < STEPS.length ? 'التالي' : 'تم'}
              <ChevronLeft size={13} />
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
