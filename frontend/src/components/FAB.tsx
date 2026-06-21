import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Plus, X, Package, Receipt, Sparkles } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuthStore } from '@/store/auth';

interface Action {
  label: string;
  icon: LucideIcon;
  color: string;
  onClick: () => void;
}

/**
 * Smart floating-action button. Position depends on RTL layout (we use
 * inset-inline-end so it sits on the trailing edge — bottom-LEFT in
 * Arabic). Click expands a fanned-out menu of context-aware actions.
 *
 * The primary action varies by page:
 *   /invoices  → new invoice
 *   /inventory → new product
 *   /promotions → new promo
 *   else      → opens menu of all
 */
export function FAB() {
  const role = useAuthStore((s) => s.user?.role);
  const canCashier = role === 'admin' || role === 'manager' || role === 'cashier';
  const canManage = role === 'admin' || role === 'manager';
  const nav = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  // Auto-close on route change.
  useEffect(() => { setOpen(false); }, [location.pathname]);

  // Build the action menu — only include what the user can do.
  const actions: Action[] = [];
  if (canCashier) {
    actions.push({
      label: 'فاتورة جديدة',
      icon: Receipt,
      color: 'var(--green)',
      onClick: () => nav('/invoices?new=1'),
    });
  }
  if (canManage) {
    actions.push({
      label: 'إضافة منتج',
      icon: Package,
      color: 'var(--yellow)',
      onClick: () => nav('/inventory?new=1'),
    });
    actions.push({
      label: 'إنشاء عرض',
      icon: Sparkles,
      color: 'var(--pink)',
      onClick: () => nav('/promotions?new=1'),
    });
  }

  if (actions.length === 0) return null;

  // On the inventory/invoices/promotions pages, the relevant action is
  // already in the page header — show only the toggle.
  return (
    <div
      className="fixed bottom-6 inset-inline-end-6 z-30 flex flex-col items-end gap-2"
      aria-label="إجراءات سريعة"
    >
      {/* Expanded action list */}
      {open && (
        <div className="flex flex-col gap-2 mb-1" style={{ animation: 'fadeScaleIn 0.18s ease' }}>
          {actions.map((a, i) => {
            const Icon = a.icon;
            return (
              <button
                key={a.label}
                type="button"
                onClick={() => { setOpen(false); a.onClick(); }}
                className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[var(--card)] border border-[var(--border)] transition-colors hover:border-[var(--border-strong)]"
                style={{
                  animation: `fadeScaleIn 0.18s ease ${i * 40}ms both`,
                  boxShadow: '0 8px 24px rgba(29, 32, 29, 0.12)',
                }}
              >
                <span className="text-[13px] font-medium whitespace-nowrap">{a.label}</span>
                <span
                  className="w-9 h-9 rounded-full grid place-items-center"
                  style={{ background: `color-mix(in srgb, ${a.color} 9%, #ffffff)`, color: a.color, border: `1px solid color-mix(in srgb, ${a.color} 30%, transparent)` }}
                >
                  <Icon size={16} />
                </span>
              </button>
            );
          })}
        </div>
      )}

      <button
        type="button"
        data-tour="fab"
        onClick={() => setOpen((v) => !v)}
        className="grid place-items-center transition-all active:scale-95"
        style={{
          width: 52,
          height: 52,
          background: open ? 'var(--pine)' : 'var(--brand)',
          border: `1px solid ${open ? 'var(--pine-3)' : 'var(--brand-2)'}`,
          clipPath: 'polygon(13px 0, 100% 0, 100% 100%, 0 100%, 0 13px)',
          boxShadow: '0 6px 20px rgba(32, 38, 28, 0.25)',
        }}
        aria-label={open ? 'إغلاق' : 'إجراء سريع'}
      >
        {open
          ? <X size={22} style={{ color: 'var(--cream)' }} strokeWidth={2.4} />
          : <Plus size={24} style={{ color: 'var(--pine)' }} strokeWidth={2.4} />}
      </button>
    </div>
  );
}
