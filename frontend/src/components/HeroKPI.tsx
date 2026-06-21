import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { api } from '@/api/client';
import { ReceiptCard } from '@/components/pos/ReceiptCard';
import { RegisterDisplay } from '@/components/pos/RegisterDisplay';
import { Barcode } from '@/components/pos/Barcode';
import { formatNumber } from '@/utils/format';
import type { SalesSummary } from '@/types';

const DAY_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

/**
 * The day's register total, laid out like the summary slip a register
 * prints at close: big ink figure, a dashed tear-line, then the day's
 * counts as receipt rows with dotted leaders, the week as quiet bars,
 * and a fine barcode at the foot of the document.
 */
export function HeroKPI() {
  const { data: summary } = useQuery<SalesSummary>({
    queryKey: ['sales/summary', 'week'],
    queryFn: async () => (await api.get('/sales/summary', { params: { period: 'week' } })).data,
  });
  const { data: today } = useQuery<SalesSummary>({
    queryKey: ['sales/summary', 'day'],
    queryFn: async () => (await api.get('/sales/summary', { params: { period: 'day' } })).data,
    refetchInterval: 30_000,
  });

  const todayRev = today?.revenue || 0;
  const trend = today && today.prev_revenue
    ? ((today.revenue - today.prev_revenue) / today.prev_revenue) * 100
    : 0;
  const up = trend >= 0;

  const tape = summary?.weekly?.slice(-7) || [];
  const max = Math.max(1, ...tape.map((d) => d.revenue));

  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const avg = today && today.orders ? todayRev / today.orders : 0;

  return (
    <ReceiptCard className="h-full p-0">
      <div className="px-5 pt-5 pb-4">
        <div className="flex items-center justify-between mb-4">
          <span className="receipt-head">إجمالي اليوم</span>
          {trend !== 0 && (
            <span
              className="text-[11px] font-bold flex items-center gap-1 px-2 py-0.5 rounded-full tab-nums"
              style={{
                color: up ? 'var(--green)' : 'var(--red)',
                background: up ? 'var(--cash-green-dim)' : 'var(--cash-red-dim)',
              }}
            >
              {up ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
              {up ? '+' : ''}{trend.toFixed(1)}%
            </span>
          )}
        </div>

        {/* the figure */}
        <div className="flex items-baseline gap-2 flex-wrap" dir="ltr">
          <RegisterDisplay value={todayRev} pad={1} decimals={2} size={46} color="var(--text1)" duration={700} />
          <span className="font-display font-bold text-[15px]" style={{ color: 'var(--brand-deep)' }}>ر.س</span>
        </div>
        <div className="text-[11.5px] text-[var(--text3)] mt-1.5">
          مقارنة بيوم أمس{today?.prev_revenue ? ` (${formatNumber(today.prev_revenue)} ر.س)` : ''}
        </div>

        <hr className="receipt-divider mt-4" />

        {/* day counts — receipt rows with dotted leaders */}
        <div className="flex flex-col gap-1.5 mt-3 text-[12.5px]">
          {[
            { label: 'القطع المباعة', value: formatNumber(today?.items_sold ?? 0) },
            { label: 'عدد الطلبات',   value: formatNumber(today?.orders ?? 0) },
            { label: 'متوسط الطلب',   value: `${formatNumber(avg, true)} ر.س` },
          ].map((r) => (
            <div key={r.label} className="flex items-end">
              <span className="text-[var(--text2)]">{r.label}</span>
              <span className="leader" aria-hidden />
              <span className="tab-nums font-semibold text-[var(--text1)]">{r.value}</span>
            </div>
          ))}
        </div>

        {/* last 7 days — quiet bars, today in green */}
        {tape.length > 0 && (
          <div className="mt-5">
            <div className="receipt-head mb-2.5">آخر ٧ أيام</div>
            <div className="flex flex-col gap-1.5">
              {tape.map((d, i) => {
                const pct = Math.max(2, (d.revenue / max) * 100);
                const last = i === tape.length - 1;
                const dt = new Date(d.date);
                return (
                  <div key={d.date} className="flex items-center gap-3 text-[11px]">
                    <span className="w-14 shrink-0 text-[var(--text3)]">{DAY_AR[dt.getDay()]}</span>
                    <div className="flex-1 h-[6px] rounded-full overflow-hidden" style={{ background: 'var(--bg-1)' }}>
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          background: last ? 'var(--brand)' : 'var(--border-strong)',
                          transition: 'width 0.6s ease-out',
                          transitionDelay: `${0.1 + i * 0.05}s`,
                        }}
                      />
                    </div>
                    <span
                      className="w-16 text-end tab-nums"
                      style={{ color: last ? 'var(--brand-deep)' : 'var(--text2)', fontWeight: last ? 700 : 400 }}
                    >
                      {formatNumber(d.revenue)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* document foot — fine ink barcode */}
      <div className="px-5 pb-4 pt-3 border-t border-[var(--border-2)] text-[var(--text1)]">
        <Barcode seed={`${dateStr}-${todayRev}`} caption size="sm" />
      </div>
    </ReceiptCard>
  );
}
