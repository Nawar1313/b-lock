import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Command } from 'cmdk';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard, Package, Receipt, TrendingUp, Sparkles, Settings,
  Search, ArrowLeft, Plus, Bot, LogOut, Clock, History,
} from 'lucide-react';
import { api } from '@/api/client';
import { useAuthStore } from '@/store/auth';
import { useUIStore } from '@/store/ui';
import { useRecents } from '@/hooks/useRecents';
import type { Product, Invoice } from '@/types';
import { formatMoney } from '@/utils/format';

const NAV_ITEMS: { label: string; path: string; icon: typeof LayoutDashboard }[] = [
  { label: 'لوحة التحكم', path: '/',           icon: LayoutDashboard },
  { label: 'المخزون',     path: '/inventory',  icon: Package },
  { label: 'الفواتير',    path: '/invoices',   icon: Receipt },
  { label: 'المبيعات',    path: '/sales',      icon: TrendingUp },
  { label: 'العروض',      path: '/promotions', icon: Sparkles },
  { label: 'الإعدادات',   path: '/settings',   icon: Settings },
];

const PATH_ICON: Record<string, typeof LayoutDashboard> = Object.fromEntries(
  NAV_ITEMS.map((n) => [n.path, n.icon]),
);

/**
 * Global command palette. Without typing it shows recently visited
 * pages + recently touched items + quick actions; typing filters across
 * pages, products, and invoices.
 *
 * Inspired by Linear/Stripe/Notion — a single keystroke gets you
 * anywhere in the app without using the mouse.
 */
