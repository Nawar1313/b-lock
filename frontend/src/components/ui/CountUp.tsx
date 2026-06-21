import { useEffect, useRef, useState } from 'react';

interface Props {
  to: number;
  /** Total animation duration in ms. Default 1500. */
  duration?: number;
  /** Decimal places. Default 0. */
  decimals?: number;
  /** Locale-aware grouping (1,234.50). Default true. */
  group?: boolean;
  /** Prefix/suffix attached to the rendered number. */
  prefix?: string;
  suffix?: string;
}

/**
 * Animated number counter. Eases-out from 0 → `to` over `duration` ms
 * using rAF for smoothness. Used on the dashboard's hero KPI for the
 * cinematic first-load effect.
 *
 * If the user navigates away and back, we re-animate from 0 — this is
 * the showy, intentional behaviour.
 */
export function CountUp({ to, duration = 1500, decimals = 0, group = true, prefix = '', suffix = '' }: Props) {
  const [val, setVal] = useState(0);
  const raf = useRef<number>(0);
  const start = useRef<number>(0);

  useEffect(() => {
    cancelAnimationFrame(raf.current);
    setVal(0);
    start.current = 0;
    const tick = (ts: number) => {
      if (!start.current) start.current = ts;
      const p = Math.min((ts - start.current) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3); // easeOutCubic
      setVal(eased * to);
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [to, duration]);

  const display = group
    ? val.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    : val.toFixed(decimals);

  return <span>{prefix}{display}{suffix}</span>;
}
