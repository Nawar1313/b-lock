import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  Receipt, Plus, Printer, Share2, X, CheckCircle2, Ban, FileText,
} from 'lucide-react';
import { api } from '@/api/client';
import { apiError } from '@/api/errors';
import { toast } from '@/store/toast';
import { useAuthStore } from '@/store/auth';
import { CashierModal } from '@/components/forms/CashierModal';
import { InvoicePrintView } from '@/components/forms/InvoicePrintView';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Chip } from '@/components/ui/Chip';
import { PAGE_THEMES } from '@/utils/theme';
import { formatDateTime, formatMoney, formatTime } from '@/utils/format';
import type { Invoice } from '@/types';

const theme = PAGE_THEMES.invoices;

const STATUS: Record<Invoice['status'], { label: string; color: string }> = {
  paid:      { label: 'مدفوع',  color: 'var(--green)' },
  pending:   { label: 'معلق',   color: 'var(--yellow)' },
  overdue:   { label: 'متأخر',  color: 'var(--red)' },
  cancelled: { label: 'ملغي',   color: 'var(--text3)' },
};

export default function Invoices() {
  const role = useAuthStore((s) => s.user?.role);
  const canCashier = role === 'admin' || role === 'manager' || role === 'cashier';
  const canManage = role === 'admin' || role === 'manager';
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [filter, setFilter] = useState<'' | Invoice['status']>('');
  const [creating, setCreating] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  // ?new=1 from the command palette opens the cashier directly.
  useEffect(() => {
    if (params.get('new') === '1' && canCashier) {
      setCreating(true);
      params.delete('new');
      setParams(params, { replace: true });
    }
  }, [params, canCashier, setParams]);

  // 'N' shortcut: new invoice from this page only (handled here so it
  // doesn't conflict with the global navigation shortcuts).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const inField = /^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName || '') || t?.isContentEditable;
      if (!inField && e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey && canCashier) {
        e.preventDefault();
        setCreating(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canCashier]);

  const { data: list = [], isLoading } = useQuery<Invoice[]>({
    queryKey: ['invoices', filter],
    queryFn: async () => (await api.get('/invoices', { params: { status: filter } })).data,
  });

  const { data: detail } = useQuery<Invoice>({
    queryKey: ['invoice', selectedId],
    queryFn: async () => (await api.get(`/invoices/${selectedId}`)).data,
    enabled: !!selectedId,
  });

  const { data: cfg = {} } = useQuery<Record<string, string>>({
    queryKey: ['settings'],
    queryFn: async () => (await api.get('/settings')).data,
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: number; status: Invoice['status'] }) =>
      api.patch(`/invoices/${id}/status`, { status }),
    onSuccess: () => {
      toast.success('تم تحديث حالة الفاتورة');
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['invoice', selectedId] });
      qc.invalidateQueries({ queryKey: ['sales/summary', 'week'] });
      setConfirmCancel(false);
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const handlePrint = () => window.print();

  async function handleShare() {
    if (!detail) return;
    const text = [
      `فاتورة ${detail.code}`,
      `العميل: ${detail.customer}`,
      `التاريخ: ${formatDateTime(detail.issued_at)}`,
      `الإجمالي: ${formatMoney(detail.total)}`,
      detail.items?.map((it) => `• ${it.product?.name || `#${it.product_id}`} ×${it.qty}`).join('\n') || '',
    ].join('\n');
    try {
      if (navigator.share) {
        await navigator.share({ title: `فاتورة ${detail.code}`, text });
      } else {
        await navigator.clipboard.writeText(text);
        toast.info('تم نسخ الفاتورة إلى الحافظة');
      }
    } catch {
      /* user cancelled — silent */
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={Receipt}
        title="الفواتير"
        subtitle="كل عمليات البيع، فلترة سريعة، وطباعة فورية"
        theme={theme}
        actions={canCashier ? (
          <button className="btn-primary" onClick={() => setCreating(true)}>
            <Plus size={15} /> فاتورة جديدة
            <kbd className="kbd ms-1">N</kbd>
          </button>
        ) : undefined}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 flex flex-col gap-3">
          {/* Filter chips */}
          <div className="card3d p-3 flex flex-wrap gap-1.5 items-center">
            <span className="text-[11.5px] text-[var(--text3)] font-medium ms-1 me-2">الحالة</span>
            {([
              ['', 'الكل'],
              ['paid', 'مدفوع'],
              ['pending', 'معلق'],
              ['overdue', 'متأخر'],
              ['cancelled', 'ملغي'],
            ] as const).map(([v, l]) => (
              <Chip
                key={v}
                active={filter === v}
                color={v ? STATUS[v as Invoice['status']]?.color : theme.color}
                onClick={() => setFilter(v as any)}
              >
                {l}
              </Chip>
            ))}
          </div>

          {/* Cards */}
          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="card3d p-4">
                  <Skeleton className="h-4 w-20 mb-3" />
                  <Skeleton className="h-3 w-32 mb-2" />
                  <Skeleton className="h-7 w-28 mt-4" />
                </div>
              ))}
            </div>
          ) : list.length === 0 ? (
            <div className="card3d">
              <EmptyState
                icon={FileText}
                title={filter ? 'لا توجد فواتير بهذه الحالة' : 'لا توجد فواتير بعد'}
                description={filter ? 'جرّب فلتراً مختلفاً.' : 'أصدر فاتورتك الأولى لتبدأ.'}
                action={canCashier && !filter ? { label: '+ فاتورة جديدة', onClick: () => setCreating(true) } : undefined}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {list.map((inv) => {
                const st = STATUS[inv.status];
                const active = selectedId === inv.id;
                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => setSelectedId(inv.id)}
                    className={`card3d is-interactive p-4 text-right transition-all ${
                      active ? 'ring-2 ring-[var(--accent)]' : ''
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div className="tab-nums font-bold text-[15px]">{inv.code}</div>
                      <span className="badge" style={{ background: `${st.color}1a`, color: st.color, border: `1px solid ${st.color}40` }}>
                        {st.label}
                      </span>
                    </div>
                    <div className="text-[13px] mt-2 truncate">{inv.customer}</div>
                    <div className="text-[10.5px] text-[var(--text3)] tab-nums mt-0.5">{formatTime(inv.issued_at)}</div>
                    <div className="tab-nums font-bold text-[22px] mt-3" style={{ color: theme.color, textShadow: `0 0 24px ${theme.glow}` }}>
                      {formatMoney(inv.total)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Detail panel */}
        <div className="card3d p-5 sticky top-0 self-start max-h-[calc(100vh-3rem)] overflow-y-auto">
          {detail ? (
            <>
              <div className="flex justify-between items-center mb-3">
                <div>
                  <div className="tab-nums font-bold text-[18px]">{detail.code}</div>
                  <div className="text-[10.5px] text-[var(--text3)]">تفاصيل الفاتورة</div>
                </div>
                <button type="button" onClick={() => setSelectedId(null)} className="icon-btn" aria-label="إغلاق">
                  <X size={14} />
                </button>
              </div>

              <div className="flex flex-col gap-2 pb-4 mb-3 border-b border-[var(--border-2)]">
                <div className="flex justify-between text-[12.5px]">
                  <span className="text-[var(--text3)]">العميل</span>
                  <span className="font-medium">{detail.customer}</span>
                </div>
                <div className="flex justify-between text-[12.5px]">
                  <span className="text-[var(--text3)]">التاريخ</span>
                  <span className="tab-nums">{formatDateTime(detail.issued_at)}</span>
                </div>
                <div className="flex justify-between text-[12.5px] items-center">
                  <span className="text-[var(--text3)]">الحالة</span>
                  <span className="badge" style={{
                    background: `${STATUS[detail.status].color}1a`,
                    color: STATUS[detail.status].color,
                    border: `1px solid ${STATUS[detail.status].color}40`,
                  }}>{STATUS[detail.status].label}</span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5 text-[12.5px] pb-3 mb-3 border-b border-[var(--border-2)]">
                {detail.items?.map((it) => (
                  <div key={it.id} className="flex justify-between">
                    <span className="truncate">{it.product?.name || `#${it.product_id}`} <span className="text-[var(--text3)]">×{it.qty}</span></span>
                    <span className="tab-nums">{it.line_total.toFixed(2)}</span>
                  </div>
                ))}
                {!detail.items?.length && <div className="text-[var(--text3)]">لا توجد عناصر</div>}
              </div>

              <div className="flex flex-col gap-1.5 text-[12.5px]">
                <div className="flex justify-between text-[var(--text2)]"><span>المجموع</span><span className="tab-nums">{detail.subtotal.toFixed(2)}</span></div>
                <div className="flex justify-between text-[var(--text2)]"><span>الضريبة</span><span className="tab-nums">{detail.tax.toFixed(2)}</span></div>
                <div className="flex justify-between text-[15px] font-bold pt-2 border-t border-[var(--border-2)]">
                  <span>الإجمالي</span>
                  <span className="tab-nums" style={{ color: theme.color }}>{formatMoney(detail.total)}</span>
                </div>
              </div>

              {canManage && detail.status !== 'cancelled' && (
                <div className="flex gap-2 mt-4">
                  {detail.status !== 'paid' && (
                    <button
                      className="btn-ghost flex-1 !text-[12px]"
                      onClick={() => updateStatus.mutate({ id: detail.id, status: 'paid' })}
                      disabled={updateStatus.isPending}
                    >
                      <CheckCircle2 size={13} /> تعليم كمدفوع
                    </button>
                  )}
                  <button
                    className="btn-danger flex-1 !text-[12px]"
                    onClick={() => setConfirmCancel(true)}
                    disabled={updateStatus.isPending}
                  >
                    <Ban size={13} /> إلغاء
                  </button>
                </div>
              )}

              <div className="flex gap-2 mt-3">
                <button className="btn-ghost flex-1" onClick={handlePrint}>
                  <Printer size={14} /> طباعة
                </button>
                <button className="btn-primary flex-1 !py-2" onClick={handleShare}>
                  <Share2 size={14} /> مشاركة
                </button>
              </div>

              <InvoicePrintView
                invoice={detail}
                storeName={cfg.store_name}
                storeAddress={cfg.store_address}
                storePhone={cfg.store_phone}
              />
            </>
          ) : (
            <EmptyState
              size="compact"
              icon={Receipt}
              title="اختر فاتورة"
              description="اختر فاتورة من القائمة لعرض التفاصيل والإجراءات."
            />
          )}
        </div>
      </div>

      <CashierModal open={creating} onClose={() => setCreating(false)} />
      <ConfirmDialog
        open={confirmCancel}
        title="إلغاء الفاتورة"
        message={`هل تريد إلغاء الفاتورة ${detail?.code}؟ سيتم تحديث الحالة إلى "ملغي".`}
        destructive
        confirmLabel="نعم، ألغِ"
        busy={updateStatus.isPending}
        onCancel={() => setConfirmCancel(false)}
        onConfirm={() => detail && updateStatus.mutate({ id: detail.id, status: 'cancelled' })}
      />
    </div>
  );
}
