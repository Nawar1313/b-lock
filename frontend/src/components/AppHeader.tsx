import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Menu, Plus, Search } from 'lucide-react';
import { useLiveStore } from '@/store/live';
import { useUIStore } from '@/store/ui';
import { NotificationBell } from './NotificationBell';
import { api } from '@/api/client';
import type { SalesSummary } from '@/types';

const DAILY_GOAL = 12_000;

/**
 * The one header row (the old TopBar + goal bar + KPI strip collapsed
 * into a single 60px line — page content owns its own figures now):
 *   [menu] [بحث…]   [هدف اليوم ▰▰▱ 34%]   …   [● مباشر] [+ بيع جديد] [🔔]
 *
 * "بيع جديد" — the most frequent task in a grocery store — is the only
 * saffron key on screen.
 */
export function AppHeader() {
  const ticker = useLiveStore((s) => s.ticker);
  const setSidebarOpen = useUIStore((s) => s.setSidebarOpen);
  const setPaletteOpen = useUIStore((s) => s.setPaletteOpen);
  const nav = useNavigate();

  const { data: day } = useQuery<SalesSummary>({
    queryKey: ['sales/summary', 'day'],
    queryFn: async () => (await api.get('/sales/summary', { params: { period: 'day' } })).data,
    refetchInterval: 60_000,
  });
  const pct = Math.min((day?.revenue || 0) / DAILY_GOAL, 1);

  // Brief emphasis when revenue ticks up.
  const [flash, setFlash] = useState(false);
  const [last, setLast] = useState(0);
  useEffect(() => {
    const v = ticker?.today_revenue || 0;
    if (v > last) {
      setFlash(true);
      setTimeout(() => setFlash(false), 600);
    }
    setLast(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticker?.today_revenue]);

  return (
    <header
      className="shrink-0 h-[60px] flex items-center gap-3 px-4 lg:px-8"
      style={{ background: 'var(--card)', borderBottom: '1px solid var(--border)' }}
    >
      <button
        type="button"
        className="icon-btn lg:hidden"
        onClick={() => setSidebarOpen(true)}
        aria-label="فتح القائمة"
      >
        <Menu size={16} />
      </button>

      {/* search field-style trigger */}
      <button
        type="button"
        onClick={() => setPaletteOpen(true)}
        className="hidden sm:flex items-center gap-2 w-[230px] px-3 py-2 rounded-lg text-[12px] transition-colors"
        style={{ background: 'var(--card-2)', border: '1px solid var(--border-strong)', color: 'var(--text3)' }}
        title="بحث سريع (Ctrl+K)"
      >
        <Search size={13} />
        <span className="flex-1 text-start">ابحث في الدكّان...</span>
        <kbd className="kbd">Ctrl K</kbd>
      </button>

      {/* daily goal — one compact meter */}
      <div
        className="hidden md:flex items-center gap-2.5 px-3 py-1.5 rounded-lg"
        style={{ background: 'var(--card-2)', border: '1px solid var(--border)' }}
        title={`هدف اليوم: ${DAILY_GOAL.toLocaleString('en-US')} ر.س`}
      >
        <span className="font-display font-bold text-[10.5px] text-[var(--text2)] whitespace-nowrap">هدف اليوم</span>
        <span className="w-[64px] h-[6px] rounded-full overflow-hidden inline-block" style={{ background: 'var(--bg-1)' }}>
          <span
            className="block h-full rounded-full transition-[width] duration-700 ease-out"
            style={{ width: `${pct * 100}%`, background: pct >= 0.5 ? 'var(--green)' : 'var(--brand)' }}
          />
        </span>
        <span className="tab-nums text-[10.5px] font-bold text-[var(--text2)]" dir="ltr">{Math.round(pct * 100)}%</span>
      </div>

      <div className="flex-1" />

      {/* live pulse */}
      <div className="hidden md:flex items-center gap-2" title="تحديث لحظي للمبيعات">
        <span
          style={{
            width: 8, height: 8,
            background: flash ? 'var(--brand)' : 'var(--green)',
            display: 'inline-block',
            clipPath: 'polygon(3px 0, 100% 0, 100% 100%, 0 100%, 0 3px)',
            transition: 'background 0.2s ease',
          }}
        />
        <span className="text-[11px] font-semibold" style={{ color: flash ? 'var(--brand-deep)' : 'var(--text3)' }}>
          مباشر
        </span>
      </div>

      {/* the saffron key */}
      <button type="button" className="btn-primary" onClick={() => nav('/invoices?new=1')}>
        <Plus size={15} strokeWidth={2.5} />
        بيع جديد
      </button>

      <NotificationBell />
    </header>
  );
}
