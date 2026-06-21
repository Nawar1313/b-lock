import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { TrendingUp, ShoppingBag, Boxes, Receipt, AlertTriangle, ArrowUpRight, ArrowDownRight, Calendar, CalendarDays, CalendarRange } from 'lucide-react';
import { api } from '@/api/client';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton, SkeletonKPI } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { SubTabs } from '@/components/ui/SubTabs';
import { StatCard } from '@/components/ui/StatCard';
import { Led } from '@/components/pos/Led';
import { PAGE_THEMES } from '@/utils/theme';
import { formatNumber } from '@/utils/format';
import type { SalesSummary, PerformanceRow } from '@/types';

const theme = PAGE_THEMES.sales;

type Period = 'day' | 'week' | 'month';

const PERIOD_LABEL: Record<Period, string> = {
  day:   'يومي',
  week:  'أسبوعي',
  month: 'شهري',
};

const PERIOD_TIPS: Record<Period, string> = {
  day:   'إيرادات وطلبات اليوم مقابل الأمس',
  week:  'الأسبوع الجاري مقابل السابق',
  month: 'الشهر الجاري مقابل السابق',
};

export default function Sales() {
  const [period, setPeriod] = useState<Period>('month');

  const { data: summary, isLoading: lSum } = useQuery<SalesSummary>({
    queryKey: ['sales/summary', period],
    queryFn: async () => (await api.get('/sales/summary', { params: { period } })).data,
  });
  const { data: perf = [], isLoading: lPerf } = useQuery<PerformanceRow[]>({
    queryKey: ['sales/performance'],
    queryFn: async () => (await api.get('/sales/performance')).data,
  });

  const trend = (cur: number, prev: number) => (prev ? ((cur - prev) / prev) * 100 : 0);
  const revT = trend(summary?.revenue || 0, summary?.prev_revenue || 0);
  const ordT = trend(summary?.orders || 0, summary?.prev_orders || 0);
  const avg = summary?.orders ? (summary.revenue || 0) / summary.orders : 0;

  const alerts = perf.filter((p) => p.sales < p.target);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={TrendingUp}
        title="المبيعات"
        subtitle={PERIOD_TIPS[period]}
        theme={theme}
      />

      {/* Period sub-tabs */}
      <SubTabs<Period>
        tabs={[
          { value: 'day',   label: PERIOD_LABEL.day,   icon: Calendar },
          { value: 'week',  label: PERIOD_LABEL.week,  icon: CalendarDays },
          { value: 'month', label: PERIOD_LABEL.month, icon: CalendarRange },
        ]}
        value={period}
        onChange={setPeriod}
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {lSum ? (
          <><SkeletonKPI /><SkeletonKPI /><SkeletonKPI /><SkeletonKPI /></>
        ) : (
          <>
            <StatCard icon={TrendingUp}  label={`إيرادات ${PERIOD_LABEL[period]}`} value={summary?.revenue || 0} format="money" trend={revT} color={theme.color} />
            <StatCard icon={ShoppingBag} label="عدد الطلبات" value={summary?.orders ?? 0} trend={ordT} color="#41699c" delay={70} />
            <StatCard icon={Boxes}       label="القطع المباعة" value={summary?.items_sold ?? 0} color="#2e6f63" delay={140} />
            <StatCard icon={Receipt}     label="متوسط الفاتورة" value={avg} format="money" color="#b07514" delay={210} />
          </>
        )}
      </div>

      {/* Performance — receipt-style line items per product */}
      <div className="card3d p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Led tone="green" />
            <span className="receipt-head">الأداء مقابل الأهداف</span>
          </div>
          {!lPerf && perf.length > 0 && (() => {
            const below = perf.filter((p) => p.sales < p.target).length;
            return below === 0 ? (
              <span
                className="text-[10.5px] tab-nums"
                style={{ color: 'var(--green)' }}
              >
                كل المنتجات ضمن الهدف
              </span>
            ) : (
              <span
                className="flex items-center gap-1 text-[10.5px] tab-nums"
                style={{ color: 'var(--yellow)' }}
              >
                <AlertTriangle size={10} />
                {formatNumber(below)} تحت الهدف
              </span>
            );
          })()}
        </div>

        {lPerf ? (
          <Skeleton rows={6} className="h-3" />
        ) : perf.length === 0 ? (
          <EmptyState size="compact" icon={Boxes} title="لا توجد بيانات أداء" />
        ) : (
          <div className="flex flex-col">
            {perf.map((p, i) => {
              const pct = (p.sales / Math.max(1, p.target)) * 100;
              const ok = p.sales >= p.target;
              const delta = p.sales - p.target;
              const isLast = i === perf.length - 1;
              return (
                <div
                  key={p.name}
                  className="flex items-center justify-between gap-3 py-2.5"
                  style={{ borderBottom: isLast ? 'none' : '1px dashed var(--pos-edge)' }}
                >
                  <span className="flex items-center gap-3 min-w-0 flex-1">
                    <Led tone={ok ? 'green' : 'red'} steady />
                    <span
                      className="font-mono text-[10.5px] tabular-nums shrink-0"
                      style={{ color: 'var(--text3)' }}
                    >
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className="font-medium truncate text-[12.5px]">{p.name}</span>
                  </span>
                  <span dir="ltr" className="flex items-center gap-4 shrink-0 font-mono tabular-nums tracking-[0.05em]">
                    <span className="text-[11px] w-20 text-right" style={{ color: 'var(--text3)' }}>
                      {`${formatNumber(p.sales)} / ${formatNumber(p.target)}`}
                    </span>
                    <span
                      className="text-[12.5px] font-bold w-14 text-right"
                      style={{ color: ok ? 'var(--green)' : 'var(--red)' }}
                    >
                      {`${pct.toFixed(0)}%`}
                    </span>
                    <span
                      className="flex items-center justify-end gap-1 w-16 text-[11px]"
                      style={{ color: ok ? 'var(--green)' : 'var(--red)' }}
                    >
                      {ok ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
                      <span>{`${delta > 0 ? '+' : delta < 0 ? '-' : ''}${formatNumber(Math.abs(delta))}`}</span>
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {!lPerf && perf.length > 0 && (() => {
          const above = perf.filter((p) => p.sales >= p.target).length;
          const below = perf.length - above;
          return (
            <div
              className="mt-5 pt-3 border-t border-dashed flex items-center justify-between text-[10.5px] tab-nums"
              style={{ borderColor: 'var(--border)' }}
            >
              <span style={{ color: 'var(--text3)' }}>الإجمالي · {formatNumber(perf.length)} منتج</span>
              <span className="flex items-center gap-3">
                <span style={{ color: 'var(--green)' }}>ضمن الهدف · {formatNumber(above)}</span>
                <span style={{ color: 'var(--red)' }}>تحت الهدف · {formatNumber(below)}</span>
              </span>
            </div>
          );
        })()}
      </div>

      {alerts.length > 0 && (
        <div>
          <div className="text-[13px] font-bold mb-2 flex items-center gap-2">
            <AlertTriangle size={14} className="text-[var(--red)]" />
            منتجات تحت الهدف
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {alerts.slice(0, 3).map((a, i) => (
              <div
                key={a.name}
                className="card3d p-4 relative"
                style={{
                  borderColor: 'rgba(251,113,133,0.28)',
                  borderInlineStart: '3px solid var(--red)',
                  animation: `riseIn 0.5s cubic-bezier(0.22,1,0.36,1) ${i * 70}ms both`,
                }}
              >
                <div
                  className="absolute -top-10 -end-10 w-28 h-28 rounded-full blur-3xl pointer-events-none"
                  style={{ background: 'var(--red)', opacity: 0.10 }}
                />
                <div className="relative">
                  <div className="text-[10.5px] text-[var(--red)] font-bold mb-1 flex items-center gap-1.5">
                    <AlertTriangle size={11} /> تنبيه
                  </div>
                  <div className="text-[14px] font-bold mb-1">{a.name}</div>
                  <div className="text-[11px] text-[var(--text3)]">
                    المبيعات: <span className="tab-nums text-[var(--text2)]">{formatNumber(a.sales)}</span> /
                    الهدف: <span className="tab-nums text-[var(--text2)]">{formatNumber(a.target)}</span>
                  </div>
                  <div className="text-[11px] text-[var(--text3)] mt-1">قد تحتاج لعرض ترويجي.</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

