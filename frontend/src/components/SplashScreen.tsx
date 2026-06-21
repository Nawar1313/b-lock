import { useEffect, useState } from 'react';

/**
 * Boot splash on the pine chalkboard (~1.3s): the saffron block mark
 * assembles, the Alexandria wordmark rises, a saffron line fills, done.
 *
 * The exit is deliberately CSS + setTimeout driven (not framer-motion):
 * rAF is suspended in background tabs, and the splash must never hang
 * waiting for an animation frame that won't come.
 */
export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hold = reduced ? 250 : 1300;
    const t1 = setTimeout(() => setLeaving(true), hold);
    const t2 = setTimeout(onDone, hold + 350);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [onDone]);

  return (
    <div
      className="fixed inset-0 z-[100] grid place-items-center"
      style={{
        background: 'var(--pine)',
        opacity: leaving ? 0 : 1,
        pointerEvents: leaving ? 'none' : 'auto',
        transition: 'opacity 0.35s ease',
      }}
    >
      <div className="flex flex-col items-center gap-5">
        {/* the mark assembles from its two blocks */}
        <div className="relative" style={{ width: 64, height: 64 }} aria-hidden>
          <span
            className="absolute inset-0 grid place-items-center"
            style={{
              background: 'var(--brand)',
              clipPath: 'polygon(14px 0, 100% 0, 100% 100%, 0 100%, 0 14px)',
              animation: 'splashPop 0.45s ease-out both',
            }}
          >
            <span
              style={{
                width: 27,
                height: 27,
                background: 'var(--pine)',
                clipPath: 'polygon(6px 0, 100% 0, 100% 100%, 0 100%, 0 6px)',
                animation: 'splashPop 0.4s 0.2s ease-out both',
              }}
            />
          </span>
        </div>

        <div
          className="flex flex-col items-center gap-1"
          style={{ animation: 'splashFadeUp 0.45s 0.3s ease-out both' }}
        >
          <span className="font-display font-extrabold text-[32px] leading-none" style={{ color: 'var(--cream)' }}>
            بلوك
          </span>
          <span className="font-mono text-[10px]" style={{ color: 'var(--brand)', letterSpacing: '0.4em', paddingInlineStart: '0.4em' }}>
            DUKKAN OS
          </span>
          <span className="text-[12px] mt-1" style={{ color: 'var(--cream-dim)' }}>
            دفتر دكّانك، بدقة الصندوق
          </span>
        </div>

        <div
          className="w-[150px] h-[3px] overflow-hidden"
          style={{
            background: 'rgba(244,237,220,0.15)',
            animation: 'splashFadeUp 0.3s 0.4s both',
          }}
        >
          <div
            className="h-full"
            style={{ background: 'var(--brand)', animation: 'splashBarFill 0.85s 0.4s ease-in-out both' }}
          />
        </div>
      </div>
    </div>
  );
}
