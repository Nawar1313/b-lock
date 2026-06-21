import type { LucideIcon } from 'lucide-react';
import { PackageOpen } from 'lucide-react';

interface Props {
  /** Icon at the top — defaults to an open package. */
  icon?: LucideIcon;
  title: string;
  description?: string;
  /** Primary CTA — usually "+ Add X". */
  action?: { label: string; onClick: () => void };
  /** Visual size: 'compact' for in-table empty rows, 'normal' for full pages. */
  size?: 'compact' | 'normal';
}

/**
 * Friendly empty state replacing "no data" text. Big icon, soft title,
 * description, optional CTA. Used everywhere a list/table can be empty.
 */
export function EmptyState({ icon: Icon = PackageOpen, title, description, action, size = 'normal' }: Props) {
  const compact = size === 'compact';
  return (
    <div className={`flex flex-col items-center justify-center text-center ${compact ? 'py-8' : 'py-16'} px-6`}>
      <div
        className={`${compact ? 'w-14 h-14' : 'w-20 h-20'} rounded-2xl grid place-items-center mb-4`}
        style={{
          background: 'var(--brand-tint)',
          border: '1px solid color-mix(in srgb, var(--brand) 20%, transparent)',
        }}
      >
        <Icon size={compact ? 22 : 32} className="text-[var(--brand)]" strokeWidth={1.5} />
      </div>
      <div className={`${compact ? 'text-[13px]' : 'text-[15px]'} font-bold mb-1`}>{title}</div>
      {description && (
        <div className={`${compact ? 'text-[11px]' : 'text-[12.5px]'} text-[var(--text3)] max-w-[320px] leading-relaxed mb-4`}>
          {description}
        </div>
      )}
      {action && (
        <button className="btn-primary !text-[13px]" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  );
}
