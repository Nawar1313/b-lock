import { useEffect, useRef, useState } from 'react';

/**
 * The big seven-segment-style total readout. Animates from 0 → `value`
 * over `duration` ms using rAF, formats with leading zeros + decimals,
 * and glows in `color`. Pad with leading zeros to keep the readout a
 * fixed width — that's what makes it look like an actual register.
 */
export function RegisterDisplay({
  value,
  decimals = 2,
  pad = 6,
  duration = 1400,
  color = 'var(--cash-red)',
  size = 80,
  suffix = '',
}: {
  value: number;
  decimals?: number;
  /** Total digits BEFORE the decimal point (used for leading zeros). */
  pad?: number;
  duration?: number;
  color?: string;
  size?: number;
  suffix?: string;
}) {
  const [shown, setShown] = useState(0);
  const raf = useRef<number>(0);
  const start = useRef<number>(0);

  useEffect(() => {
    cancelAnimationFrame(raf.current);
    setShown(0);
    start.current = 0;
    const tick = (ts: number) => {
      if (!start.current) start.current = ts;
      const p = Math.min((ts - start.current) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(eased * value);
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [value, duration]);

  // Build the display string with leading zeros so the layout doesn't shift.
  const intPart = Math.floor(shown);
  const fracPart = decimals > 0
    ? '.' + (shown - intPart).toFixed(decimals).slice(2)
    : '';
  const intStr = intPart.toString().padStart(pad, '0');

  // Render each character separately so the unlit-vs-lit ones get different
  // opacity — sells the "LCD" illusion (faint ghosts of inactive zeros).
  const padBoundary = intStr.length - intPart.toString().length;
  const chars = (intStr + fracPart).split('');

  return (
    <span
      className="seven-seg"
      style={{
        fontSize: size,
        color,
        lineHeight: 1,
        display: 'inline-flex',
        alignItems: 'baseline',
        gap: 0,
      }}
    >
      {chars.map((c, i) => {
        // Leading-zero positions (padding) are dimmer than active digits.
        const isLeadingPad = i < padBoundary && c === '0' && intPart > 0;
        return (
          <span
            key={i}
            style={{
              opacity: isLeadingPad ? 0.18 : 1,
              padding: '0 0.04em',
            }}
          >
            {c}
          </span>
        );
      })}
      {suffix && (
        <span
          style={{
            fontSize: size * 0.32,
            opacity: 0.7,
            marginInlineStart: '0.4em',
            letterSpacing: '0.16em',
          }}
        >
          {suffix}
        </span>
      )}
    </span>
  );
}
