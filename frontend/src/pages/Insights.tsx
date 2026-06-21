import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Sparkles, RefreshCw, BarChart3, AlertTriangle, TrendingDown, Wallet, PackageX, Users, Calendar } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { api } from '@/api/client';
import { apiError } from '@/api/errors';
import { toast } from '@/store/toast';
import { useAuthStore } from '@/store/auth';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Chip } from '@/components/ui/Chip';
import { PAGE_THEMES } from '@/utils/theme';
import { formatRelative } from '@/utils/format';
import type { InsightReport, ReportKind } from '@/types';

const theme = PAGE_THEMES.insights;

interface KindMeta {
  label: string;
  icon: LucideIcon;
  color: string;
  desc: string;
}

const KIND_META: Record<ReportKind, KindMeta> = {
  daily_close:   { label: 'إقفال اليوم',     icon: Calendar,     color: '#7b4a9e', desc: 'الإيرادات والتكلفة وهامش الربح اليومي' },
  weekly_sales:  { label: 'مبيعات الأسبوع',  icon: BarChart3,    color: '#41699c', desc: 'ملخص المبيعات الأسبوعي والمنتجات الأعلى' },
  reorder:       { label: 'مقترحات إعادة الطلب', icon: PackageX, color: '#b07514', desc: 'منتجات تحت الحد الأدنى تحتاج إلى شراء' },
  expiring_lots: { label: 'تنبيهات الصلاحية', icon: AlertTriangle, color: '#c54632', desc: 'دفعات قاربت على الانتهاء وقيمتها بالخطر' },
  slow_movers:   { label: 'بطيئة الحركة',    icon: TrendingDown, color: '#6a6f5c', desc: 'منتجات بمخزون عالٍ وحركة بيع منخفضة' },
  vendor_spend:  { label: 'إنفاق الموردين',  icon: Users,        color: '#2e6f63', desc: 'توزيع المدفوعات على الموردين' },
  cash_flow:     { label: 'التدفق النقدي',   icon: Wallet,       color: '#3a7d44', desc: 'النقد الداخل (مبيعات) مقابل الخارج (شحنات)' },
};

const ALL_KINDS: ReportKind[] = [
  'daily_close', 'weekly_sales', 'reorder',
  'expiring_lots', 'slow_movers', 'vendor_spend', 'cash_flow',
];

