import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface Tab<V extends string> {
  value: V;
  label: string;
  icon?: LucideIcon;
  badge?: string | number;
}

interface Props<V extends string> {
  tabs: Tab<V>[];
  value: V;
  onChange: (v: V) => void;
  /** Slot for trailing content (e.g. action buttons) right of the tab bar. */
  trailing?: ReactNode;
}

/**
 * Horizontal tabbed sub-navigation used in pages like Sales (period
 * selector) and Settings (section selector). The active tab is a quiet
 * brand-tinted segment — flat, no glow.
 */
export function SubTabs<V extends string>({ tabs, value, onChange, trailing }: Props<V>) {
  return (
    <div className="card3d p-1.5 flex items-center gap-1 flex-wrap">
      {tabs.map((t) => {
        const Icon = t.icon;
        const active = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            onClick={() => onChange(t.value)}
            className="relative flex items-center gap-2 px-4 py-2 rounded-lg text-[12.5px] transition-colors"
            style={{
              color: active ? 'var(--brand)' : 'var(--text2)',
              fontWeight: active ? 600 : 500,
              background: active ? 'var(--brand-tint)' : 'transparent',
              border: active ? '1px solid color-mix(in srgb, var(--brand) 25%, transparent)' : '1px solid transparent',
            }}
          >
            {Icon && <Icon size={14} />}
            <span>{t.label}</span>
            {t.badge !== undefined && (
              <span
                className="px-1.5 py-0.5 rounded-full text-[10px] font-bold tab-nums"
                style={{
                  background: active ? '#ffffff' : 'var(--card-2)',
                  color: active ? 'var(--brand)' : 'var(--text3)',
                  border: '1px solid var(--border)',
                }}
              >
                {t.badge}
              </span>
            )}
          </button>
        );
      })}
      {trailing && <div className="flex-1 flex justify-end items-center gap-2">{trailing}</div>}
    </div>
  );
}
