import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Sparkles, Pencil, Eye, Trash2, Users, Calendar, Tag } from 'lucide-react';
import { api } from '@/api/client';
import { apiError } from '@/api/errors';
import { toast } from '@/store/toast';
import { useAuthStore } from '@/store/auth';
import { PromotionFormModal } from '@/components/forms/PromotionFormModal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { PAGE_THEMES } from '@/utils/theme';
import { formatDateShort, formatNumber } from '@/utils/format';
import type { Promotion } from '@/types';

const theme = PAGE_THEMES.promotions;

const STATUS: Record<Promotion['status'], { label: string; color: string }> = {
  active:    { label: 'نشط',    color: 'var(--green)' },
  scheduled: { label: 'مجدول',  color: 'var(--yellow)' },
  expired:   { label: 'منتهي',  color: 'var(--text3)' },
  draft:     { label: 'مسودة',  color: 'var(--accent2)' },
};

const TYPE_LABEL: Record<Promotion['type'], string> = {
  percent:       'خصم %',
  fixed:         'خصم ثابت',
  bundle:        'باقة',
  free_shipping: 'شحن مجاني',
};

export default function Promotions() {
  const role = useAuthStore((s) => s.user?.role);
  const canWrite = role === 'admin' || role === 'manager';
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Promotion | undefined>();
  const [viewing, setViewing] = useState<Promotion | null>(null);
  const [deleting, setDeleting] = useState<Promotion | null>(null);

  // Allow ?new=1 from FAB / Cmd+K to auto-open the create modal.
  useEffect(() => {
    if (params.get('new') === '1' && canWrite) {
      setCreating(true);
      params.delete('new');
      setParams(params, { replace: true });
    }
  }, [params, canWrite, setParams]);

  const { data: list = [], isLoading } = useQuery<Promotion[]>({
    queryKey: ['promotions'],
    queryFn: async () => (await api.get('/promotions')).data,
  });

  const del = useMutation({
    mutationFn: (id: number) => api.delete(`/promotions/${id}`),
    onSuccess: () => {
      toast.success('تم حذف العرض');
      qc.invalidateQueries({ queryKey: ['promotions'] });
      setDeleting(null);
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={Sparkles}
        title="العروض الترويجية"
        subtitle="استرعِ انتباه عملائك بعروض ذكية مصمّمة بلمسة AI"
        theme={theme}
        actions={canWrite ? (
          <button
            type="button"
            className="btn-primary"
            style={{ animation: 'glowBeat 3s ease infinite' }}
            onClick={() => setCreating(true)}
          >
            <Sparkles size={15} /> إنشاء عرض ذكي
          </button>
        ) : undefined}
      />

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card3d p-5">
              <Skeleton className="h-5 w-40 mb-3" />
              <Skeleton className="h-3 w-full mb-2" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="card3d">
          <EmptyState
            icon={Sparkles}
            title="لا توجد عروض بعد"
            description="ابدأ بإطلاق عرضك الأول لزيادة المبيعات. يمكن للمساعد الذكي اقتراح القيم تلقائياً."
            action={canWrite ? { label: '+ إنشاء عرض', onClick: () => setCreating(true) } : undefined}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {list.map((p) => {
            const st = STATUS[p.status];
            const valueStr =
              p.type === 'percent' ? `${p.value}%` :
              p.type === 'fixed'   ? `${p.value} ر.س` :
              p.type === 'bundle'  ? '1+2' : 'مجاني';
            return (
              <div key={p.id} className="card3d p-5 flex flex-col gap-3 relative overflow-hidden">
                <div className="absolute -top-12 -end-12 w-32 h-32 rounded-full blur-3xl pointer-events-none" style={{ background: theme.color, opacity: 0.10 }} />

                <div className="relative flex justify-between items-start gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl grid place-items-center shrink-0" style={{ background: `${theme.color}1f`, color: theme.color }}>
                      <Sparkles size={16} />
                    </div>
                    <div className="text-[14.5px] font-bold truncate">{p.name}</div>
                  </div>
                  <span className="badge shrink-0" style={{ background: `${st.color}1a`, color: st.color, border: `1px solid ${st.color}40` }}>
                    {st.label}
                  </span>
                </div>

                <div className="relative grid grid-cols-3 gap-2">
                  {[
                    { icon: Tag,      label: 'النوع',  value: TYPE_LABEL[p.type], hero: false },
                    { icon: Sparkles, label: 'القيمة', value: valueStr,           hero: true },
                    { icon: Tag,      label: 'الفئة',  value: p.target_category || 'عام', hero: false },
                  ].map((m) => (
                    <div
                      key={m.label}
                      className="rounded-xl px-3 py-2 border"
                      style={m.hero
                        ? { background: `${theme.color}12`, borderColor: `${theme.color}35` }
                        : { background: 'var(--card-2)', borderColor: 'var(--border-2)' }}
                    >
                      <div className="text-[9.5px] text-[var(--text3)] flex items-center gap-1"><m.icon size={9} /> {m.label}</div>
                      <div
                        className={`mt-0.5 truncate font-bold ${m.hero ? 'tab-nums text-[15px]' : 'text-[12.5px]'}`}
                        style={m.hero ? { color: theme.color, textShadow: `0 0 18px ${theme.glow}` } : undefined}
                      >
                        {m.value}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="relative flex justify-between items-center gap-2">
                  <div className="flex items-center gap-3 text-[11px] text-[var(--text3)]">
                    <span className="flex items-center gap-1"><Users size={11} /> {formatNumber(p.reach)} مستفيد</span>
                    <span className="flex items-center gap-1 tab-nums"><Calendar size={11} /> {formatDateShort(p.expires_at)}</span>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <button className="icon-btn" onClick={() => setViewing(p)} aria-label="تفاصيل" title="تفاصيل">
                      <Eye size={13} />
                    </button>
                    {canWrite && (
                      <>
                        <button className="icon-btn" onClick={() => setEditing(p)} aria-label="تعديل" title="تعديل">
                          <Pencil size={13} />
                        </button>
                        <button className="icon-btn is-danger" onClick={() => setDeleting(p)} aria-label="حذف" title="حذف">
                          <Trash2 size={13} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <PromotionFormModal open={creating} onClose={() => setCreating(false)} />
      <PromotionFormModal open={!!editing} onClose={() => setEditing(undefined)} promotion={editing} />
      <ConfirmDialog
        open={!!deleting}
        title="حذف العرض"
        message={`هل تريد حذف العرض "${deleting?.name}"؟`}
        destructive
        busy={del.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate(deleting.id)}
      />
      <Modal open={!!viewing} onClose={() => setViewing(null)} title={`تفاصيل العرض · ${viewing?.name || ''}`}>
        {viewing && (
          <div className="flex flex-col gap-3 text-[13px]">
            <Row label="الاسم" value={viewing.name} />
            <Row label="النوع" value={TYPE_LABEL[viewing.type]} />
            <Row label="القيمة" value={viewing.type === 'percent' ? `${viewing.value}%` : `${viewing.value}`} />
            <Row label="الفئة المستهدفة" value={viewing.target_category || '—'} />
            <Row label="الحالة" value={STATUS[viewing.status].label} />
            <Row label="عدد المستفيدين" value={formatNumber(viewing.reach)} />
            <Row label="يبدأ" value={formatDateShort(viewing.starts_at)} />
            <Row label="ينتهي" value={formatDateShort(viewing.expires_at)} />
          </div>
        )}
      </Modal>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between border-b border-[var(--border-2)] pb-2.5">
      <span className="text-[var(--text3)]">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