export default function Insights() {
  const role = useAuthStore((s) => s.user?.role);
  const canTrigger = role === 'admin' || role === 'manager';
  const qc = useQueryClient();

  const [filter, setFilter] = useState<ReportKind | ''>('');

  const { data: reports = [], isLoading } = useQuery<InsightReport[]>({
    queryKey: ['insights', filter],
    queryFn: async () =>
      (await api.get('/insights', { params: filter ? { kind: filter } : {} })).data,
    refetchInterval: 5_000, // pick up new ready reports the scheduler writes
  });

  const regen = useMutation({
    mutationFn: (kind: ReportKind) => api.post(`/insights/${kind}/regenerate`),
    onSuccess: () => {
      toast.success('تم طلب التقرير — سيظهر خلال ثوانٍ');
      qc.invalidateQueries({ queryKey: ['insights'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const grouped = useMemo(() => {
    const by: Record<string, InsightReport[]> = {};
    reports.forEach((r) => {
      const dayKey = r.created_at.slice(0, 10);
      (by[dayKey] ||= []).push(r);
    });
    return Object.entries(by).sort(([a], [b]) => (a < b ? 1 : -1));
  }, [reports]);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={Sparkles}
        title="التقارير الذكية"
        subtitle="تحليلات يومية وأسبوعية يولّدها الذكاء الاصطناعي تلقائياً"
        theme={theme}
      />

      {/* Quick generate row — manager+ */}
      {canTrigger && (
        <div className="card3d p-4">
          <div className="text-[12px] text-[var(--text2)] font-medium mb-3">توليد تقرير الآن</div>
          <div className="flex flex-wrap gap-2">
            {ALL_KINDS.map((k) => {
              const m = KIND_META[k];
              const Icon = m.icon;
              return (
                <button
                  key={k}
                  type="button"
                  className="px-3 py-2 rounded-xl text-[12px] flex items-center gap-2 border transition-all hover:scale-[1.02]"
                  style={{
                    background: `${m.color}12`,
                    borderColor: `${m.color}40`,
                    color: m.color,
                  }}
                  disabled={regen.isPending}
                  onClick={() => regen.mutate(k)}
                  title={m.desc}
                >
                  <Icon size={13} />
                  {m.label}
                  <RefreshCw size={11} className="opacity-50" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter bar */}
      <div className="card3d p-3 flex flex-wrap gap-1.5 items-center">
        <Chip active={filter === ''} color={theme.color} onClick={() => setFilter('')}>الكل</Chip>
        {ALL_KINDS.map((k) => (
          <Chip key={k} active={filter === k} color={KIND_META[k].color} onClick={() => setFilter(k)}>
            {KIND_META[k].label}
          </Chip>
        ))}
      </div>

      {/* Feed */}
      {isLoading ? (
        <div className="card3d p-5"><Skeleton rows={6} className="h-4" /></div>
      ) : reports.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="لا توجد تقارير بعد"
          description={canTrigger
            ? 'اضغط على أحد الأزرار أعلاه لتوليد أول تقرير، أو انتظر التشغيل المجدول.'
            : 'سيظهر هنا تقرير يومي تلقائي بمجرد توفر البيانات.'}
        />
      ) : (
        <div className="flex flex-col gap-5">
          {grouped.map(([day, items]) => (
            <motion.div
              key={day}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="flex flex-col gap-2.5"
            >
              <div className="text-[11px] text-[var(--text3)] tab-nums">{day}</div>
              {items.map((r) => <InsightCard key={r.id} report={r} />)}
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

function InsightCard({ report }: { report: InsightReport }) {
  const meta = KIND_META[report.kind];
  const Icon = meta?.icon ?? Sparkles;
  const color = meta?.color ?? theme.color;

  let body: any = null;
  try { body = report.body ? JSON.parse(report.body) : null; } catch { body = null; }

  return (
    <div className="card3d p-4 relative">
      <div
        className="absolute inset-y-3 inset-inline-start-0 w-[3px] rounded-full"
        style={{ background: color, boxShadow: `0 0 12px ${color}` }}
      />
      <div className="flex items-start gap-3">
        <div
          className="w-10 h-10 rounded-xl grid place-items-center shrink-0"
          style={{
            background: `linear-gradient(135deg, ${color}30, ${color}0a)`,
            border: `1px solid ${color}40`,
          }}
        >
          <Icon size={16} style={{ color }} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2 mb-1">
            <span className="font-bold text-[13.5px]">{meta?.label || report.kind}</span>
            <span className="text-[10.5px] text-[var(--text3)]">· {formatRelative(report.created_at)}</span>
            {report.status === 'pending' && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--card-2)] text-[var(--text3)]">
                قيد التوليد...
              </span>
            )}
            {report.status === 'failed' && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full text-[var(--red)] bg-[rgba(239,68,68,.12)]">
                فشل
              </span>
            )}
          </div>
          {report.summary ? (
            <div className="text-[12.5px] text-[var(--text2)] leading-relaxed whitespace-pre-wrap">
              {report.summary}
            </div>
          ) : report.status === 'pending' ? (
            <Skeleton rows={2} className="h-3" />
          ) : (
            <div className="text-[12px] text-[var(--text3)] italic">لا يوجد ملخص</div>
          )}
          {body && typeof body === 'object' && !Array.isArray(body) && (
            <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-2">
              {Object.entries(body).slice(0, 8).map(([k, v]) => (
                <div key={k} className="text-[11px]">
                  <div className="text-[var(--text3)] mb-0.5">{k}</div>
                  <div className="tab-nums font-bold" style={{ color }}>
                    {typeof v === 'number' ? v.toLocaleString() : String(v).slice(0, 40)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
