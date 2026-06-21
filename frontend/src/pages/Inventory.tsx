import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Package, Plus, Pencil, Trash2, Search, PackageOpen, AlertTriangle, AlertCircle, CheckCircle2 } from 'lucide-react';
import { api } from '@/api/client';
import { apiError } from '@/api/errors';
import { toast } from '@/store/toast';
import { useAuthStore } from '@/store/auth';
import { ProductFormModal } from '@/components/forms/ProductFormModal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { PageHeader } from '@/components/ui/PageHeader';
import { SkeletonRow, SkeletonKPI } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { StatCard } from '@/components/ui/StatCard';
import { Chip } from '@/components/ui/Chip';
import { PAGE_THEMES } from '@/utils/theme';
import { formatMoney, formatNumber } from '@/utils/format';
import type { Product } from '@/types';

const theme = PAGE_THEMES.inventory;

const STATUS_LABELS: Record<Product['status'], { label: string; color: string; icon: typeof CheckCircle2 }> = {
  good: { label: 'متوفر', color: 'var(--green)',  icon: CheckCircle2 },
  low:  { label: 'منخفض', color: 'var(--yellow)', icon: AlertTriangle },
  out:  { label: 'نفذ',   color: 'var(--red)',    icon: AlertCircle },
};

export default function Inventory() {
  const role = useAuthStore((s) => s.user?.role);
  const canWrite = role === 'admin' || role === 'manager';
  const [params, setParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'' | Product['status']>('');
  const [editing, setEditing] = useState<Product | undefined>();
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const qc = useQueryClient();

  // Allow ?new=1 from the command palette to auto-open the create form.
  useEffect(() => {
    if (params.get('new') === '1' && canWrite) {
      setCreating(true);
      params.delete('new');
      setParams(params, { replace: true });
    }
  }, [params, canWrite, setParams]);

  const { data: products = [], isLoading } = useQuery<Product[]>({
    queryKey: ['products', search, status],
    queryFn: async () => (await api.get('/products', { params: { search, status } })).data,
  });

  const del = useMutation({
    mutationFn: (id: number) => api.delete(`/products/${id}`),
    onSuccess: () => {
      toast.success('تم حذف المنتج');
      qc.invalidateQueries({ queryKey: ['products'] });
      setDeleting(null);
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const counts = products.reduce(
    (acc, p) => { acc.total++; acc[p.status]++; return acc; },
    { total: 0, good: 0, low: 0, out: 0 } as Record<string, number>,
  );

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={Package}
        title="المخزون"
        subtitle="جميع المنتجات وحالات التوفر"
        theme={theme}
        actions={canWrite ? (
          <button className="btn-primary" onClick={() => setCreating(true)}>
            <Plus size={15} /> إضافة منتج
          </button>
        ) : undefined}
      />

      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {isLoading ? (
          <><SkeletonKPI /><SkeletonKPI /><SkeletonKPI /><SkeletonKPI /></>
        ) : (
          [
            { label: 'إجمالي المنتجات', value: counts.total, color: theme.color,  icon: Package,      hint: 'جميع الأصناف المسجلة' },
            { label: 'متوفر',           value: counts.good,  color: '#3a7d44',    icon: CheckCircle2, hint: 'فوق الحد الأدنى' },
            { label: 'منخفض',           value: counts.low,   color: '#b07514',    icon: AlertTriangle, hint: 'يقترب من النفاد' },
            { label: 'نفذ',             value: counts.out,   color: '#c54632',    icon: AlertCircle,  hint: 'يحتاج طلباً عاجلاً' },
          ].map((k, i) => (
            <StatCard
              key={k.label}
              icon={k.icon}
              label={k.label}
              value={k.value}
              color={k.color}
              hint={k.hint}
              delay={i * 70}
            />
          ))
        )}
      </div>

      {/* Filters */}
      <div className="card3d p-3 flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute top-1/2 -translate-y-1/2 inset-inline-start-3 text-[var(--text3)]" />
          <input
            className="input ps-10"
            placeholder="ابحث بالاسم أو SKU..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {([
            ['', 'الكل', theme.color],
            ['good', 'متوفر', '#3a7d44'],
            ['low', 'منخفض', '#b07514'],
            ['out', 'نفذ', '#c54632'],
          ] as const).map(([v, l, c]) => (
            <Chip key={v} active={status === v} color={c} onClick={() => setStatus(v as any)}>
              {l}
            </Chip>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="card3d overflow-hidden">
        {isLoading ? (
          <>
            <div className="h-12 bg-[rgba(23,43,37,.55)]" />
            {Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} cols={canWrite ? 7 : 6} />)}
          </>
        ) : products.length === 0 ? (
          <EmptyState
            icon={PackageOpen}
            title={search || status ? 'لا توجد نتائج' : 'لا توجد منتجات بعد'}
            description={search || status
              ? 'جرّب تغيير البحث أو إزالة الفلاتر.'
              : 'ابدأ بإضافة منتجاتك الأولى لتفعيل المتجر.'}
            action={canWrite && !search && !status ? { label: '+ إضافة منتج', onClick: () => setCreating(true) } : undefined}
          />
        ) : (
          <table className="w-full text-[13px]">
            <thead className="text-[11px] text-[var(--text3)]">
              <tr>
                <th className="text-right px-4 py-3.5 font-medium">SKU</th>
                <th className="text-right px-4 py-3.5 font-medium">الاسم</th>
                <th className="text-right px-4 py-3.5 font-medium">الفئة</th>
                <th className="text-right px-4 py-3.5 font-medium">الكمية</th>
                <th className="text-right px-4 py-3.5 font-medium">السعر</th>
                <th className="text-right px-4 py-3.5 font-medium">المورد</th>
                <th className="text-right px-4 py-3.5 font-medium">الحالة</th>
                {canWrite && <th className="px-4 py-3.5 w-[100px]" />}
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const st = STATUS_LABELS[p.status];
                const Icon = st.icon;
                return (
                  <tr key={p.id} className="border-t border-[var(--border-2)] hover:bg-[rgba(251,191,36,.04)] transition-colors">
                    <td className="px-4 py-3 tab-nums text-[var(--text3)] text-[12px]">{p.sku}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-8 h-8 rounded-lg grid place-items-center font-bold text-[12px] shrink-0"
                          style={{ background: `${theme.color}1f`, color: theme.color }}
                        >
                          {p.name[0]}
                        </div>
                        <span className="font-medium">{p.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[var(--text2)]">{p.category}</td>
                    <td className="px-4 py-3 tab-nums">
                      <span className="font-bold">{formatNumber(p.quantity)}</span>
                      <span className="text-[var(--text3)] text-[10.5px] ms-1">/ {formatNumber(p.min_qty)}</span>
                    </td>
                    <td className="px-4 py-3 tab-nums font-medium">{formatMoney(p.price)}</td>
                    <td className="px-4 py-3 text-[var(--text2)] text-[12px]">{p.supplier}</td>
                    <td className="px-4 py-3">
                      <span
                        className="badge"
                        style={{ background: `${st.color}1a`, color: st.color, border: `1px solid ${st.color}40` }}
                      >
                        <Icon size={11} /> {st.label}
                      </span>
                    </td>
                    {canWrite && (
                      <td className="px-4 py-3">
                        <div className="flex gap-1.5">
                          <button className="icon-btn" onClick={() => setEditing(p)} aria-label="تعديل" title="تعديل">
                            <Pencil size={13} />
                          </button>
                          <button className="icon-btn is-danger" onClick={() => setDeleting(p)} aria-label="حذف" title="حذف">
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <ProductFormModal open={creating} onClose={() => setCreating(false)} />
      <ProductFormModal open={!!editing} onClose={() => setEditing(undefined)} product={editing} />
      <ConfirmDialog
        open={!!deleting}
        title="حذف المنتج"
        message={`هل أنت متأكد من حذف "${deleting?.name}"؟ لا يمكن التراجع عن هذا الإجراء.`}
        confirmLabel="حذف"
        destructive
        busy={del.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate(deleting.id)}
      />
    </div>
  );
}
