import type { LucideIcon } from 'lucide-react';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { CountUp } from '@/components/ui/CountUp';

interface Props {
  icon: LucideIcon;
  label: string;
  value: number;
  /** Visual formatting of the value. */
  format?: 'number' | 'money' | 'percent';
  /** Override decimal places (defaults: money 2, percent 1, number 0). */
  decimals?: number;
  /** Accent hex/var for the tile. */
  color: string;
  /** Percentage change vs the previous period — renders an arrow pill. */
  trend?: number;
  /** Small muted line under the label. */
  hint?: string;
  /** Entrance stagger delay in ms. */
  delay?: number;
}

/**
 * The one KPI tile used across every page. Calm glass surface, a single
 * soft glow in the page hue, an animated count-up value, and an optional
 * trend pill — consistent everywhere, no effect noise.
 */
export function StatCard({
  icon: Icon, label, value, format = 'number', decimals, color, trend, hint, delay = 0,
}: Props) {
  const dec = decimals ?? (format === 'money' ? 2 : format === 'percent' ? 1 : 0);
  const up = (trend ?? 0) >= 0;

  return (
    <div className="stat-card" style={{ ['--tone' as string]: color, animationDelay: `${delay}ms` }}>
      <span className="stat-glow" aria-hidden />
      <div className="relative flex items-center justify-between mb-3.5">
        <span className="stat-icon"><Icon size={17} /></span>
        {trend !== undefined && trend !== 0 && Number.isFinite(trend) && (
          <span className="stat-trend" data-up={up}>
            {up ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
            {Math.abs(trend).toFixed(0)}%
          </span>
        )}
      </div>
      <div className="stat-value" dir="ltr">
        <CountUp to={value} duration={1100} decimals={dec} />
        {format === 'percent' && <span className="stat-suffix">%</span>}
        {format === 'money' && <span className="stat-suffix font-ar">ر.س</span>}
      </div>
      <div className="stat-label">{label}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}
