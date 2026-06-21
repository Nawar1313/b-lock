import { NavLink } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { LogOut, Search, ChevronLast, PanelRightClose, PanelRightOpen, Bot } from 'lucide-react';
import { useLiveStore } from '@/store/live';
import { useAuthStore } from '@/store/auth';
import { useUIStore } from '@/store/ui';
import {
  IconDashboard, IconBox, IconCrates, IconTruck, IconReceipt,
  IconChart, IconSpark, IconTag, IconSettings,
} from '@/components/NavIcons';
import { Brand } from '@/components/Brand';
import { api } from '@/api/client';
import { formatNumber } from '@/utils/format';
import type { Product, Invoice, Promotion } from '@/types';

const NAV: { to: string; label: string; Icon: React.FC<{ active?: boolean; size?: number }>; key: 'dashboard' | 'inventory' | 'shipments' | 'suppliers' | 'invoices' | 'sales' | 'insights' | 'promotions' | 'settings' }[] = [
  { to: '/',           label: 'لوحة التحكم',     Icon: IconDashboard, key: 'dashboard' },
  { to: '/inventory',  label: 'المخزون',         Icon: IconBox,       key: 'inventory' },
  { to: '/shipments',  label: 'الشحنات',         Icon: IconCrates,    key: 'shipments' },
  { to: '/suppliers',  label: 'الموردون',        Icon: IconTruck,     key: 'suppliers' },
  { to: '/invoices',   label: 'الفواتير',        Icon: IconReceipt,   key: 'invoices' },
  { to: '/sales',      label: 'المبيعات',        Icon: IconChart,     key: 'sales' },
  { to: '/insights',   label: 'التقارير الذكية', Icon: IconSpark,     key: 'insights' },
  { to: '/promotions', label: 'العروض',          Icon: IconTag,       key: 'promotions' },
  { to: '/settings',   label: 'الإعدادات',       Icon: IconSettings,  key: 'settings' },
];

const ROLE_AR: Record<string, string> = {
  admin: 'مدير النظام',
  manager: 'مشرف',
  cashier: 'كاشير',
  viewer: 'مشاهد',
};

/**
 * The chalkboard — a deep-pine rail with the bespoke block icons.
 * The active entry gets a saffron ◼ marker that slides between rows
 * (framer layoutId) and a raised pine row. Counters are small solid
 * tags computed from live data.
 */