export function CommandPalette() {
  const open = useUIStore((s) => s.paletteOpen);
  const setOpen = useUIStore((s) => s.setPaletteOpen);
  const setAIChatOpen = useUIStore((s) => s.setAIChatOpen);
  const nav = useNavigate();
  const logout = useAuthStore((s) => s.logout);
  const { items: recents, record } = useRecents();
  const [search, setSearch] = useState('');

  // Global Cmd/Ctrl+K toggle.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  useEffect(() => { if (open) setSearch(''); }, [open]);

  const { data: products = [] } = useQuery<Product[]>({
    queryKey: ['palette/products', search],
    queryFn: async () => {
      if (!search) return [];
      return (await api.get('/products', { params: { search } })).data;
    },
    enabled: open && search.length > 0,
    staleTime: 30_000,
  });
  const { data: invoices = [] } = useQuery<Invoice[]>({
    queryKey: ['palette/invoices'],
    queryFn: async () => (await api.get('/invoices')).data,
    enabled: open,
    staleTime: 30_000,
  });

  const close = () => setOpen(false);

  // Wrap navigate so we both close and record the visit in recents.
  const goto = (path: string, label?: string, type: 'page' | 'product' | 'invoice' = 'page') => {
    close();
    nav(path);
    if (label) {
      record({ id: `${type}:${path}`, type, label, path });
    } else {
      const navItem = NAV_ITEMS.find((n) => n.path === path);
      if (navItem) record({ id: `page:${path}`, type: 'page', label: navItem.label, path });
    }
  };

  const filteredInvoices = invoices
    .filter((i) => !search || i.code.includes(search) || i.customer.includes(search))
    .slice(0, 5);

  // Show recents only when no search. Cap to 5 most-recent.
  const recentList = recents.slice(0, 5);

  if (!open) return null;

  return createPortal(
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <Command
        className="palette"
        label="Command Menu"
        shouldFilter={false}
        onKeyDown={(e) => { if (e.key === 'Escape') close(); }}
      >
        <div className="palette-search">
          <Search size={16} className="text-[var(--text3)]" />
          <Command.Input
            value={search}
            onValueChange={setSearch}
            placeholder="ابحث عن صفحة، منتج، فاتورة، أو أمر..."
            className="palette-input"
            autoFocus
          />
          <kbd className="palette-kbd">Esc</kbd>
        </div>

        <Command.List className="palette-list">
          <Command.Empty className="px-4 py-8 text-center text-[12px] text-[var(--text3)]">
            لا توجد نتائج لـ "{search}"
          </Command.Empty>

          {/* Recents: only when not typing */}
          {!search && recentList.length > 0 && (
            <Command.Group heading="آخر زياراتك" className="palette-group">
              {recentList.map((r) => {
                const NavIcon = PATH_ICON[r.path] || (r.type === 'invoice' ? Receipt : r.type === 'product' ? Package : Clock);
                return (
                  <Command.Item
                    key={r.id}
                    onSelect={() => goto(r.path, r.label, r.type)}
                    className="palette-item"
                    value={`recent ${r.label}`}
                  >
                    <History size={14} className="text-[var(--text3)]" />
                    <NavIcon size={14} className="text-[var(--accent2)]" />
                    <span className="flex-1 truncate">{r.label}</span>
                    <span className="text-[10px] font-en text-[var(--text3)]">
                      {r.type === 'page' ? 'صفحة' : r.type === 'invoice' ? 'فاتورة' : 'منتج'}
                    </span>
                  </Command.Item>
                );
              })}
            </Command.Group>
          )}

          <Command.Group heading="انتقال" className="palette-group">
            {NAV_ITEMS.map((it) => (
              <Command.Item
                key={it.path}
                onSelect={() => goto(it.path)}
                className="palette-item"
                value={`nav ${it.label}`}
              >
                <it.icon size={16} className="text-[var(--accent2)]" />
                <span>{it.label}</span>
                <ArrowLeft size={12} className="ms-auto text-[var(--text3)]" />
              </Command.Item>
            ))}
          </Command.Group>

          <Command.Group heading="إجراءات سريعة" className="palette-group">
            <Command.Item onSelect={() => goto('/invoices?new=1', 'فاتورة جديدة')} className="palette-item" value="new-invoice">
              <Plus size={16} className="text-[var(--green)]" />
              <span>فاتورة جديدة</span>
              <kbd className="palette-kbd ms-auto">N</kbd>
            </Command.Item>
            <Command.Item onSelect={() => goto('/inventory?new=1', 'إضافة منتج')} className="palette-item" value="new-product">
              <Plus size={16} className="text-[var(--yellow)]" />
              <span>إضافة منتج</span>
            </Command.Item>
            <Command.Item onSelect={() => goto('/promotions?new=1', 'إنشاء عرض')} className="palette-item" value="new-promo">
              <Plus size={16} className="text-[var(--accent2)]" />
              <span>إنشاء عرض ترويجي</span>
            </Command.Item>
            <Command.Item onSelect={() => { close(); setAIChatOpen(true); }} className="palette-item" value="open-ai">
              <Bot size={16} className="text-[var(--accent2)]" />
              <span>افتح المساعد الذكي</span>
            </Command.Item>
            <Command.Item onSelect={() => { close(); logout(); }} className="palette-item" value="logout">
              <LogOut size={16} className="text-[var(--red)]" />
              <span>تسجيل الخروج</span>
            </Command.Item>
          </Command.Group>

          {search && products.length > 0 && (
            <Command.Group heading="منتجات" className="palette-group">
              {products.slice(0, 5).map((p) => (
                <Command.Item
                  key={p.id}
                  onSelect={() => goto('/inventory', p.name, 'product')}
                  className="palette-item"
                  value={`product ${p.name} ${p.sku}`}
                >
                  <Package size={16} className="text-[var(--yellow)]" />
                  <span className="flex-1">{p.name}</span>
                  <span className="text-[10px] font-en text-[var(--text3)]">{p.sku}</span>
                  <span className="text-[11px] font-en text-[var(--text2)]">{formatMoney(p.price)}</span>
                </Command.Item>
              ))}
            </Command.Group>
          )}

          {filteredInvoices.length > 0 && (
            <Command.Group heading="فواتير" className="palette-group">
              {filteredInvoices.map((i) => (
                <Command.Item
                  key={i.id}
                  onSelect={() => goto('/invoices', i.code, 'invoice')}
                  className="palette-item"
                  value={`invoice ${i.code} ${i.customer}`}
                >
                  <Receipt size={16} className="text-[var(--green)]" />
                  <span className="font-en">{i.code}</span>
                  <span className="text-[var(--text2)] flex-1 truncate">{i.customer}</span>
                  <span className="text-[11px] font-en text-[var(--text3)]">{formatMoney(i.total)}</span>
                </Command.Item>
              ))}
            </Command.Group>
          )}
        </Command.List>

        <div className="palette-footer">
          <span className="flex items-center gap-1.5"><kbd className="palette-kbd">↑↓</kbd> تنقل</span>
          <span className="flex items-center gap-1.5"><kbd className="palette-kbd">↵</kbd> تنفيذ</span>
          <span className="ms-auto text-[var(--text3)]">B-lock Command</span>
        </div>
      </Command>
    </div>,
    document.body,
  );
}
