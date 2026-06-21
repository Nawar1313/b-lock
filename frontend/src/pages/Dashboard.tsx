import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import type { Variants } from 'framer-motion';
import { Receipt, Package, AlertTriangle, TrendingUp, Lightbulb } from 'lucide-react';
import { api } from '@/api/client';
import { useAuthStore } from '@/store/auth';
import { useLiveStore } from '@/store/live';
import type { Product } from '@/types';
import { HeroKPI } from '@/components/HeroKPI';
import {
  ExpiringSoonCard, ReorderNowCard, TodayMarginCard, LatestInsightCard,
} from '@/components/InsightWidgets';
import { ReceiptCard } from '@/components/pos/ReceiptCard';
import { Brand } from '@/components/Brand';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatMoney, formatNumber, formatRelative } from '@/utils/format';
import type { SalesSummary, DistributionRow, PerformanceRow, MonthlyRow, Invoice } from '@/types';

const stagger: Variants = {
  animate: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } },
};
const item: Variants = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } },
};

const TONE_PALETTE = ['#3a7d44', '#b07514', '#2e6f63', '#41699c', '#7b4a9e', '#b04a7c'];

export default function Dashboard() {
  const { isLoading: lSum } = useQuery<SalesSummary>({
    queryKey: ['sales/summary', 'week'],
    queryFn: async () => (await api.get('/sales/summary', { params: { period: 'week' } })).data,
  });
  const { data: distRaw, isLoading: lDist } = useQuery<DistributionRow[]>({
    queryKey: ['sales/distribution'],
    queryFn: async () => (await api.get('/sales/distribution')).data,
  });
  const { data: perfRaw, isLoading: lPerf } = useQuery<PerformanceRow[]>({
    queryKey: ['sales/performance'],
    queryFn: async () => (await api.get('/sales/performance')).data,
  });
  const { data: monthlyRaw } = useQuery<MonthlyRow[]>({
    queryKey: ['sales/monthly'],
    queryFn: async () => (await api.get('/sales/monthly')).data,
  });
  const { data: invoicesRaw } = useQuery<Invoice[]>({
    queryKey: ['invoices', ''],
    queryFn: async () => (await api.get('/invoices')).data,
  });

  const dist = distRaw ?? [];
  const perf = perfRaw ?? [];
  const monthly = monthlyRaw ?? [];
  const invoices = invoicesRaw ?? [];
  const totalDist = dist.reduce((s, d) => s + d.value, 0);

  return (
    <motion.div
      className="flex flex-col gap-5"
      variants={stagger}
      initial="initial"
      animate="animate"
    >
      <motion.div variants={item}><WelcomeHeader /></motion.div>

      {/* Hero row — revenue (3/5) + three stat cards stacked (2/5) */}
      <motion.div variants={item} className="grid grid-cols-1 lg:grid-cols-[1.7fr_1fr] gap-4 items-stretch">
        <HeroKPI />
        <div className="flex flex-col gap-4">
          <ExpiringSoonCard />
          <ReorderNowCard />
          <TodayMarginCard />
        </div>
      </motion.div>

      {/* AI insight — full width strip */}
      <motion.div variants={item}><LatestInsightCard /></motion.div>

      {/* Distribution + Top movers + Monthly */}
      <motion.div variants={item} className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <DistributionCard rows={dist} total={totalDist} loading={lDist} />
        <TopMoversCard rows={perf} loading={lPerf} />
        <MonthlyCard rows={monthly} />
      </motion.div>

      {/* Recent transactions */}
      <motion.div variants={item}><RecentTransactions invoices={invoices.slice(0, 8)} loading={lSum} /></motion.div>
    </motion.div>
  );
}

// ─── Welcome header ─────────────────────────────────────────────────────

