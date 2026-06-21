import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface Props {
  active?: boolean;
  /** Accent for the active state — defaults to the brand emerald. */
  color?: string;
  icon?: LucideIcon;
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
  children: ReactNode;
}

/**
 * Unified filter/toggle pill. Every filter bar in the app uses this so
 * active states, hover lifts, and accent glows look identical.
 */
export function Chip({ active = false, color, icon: Icon, onClick, disabled, title, children }: Props) {
  return (
    <button
      type="button"
      className="chip"
      data-active={active}
      style={color ? ({ ['--chip-color' as string]: color }) : undefined}
      onClick={onClick}
      disabled={disabled}
      title={title}
    >
      {Icon && <Icon size={12} />}
      {children}
    </button>
  );
}
