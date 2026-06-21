import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { PageTheme } from '@/utils/theme';

interface Props {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  theme: PageTheme;
  /** Action area on the leading side (left in RTL) — usually the primary CTA. */
  actions?: ReactNode;
}

/**
 * Page identity strip — Dukkān style: a notched solid tile in the page
 * hue (the price-tag cut), the title in Alexandria, and a ◼ tick on the
 * hairline underneath. Typographic, flat, unmistakably ours.
 */
export function PageHeader({ icon: Icon, title, subtitle, theme, actions }: Props) {
  return (
    <div className="relative">
      <div className="flex items-center gap-3.5 pb-4 flex-wrap">
        <div
          className="w-11 h-11 shrink-0 grid place-items-center"
          style={{
            background: theme.color,
            color: '#ffffff',
            clipPath: 'polygon(11px 0, 100% 0, 100% 100%, 0 100%, 0 11px)',
          }}
        >
          <Icon size={19} strokeWidth={2} />
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-[21px] font-bold leading-tight text-[var(--text1)]">{title}</h1>
          {subtitle && <p className="text-[12px] text-[var(--text3)] mt-0.5">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      {/* hairline + the block tick in the page hue */}
      <div className="h-px w-full" style={{ background: 'var(--border-strong)' }} />
      <div
        className="-mt-[3px] h-[6px] w-10"
        style={{
          background: theme.color,
          clipPath: 'polygon(3px 0, 100% 0, 100% 100%, 0 100%, 0 3px)',
        }}
      />
    </div>
  );
}