export function Sidebar() {
  const ticker = useLiveStore((s) => s.ticker);
  const { user, logout } = useAuthStore();
  const { sidebarOpen, setSidebarOpen, setPaletteOpen, aiChatOpen, setAIChatOpen, sidebarMini, setSidebarMini } = useUIStore();

  // Brief emphasis whenever today's revenue ticks up.
  const [flash, setFlash] = useState(false);
  const [lastRev, setLastRev] = useState(0);
  useEffect(() => {
    const v = ticker?.today_revenue || 0;
    if (v > lastRev) {
      setFlash(true);
      setTimeout(() => setFlash(false), 600);
    }
    setLastRev(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticker?.today_revenue]);

  useEffect(() => {
    const onResize = () => { if (window.innerWidth >= 1024) setSidebarOpen(true); };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [setSidebarOpen]);

  // Just enough data for the counters — react-query dedupes with pages.
  const { data: products = [] } = useQuery<Product[]>({
    queryKey: ['products', '', ''],
    queryFn: async () => (await api.get('/products')).data,
  });
  const { data: invoices = [] } = useQuery<Invoice[]>({
    queryKey: ['invoices', ''],
    queryFn: async () => (await api.get('/invoices')).data,
  });
  const { data: promotions = [] } = useQuery<Promotion[]>({
    queryKey: ['promotions'],
    queryFn: async () => (await api.get('/promotions')).data,
  });

  const lowOrOut = products.filter((p) => p.status !== 'good').length;
  const pendingOrOverdue = invoices.filter((i) => i.status === 'pending' || i.status === 'overdue').length;
  const activePromos = promotions.filter((p) => p.status === 'active').length;

  const badgeFor = (key: string): { count: number; color: string } | null => {
    if (key === 'inventory'  && lowOrOut > 0)         return { count: lowOrOut,         color: '#d99a25' };
    if (key === 'invoices'   && pendingOrOverdue > 0) return { count: pendingOrOverdue, color: '#d4604c' };
    if (key === 'promotions' && activePromos > 0)     return { count: activePromos,     color: '#5d9c67' };
    return null;
  };

  const width = sidebarMini ? 'lg:w-[64px]' : 'lg:w-[240px]';

  return (
    <>
      {sidebarOpen && (
        <div className="sidebar-backdrop lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}
      <aside
        className={`sidebar-drawer w-[240px] ${width} shrink-0 h-full flex flex-col gap-2 p-3 relative z-20 transition-[width] duration-200 ease-out`}
        data-open={sidebarOpen}
        data-mini={sidebarMini}
      >
        {/* Brand */}
        <div className="flex items-center justify-between pb-3 gap-2" style={{ borderBottom: '1px solid var(--pine-3)' }}>
          {sidebarMini
            ? <div className="mx-auto"><Brand size={32} iconOnly /></div>
            : <Brand size={36} onDark />}
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="icon-btn lg:hidden !bg-transparent !border-[var(--pine-3)] !text-[var(--cream-dim)]"
            aria-label="إخفاء القائمة"
          >
            <ChevronLast size={14} />
          </button>
          <button
            type="button"
            onClick={() => setSidebarMini(!sidebarMini)}
            className="icon-btn hidden lg:grid !bg-transparent !border-[var(--pine-3)] !text-[var(--cream-dim)]"
            aria-label={sidebarMini ? 'توسيع' : 'طيّ'}
            title={sidebarMini ? 'توسيع' : 'طيّ'}
          >
            {sidebarMini ? <PanelRightOpen size={14} /> : <PanelRightClose size={14} />}
          </button>
        </div>

        {/* Search trigger (Ctrl+K) */}
        <button
          type="button"
          data-tour="palette"
          onClick={() => setPaletteOpen(true)}
          className={`flex items-center gap-2 ${sidebarMini ? 'lg:justify-center lg:px-0' : 'px-3'} py-2 rounded-lg transition-colors text-[12px]`}
          style={{ background: 'var(--pine-2)', color: 'var(--cream-fade)', border: '1px solid var(--pine-3)' }}
          title="بحث سريع (Ctrl+K)"
        >
          <Search size={13} />
          {!sidebarMini && (
            <>
              <span className="flex-1 text-start">بحث سريع...</span>
              <kbd className="kbd !bg-transparent !border-[var(--pine-3)] !text-[var(--cream-fade)]">Ctrl K</kbd>
            </>
          )}
        </button>

        {!sidebarMini && (
          <div
            className="font-display font-bold text-[10.5px] px-3 mt-2 mb-0.5"
            style={{ color: 'var(--cream-fade)', letterSpacing: '0.06em' }}
          >
            القائمة
          </div>
        )}

        {/* Navigation */}
        <nav className="flex flex-col gap-0.5 overflow-y-auto scrollbar-none">
          {NAV.map((n) => {
            const Icon = n.Icon;
            const b = badgeFor(n.key);
            return (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === '/'}
                onClick={() => { if (window.innerWidth < 1024) setSidebarOpen(false); }}
                title={sidebarMini ? n.label : undefined}
                className={`relative flex items-center gap-3 ${sidebarMini ? 'lg:justify-center lg:px-0' : 'px-3'} py-2.5 rounded-lg text-[13px] transition-colors`}
                style={({ isActive }) => ({
                  color: isActive ? 'var(--cream)' : 'var(--cream-dim)',
                  fontWeight: isActive ? 700 : 500,
                })}
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="nav-row"
                        transition={{ type: 'spring', stiffness: 520, damping: 42 }}
                        className="absolute inset-0 rounded-lg"
                        style={{ background: 'var(--pine-2)' }}
                        aria-hidden
                      />
                    )}
                    {isActive && (
                      <motion.span
                        layoutId="nav-mark"
                        transition={{ type: 'spring', stiffness: 520, damping: 42 }}
                        className="absolute inset-inline-start-0 top-1/2 -translate-y-1/2"
                        style={{
                          width: 8,
                          height: 8,
                          background: 'var(--brand)',
                          clipPath: 'polygon(3px 0, 100% 0, 100% 100%, 0 100%, 0 3px)',
                          marginInlineStart: -3,
                        }}
                        aria-hidden
                      />
                    )}
                    <span className="relative z-10">
                      <Icon active={isActive} size={17} />
                    </span>
                    {!sidebarMini && <span className="relative z-10 flex-1 truncate">{n.label}</span>}
                    {!sidebarMini && b && (
                      <span
                        className="relative z-10 min-w-[20px] h-[17px] px-1.5 grid place-items-center text-[10px] font-bold tab-nums"
                        style={{
                          color: 'var(--pine)',
                          background: b.color,
                          clipPath: 'polygon(4px 0, 100% 0, 100% 100%, 0 100%, 0 4px)',
                        }}
                      >
                        {b.count > 9 ? '+9' : b.count}
                      </span>
                    )}
                    {sidebarMini && b && (
                      <span
                        className="absolute top-1 end-1 w-2 h-2"
                        style={{ background: b.color }}
                        aria-hidden
                      />
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Today's takings */}
        {!sidebarMini && (
          <div
            className="mt-auto px-3.5 py-3 rounded-xl"
            style={{ background: 'var(--pine-2)', border: '1px solid var(--pine-3)' }}
          >
            <div className="flex items-center gap-2 mb-1">
              <span style={{ width: 7, height: 7, background: '#5d9c67', display: 'inline-block', clipPath: 'polygon(2px 0, 100% 0, 100% 100%, 0 100%, 0 2px)' }} />
              <span className="font-display font-bold text-[10.5px]" style={{ color: 'var(--cream-fade)' }}>مبيعات اليوم</span>
            </div>
            <div
              className="tab-nums font-bold text-[19px]"
              style={{
                color: 'var(--brand)',
                animation: flash ? 'liveCountPop 0.6s ease' : undefined,
              }}
              dir="ltr"
            >
              {ticker ? formatNumber(ticker.today_revenue) : '...'}
              <span className="text-[11px] font-semibold ms-1" style={{ color: 'var(--cream-fade)' }}>ر.س</span>
            </div>
            <div className="text-[10.5px] mt-0.5 truncate" style={{ color: 'var(--cream-fade)' }}>
              {ticker?.last_invoice?.code ? `آخر فاتورة · ${ticker.last_invoice.code}` : 'بانتظار أول عملية'}
            </div>
          </div>
        )}

        {/* AI assistant toggle */}
        <button
          type="button"
          data-tour="ai"
          onClick={() => setAIChatOpen(!aiChatOpen)}
          className={`flex items-center ${sidebarMini ? 'lg:justify-center lg:px-0' : 'gap-2.5 px-3.5'} py-2.5 rounded-lg transition-colors text-[12.5px] font-bold font-display`}
          style={{
            background: aiChatOpen ? 'var(--brand)' : 'var(--pine-2)',
            border: aiChatOpen ? '1px solid var(--brand-2)' : '1px solid var(--pine-3)',
            color: aiChatOpen ? 'var(--pine)' : 'var(--cream-dim)',
          }}
          aria-label={aiChatOpen ? 'إغلاق المساعد الذكي' : 'افتح المساعد الذكي'}
          aria-pressed={aiChatOpen}
          title={sidebarMini ? 'المساعد الذكي' : undefined}
        >
          <Bot size={15} color={aiChatOpen ? 'var(--pine)' : 'var(--brand)'} strokeWidth={2} />
          {!sidebarMini && <span className="flex-1 text-start">المساعد الذكي</span>}
        </button>

        {/* User row */}
        <div className={`flex items-center gap-2.5 pt-2.5 text-[12px] ${sidebarMini ? 'lg:justify-center' : ''}`} style={{ borderTop: '1px solid var(--pine-3)' }}>
          <div
            className="w-8 h-8 grid place-items-center font-display font-bold text-[13px] shrink-0"
            style={{
              background: 'var(--brand)',
              color: 'var(--pine)',
              clipPath: 'polygon(7px 0, 100% 0, 100% 100%, 0 100%, 0 7px)',
            }}
            title={user?.full_name}
          >
            {user?.full_name?.[0] || '؟'}
          </div>
          {!sidebarMini && (
            <>
              <div className="flex-1 min-w-0">
                <div className="truncate font-medium" style={{ color: 'var(--cream)' }}>{user?.full_name}</div>
                <div className="text-[10px]" style={{ color: 'var(--cream-fade)' }}>{ROLE_AR[user?.role || ''] || user?.role}</div>
              </div>
              <button
                type="button"
                onClick={logout}
                className="icon-btn !bg-transparent !border-[var(--pine-3)] !text-[var(--cream-dim)]"
                title="تسجيل خروج"
                aria-label="تسجيل خروج"
              >
                <LogOut size={14} />
              </button>
            </>
          )}
        </div>
      </aside>
    </>
  );
}
