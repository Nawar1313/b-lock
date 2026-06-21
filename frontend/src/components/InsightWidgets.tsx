import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowLeft, AlertTriangle, PackageX, TrendingUp, Sparkles } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { api } from '@/api/client';
import { ReceiptCard } from '@/components/pos/ReceiptCard';
import { Skeleton } from '@/components/ui/Skeleton';
import { CountUp } from '@/components/ui/CountUp';
import { formatMoney, formatNumber, formatRelative } from '@/utils/format';
import type { ExpiringLot, Product, FinanceSummary, InsightReport } from '@/types';

// ─── Three flat stat slips for the dashboard side column ───────────────

export function ExpiringSoonCard() {
  const { data, isLoading } = useQuery<ExpiringLot[]>({
    queryKey: ['lots/expiring', 30],
    queryFn: async () => (await api.get('/lots/expiring', { params: { days: 30 } })).data,
  });
  const lots = data ?? [];
  const total = lots.length;
  const value = lots.reduce((s, l) => s + l.value_at_risk, 0);
  return (
    <Stat
      to="/inventory"
      tone="red"
      icon={AlertTriangle}
      label="قاربت على الانتهاء"
      value={total}
      hint={total > 0 ? `${formatMoney(value)} قيمة معرّضة للخطر` : 'لا توجد دفعات تنتهي خلال ٣٠ يوماً'}
      loading={isLoading}
    />
  );
}

export function ReorderNowCard() {
  const { data, isLoading } = useQuery<Product[]>({
    queryKey: ['products', '', ''],
    queryFn: async () => (await api.get('/products')).data,
  });
  const products = data ?? [];
  const need = products.filter((p) => p.status !== 'good');
  const out = need.filter((p) => p.status === 'out').length;
  return (
    <Stat
      to="/inventory?status=low"
      tone="amber"
      icon={PackageX}
      label="تحتاج إعادة طلب"
      value={need.length}
      hint={out > 0 ? `${formatNumber(out)} أصناف نفدت بالكامل` : 'أصناف تحت الحد الأدنى للمخزون'}
      loading={isLoading}
    />
  );
}

export function TodayMarginCard() {
  const { data, isLoading } = useQuery<FinanceSummary>({
    queryKey: ['finance/summary', 'day'],
    queryFn: async () => (await api.get('/finance/summary', { params: { period: 'day' } })).data,
  });
  return (
    <Stat
      to="/sales"
      tone="green"
      icon={TrendingUp}
      label="هامش الربح اليوم"
      value={data?.gross_margin_pct ?? 0}
      suffix="%"
      decimal
      hint={data ? `إجمالي الربح ${formatMoney(data.gross_profit)}` : '...'}
      loading={isLoading}
    />
  );
}

// ─── Latest AI insight — a wide note slip ───────────────────────────────

export function LatestInsightCard() {
  const { data, isLoading } = useQuery<InsightReport[]>({
    queryKey: ['insights', '', 1],
    queryFn: async () => (await api.get('/insights', { params: { status: 'ready', limit: 1 } })).data,
    refetchInterval: 10_000,
  });
  const reports = data ?? [];
  const r = reports[0];

  return (
    <Link to="/insights" className="block group">
      <ReceiptCard tone="blue" className="px-5 py-4">
        <div className="flex items-start gap-4">
          <div
            className="w-10 h-10 grid place-items-center shrink-0"
            style={{
              background: 'var(--blue)',
              color: '#ffffff',
              clipPath: 'polygon(10px 0, 100% 0, 100% 100%, 0 100%, 0 10px)',
            }}
          >
            <Sparkles size={16} strokeWidth={2} />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="receipt-head">أحدث تحليل ذكي</span>
              {r && (
                <span className="text-[10px] text-[var(--text3)]">
                  · {formatRelative(r.created_at)}
                </span>
              )}
            </div>

            {isLoading ? (
              <Skeleton rows={2} className="h-3" />
            ) : !r ? (
              <div className="text-[12.5px] text-[var(--text2)]">
                لا توجد تقارير بعد — أنشئ تقريرك الأول من صفحة التقارير الذكية.
              </div>
            ) : (
              <div className="text-[12.5px] text-[var(--text1)] leading-relaxed line-clamp-2">
                {r.summary || 'التقرير جاهز — اضغط للاطلاع عليه.'}
              </div>
            )}
          </div>

          <ArrowLeft
            size={14}
            className="text-[var(--text3)] shrink-0 mt-2 transition-transform group-hover:-translate-x-1"
          />
        </div>
      </ReceiptCard>
    </Link>
  );
}

// ─── Stat building block ───────────────────────────────────────────────

function Stat({
  to, tone, icon: Icon, label, value, hint, loading, suffix, decimal,
}: {
  to: string;
  tone: 'red' | 'amber' | 'green';
  icon: LucideIcon;
  label: string;
  value: number;
  hint: string;
  loading: boolean;
  suffix?: string;
  decimal?: boolean;
}) {
  const toneVar = tone === 'red'
    ? 'var(--red)'
    : tone === 'amber'
      ? 'var(--yellow)'
      : 'var(--green)';

  return (
    <Link to={to} className="block group h-full">
      <ReceiptCard tone={tone} className="h-full">
        <div className="px-4 py-3.5 flex items-center gap-3.5">
          <div
            className="w-10 h-10 grid place-items-center shrink-0"
            style={{
              background: toneVar,
              color: '#ffffff',
              clipPath: 'polygon(10px 0, 100% 0, 100% 100%, 0 100%, 0 10px)',
            }}
          >
            <Icon size={17} strokeWidth={2} />
          </div>

          <div className="flex-1 min-w-0">
            <div className="text-[12px] font-display font-bold text-[var(--text1)]">{label}</div>
            <div className="text-[10.5px] text-[var(--text3)] truncate mt-0.5">{hint}</div>
          </div>

          <div className="flex items-baseline gap-0.5 shrink-0" dir="ltr">
            <span
              className="tab-nums font-bold"
              style={{ fontSize: 26, color: 'var(--text1)', lineHeight: 1 }}
            >
              {loading ? '--' : <CountUp to={value} duration={700} decimals={decimal ? 1 : 0} />}
            </span>
            {suffix && (
              <span className="tab-nums text-[13px] font-semibold" style={{ color: 'var(--text3)' }}>
                {suffix}
              </span>
            )}
          </div>
        </div>
      </ReceiptCard>
    </Link>
  );
}