function WelcomeHeader() {
  const user = useAuthStore((s) => s.user);
  const ticker = useLiveStore((s) => s.ticker);
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Both queries dedupe with the sidebar/hero queries — no extra requests.
  const { data: weekSummary } = useQuery<SalesSummary>({
    queryKey: ['sales/summary', 'week'],
    queryFn: async () => (await api.get('/sales/summary', { params: { period: 'week' } })).data,
  });
  const { data: products = [] } = useQuery<Product[]>({
    queryKey: ['products', '', ''],
    queryFn: async () => (await api.get('/products')).data,
  });

  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

  const hour = now.getHours();
  const greeting = hour < 12 ? 'صباح الخير' : hour < 18 ? 'مساء الخير' : 'مساء النور';

  // One actionable tip, picked from live data — most urgent first.
  const lowOrOut = products.filter((p) => p.status !== 'good').length;
  const weekTrend = weekSummary && weekSummary.prev_revenue
    ? ((weekSummary.revenue - weekSummary.prev_revenue) / weekSummary.prev_revenue) * 100
    : 0;

  const tip = lowOrOut > 0
    ? { icon: AlertTriangle, color: 'var(--yellow)', text: `${formatNumber(lowOrOut)} منتج تحت الحد الأدنى — ربما يستحق طلب توريد جديد قريباً.` }
    : weekTrend >= 10
      ? { icon: TrendingUp, color: 'var(--green)', text: `أداء ممتاز — مبيعات هذا الأسبوع تتفوق على الماضي بـ ${formatNumber(Math.round(weekTrend))}٪ 🚀` }
      : weekTrend <= -10
        ? { icon: TrendingUp, color: 'var(--red)', text: `المبيعات أقل من الأسبوع الماضي بـ ${formatNumber(Math.abs(Math.round(weekTrend)))}٪ — جرّب عرضاً ترويجياً.` }
        : { icon: Lightbulb, color: 'var(--brand-deep)', text: 'كل شيء يعمل بسلاسة — المساعد الذكي جاهز لأي تحليل سريع.' };
  const TipIcon = tip.icon;

  // The live figures live HERE now — not glued to every page's chrome.
  const figures = [
    { label: 'مبيعات اليوم',    value: ticker ? formatMoney(ticker.today_revenue) : '...', tone: 'var(--green)' },
    { label: 'تحت الحد الأدنى', value: ticker ? formatNumber(ticker.low_stock_count) : '...', tone: 'var(--yellow)' },
    { label: 'آخر فاتورة',      value: ticker?.last_invoice?.code || '—', tone: 'var(--blue)' },
    { label: 'الأكثر مبيعاً',   value: ticker?.top_product?.name || '—', tone: 'var(--pink)' },
  ];

  return (
    <ReceiptCard className="p-0">
      {/* the saffron awning crown — the market canopy, once, on the home card */}
      <div className="tape-strip" />

      <div className="px-5 pt-4 pb-4 flex items-center justify-between flex-wrap gap-3">
        <div className="min-w-0">
          <h1 className="font-extrabold text-[22px] leading-snug text-[var(--text1)] truncate">
            {greeting}، {user?.full_name || user?.username}
          </h1>
          <div className="text-[11.5px] text-[var(--text3)] mt-1 flex items-center gap-2">
            <span>هذه نظرة شاملة على دكّانك اليوم</span>
            <span aria-hidden>·</span>
            <span className="tab-nums">{dateStr}</span>
            <span className="tab-nums">{timeStr}</span>
          </div>
        </div>
        <Brand size={40} iconOnly />
      </div>

      {/* today's figures — one ruled row */}
      <div
        className="grid grid-cols-2 lg:grid-cols-4 border-t"
        style={{ borderColor: 'var(--border)' }}
      >
        {figures.map((f, i) => (
          <div
            key={f.label}
            className="px-5 py-3 flex flex-col gap-0.5"
            style={{ borderInlineStart: i > 0 ? '1px solid var(--border-2)' : 'none' }}
          >
            <span className="flex items-center gap-1.5 text-[10.5px] font-display font-bold text-[var(--text3)]">
              <span
                style={{ width: 6, height: 6, background: f.tone, display: 'inline-block', clipPath: 'polygon(2px 0, 100% 0, 100% 100%, 0 100%, 0 2px)' }}
                aria-hidden
              />
              {f.label}
            </span>
            <span className="tab-nums text-[14px] font-bold text-[var(--text1)] truncate">{f.value}</span>
          </div>
        ))}
      </div>

      {/* tip of the day — computed from live data, no AI call needed */}
      <div className="px-5 pb-4">
        <div
          className="flex items-start gap-2.5 rounded-lg px-3 py-2.5"
          style={{
            background: `color-mix(in srgb, ${tip.color} 8%, transparent)`,
            border: `1px solid color-mix(in srgb, ${tip.color} 25%, transparent)`,
          }}
        >
          <TipIcon size={14} style={{ color: tip.color, marginTop: 2, flexShrink: 0 }} />
          <span className="text-[12px] leading-relaxed text-[var(--text2)]">
            <span className="text-[var(--text3)] font-bold me-1">نصيحة اليوم ·</span>
            {tip.text}
          </span>
        </div>
      </div>
    </ReceiptCard>
  );
}

// ─── Category distribution — stacked bar + legend ───────────────────────

function DistributionCard({ rows, total, loading }: { rows: DistributionRow[]; total: number; loading: boolean }) {
  return (
    <ReceiptCard className="p-5 h-full">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="led led--amber" />
          <span className="receipt-head">توزيع الفئات</span>
        </div>
        <span className="text-[11px] text-[var(--text2)] tab-nums">
          الإجمالي {formatNumber(total)}
        </span>
      </div>

      {loading ? (
        <Skeleton rows={5} className="h-3" />
      ) : rows.length === 0 ? (
        <EmptyState size="compact" icon={Package} title="لا توجد بيانات" />
      ) : (
        <>
          {/* The stacked bar */}
          <div className="flex h-3 mb-3 rounded-full overflow-hidden border border-[var(--border-2)]">
            {rows.map((d, i) => {
              const pct = total ? (d.value / total) * 100 : 0;
              return (
                <motion.div
                  key={d.label}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.7, delay: 0.1 + i * 0.06, ease: [0.22, 1, 0.36, 1] }}
                  style={{
                    width: `${pct}%`,
                    transformOrigin: '100% 50%',
                    background: TONE_PALETTE[i % TONE_PALETTE.length],
                  }}
                  title={`${d.label} — ${pct.toFixed(0)}%`}
                />
              );
            })}
          </div>
          {/* Legend rows */}
          <div className="flex flex-col gap-1.5">
            {rows.slice(0, 6).map((d, i) => {
              const pct = total ? (d.value / total) * 100 : 0;
              const color = TONE_PALETTE[i % TONE_PALETTE.length];
              return (
                <div key={d.label} className="flex items-center gap-2.5 text-[11.5px]">
                  <span className="w-2 h-2 rounded-full" style={{ background: color }} />
                  <span className="flex-1 truncate text-[var(--text2)] font-ar">{d.label}</span>
                  <span className="tab-nums" style={{ color }}>{pct.toFixed(0)}%</span>
                  <span className="tab-nums text-[var(--text3)] w-16 text-end">
                    {formatNumber(d.value)}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </ReceiptCard>
  );
}

// ─── Top movers — ranked list with progress bars ────────────────────────

function TopMoversCard({ rows, loading }: { rows: PerformanceRow[]; loading: boolean }) {
  const below = rows.filter((p) => p.sales < p.target).length;
  return (
    <ReceiptCard className="p-5 h-full">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="led led--green" />
          <span className="receipt-head">الأكثر حركة</span>
        </div>
        {below > 0 && (
          <span className="flex items-center gap-1 text-[10px] text-[var(--yellow)]">
            <AlertTriangle size={10} />
            {formatNumber(below)} تحت الهدف
          </span>
        )}
      </div>

      {loading ? (
        <Skeleton rows={5} className="h-3" />
      ) : rows.length === 0 ? (
        <EmptyState size="compact" icon={Package} title="لا توجد بيانات" />
      ) : (
        <div className="flex flex-col gap-2.5">
          {rows.slice(0, 5).map((p, i) => {
            const ok = p.sales >= p.target;
            const pct = Math.min(100, (p.sales / Math.max(1, p.target)) * 100);
            return (
              <div key={p.name + i}>
                <div className="flex justify-between text-[11.5px] mb-1">
                  <span className="font-ar text-[var(--text1)] truncate flex items-center gap-1.5">
                    <span className="text-[var(--text3)] tab-nums">{String(i + 1).padStart(2, '0')}</span>
                    {p.name}
                  </span>
                  <span className="tab-nums text-[var(--text2)]">
                    {p.sales} / {p.target}
                  </span>
                </div>
                <div className="h-[6px] bg-[var(--card-2)] rounded-full overflow-hidden border border-[var(--border-2)]">
                  <motion.div
                    className="h-full rounded-full"
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.8, delay: 0.15 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
                    style={{ background: ok ? 'var(--green)' : 'var(--yellow)' }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </ReceiptCard>
  );
}

// ─── Monthly revenue ────────────────────────────────────────────────────

function MonthlyCard({ rows }: { rows: MonthlyRow[] }) {
  const max = Math.max(1, ...rows.map((m) => m.revenue));
  return (
    <ReceiptCard className="p-5 h-full">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="led led--blue" />
          <span className="receipt-head">الإيراد الشهري</span>
        </div>
        <span className="text-[10px] text-[var(--text3)]">آخر ٧ أشهر</span>
      </div>

      {rows.length === 0 ? (
        <Skeleton rows={5} className="h-3" />
      ) : (
        <div className="flex flex-col gap-1.5">
          {rows.slice(-7).map((m, i, arr) => {
            const pct = Math.max(2, (m.revenue / max) * 100);
            const isLast = i === arr.length - 1;
            return (
              <div key={m.month} className="flex items-center gap-3 text-[11px]">
                <span className="w-12 text-[var(--text3)] tab-nums">{m.month}</span>
                <div className="flex-1 h-[7px] bg-[var(--card-2)] rounded-full overflow-hidden">
                  <motion.div
                    className="h-full rounded-full"
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.8, delay: 0.15 + i * 0.06, ease: [0.22, 1, 0.36, 1] }}
                    style={{ background: isLast ? 'var(--blue)' : 'var(--border-strong)' }}
                  />
                </div>
                <span
                  className="w-16 text-end tab-nums"
                  style={{ color: isLast ? 'var(--blue)' : 'var(--text2)' }}
                >
                  {formatNumber(m.revenue)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </ReceiptCard>
  );
}

// ─── Recent transactions ────────────────────────────────────────────────

function RecentTransactions({ invoices, loading }: { invoices: Invoice[]; loading: boolean }) {
  return (
    <ReceiptCard className="px-5 pt-5 pb-4">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="led led--green" />
          <span className="receipt-head">أحدث العمليات</span>
        </div>
        <span className="text-[10px] text-[var(--text3)]">
          آخر {formatNumber(invoices.length)} عمليات
        </span>
      </div>

      {loading ? (
        <Skeleton rows={5} className="h-4" />
      ) : invoices.length === 0 ? (
        <EmptyState size="compact" icon={Receipt} title="لا توجد فواتير بعد" />
      ) : (
        <div className="flex flex-col">
          {/* Column header */}
          <div className="grid grid-cols-[110px_1fr_110px_90px_120px] gap-3 receipt-head pb-2 border-b border-[var(--border-2)]">
            <span>الرقم</span>
            <span>العميل</span>
            <span className="text-end">الإجمالي</span>
            <span className="text-end">التكلفة</span>
            <span className="text-end">الوقت والحالة</span>
          </div>
          {invoices.map((inv) => {
            const stTone =
              inv.status === 'paid'    ? 'var(--green)' :
              inv.status === 'pending' ? 'var(--yellow)' :
              inv.status === 'overdue' ? 'var(--red)'   :
                                         'var(--text3)';
            return (
              <div
                key={inv.id}
                className="grid grid-cols-[110px_1fr_110px_90px_120px] gap-3 py-2.5 border-b border-[var(--border-2)] last:border-0 text-[12px] items-center transition-colors hover:bg-[#faf9f5] rounded-lg -mx-2 px-2"
              >
                <span className="tab-nums" style={{ color: 'var(--brand)' }}>
                  {inv.code}
                </span>
                <span className="font-ar text-[var(--text1)] truncate">{inv.customer}</span>
                <span className="text-end tab-nums text-[var(--text1)]">
                  {formatMoney(inv.subtotal)}
                </span>
                <span className="text-end tab-nums text-[var(--text2)]">
                  {inv.cogs ? formatMoney(inv.cogs) : '—'}
                </span>
                <span className="text-end flex items-center justify-end gap-2">
                  <span className="text-[var(--text3)]">{formatRelative(inv.issued_at)}</span>
                  <span className="led led--steady" style={{ color: stTone }} />
                </span>
              </div>
            );
          })}

          <hr className="receipt-divider" />

          <div className="grid grid-cols-[110px_1fr_110px_90px_120px] gap-3 pt-2 text-[12px] items-center">
            <span className="receipt-head">الإجمالي</span>
            <span />
            <span className="text-end tab-nums font-bold" style={{ color: 'var(--brand)' }}>
              {formatMoney(invoices.reduce((s, i) => s + i.subtotal, 0))}
            </span>
            <span className="text-end tab-nums text-[var(--text2)]">
              {formatMoney(invoices.reduce((s, i) => s + (i.cogs || 0), 0))}
            </span>
            <span />
          </div>
        </div>
      )}
    </ReceiptCard>
  );
}
