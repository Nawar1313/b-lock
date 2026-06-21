import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Truck, Plus, Pencil, Trash2, Search, Mail, Phone } from 'lucide-react';
import { api } from '@/api/client';
import { apiError } from '@/api/errors';
import { toast } from '@/store/toast';
import { useAuthStore } from '@/store/auth';
import { SupplierFormModal } from '@/components/forms/SupplierFormModal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { PageHeader } from '@/components/ui/PageHeader';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { PAGE_THEMES } from '@/utils/theme';
import type { Supplier } from '@/types';

const theme = PAGE_THEMES.suppliers;

export default function Suppliers() {
  const role = useAuthStore((s) => s.user?.role);
  const canWrite = role === 'admin' || role === 'manager';
  const qc = useQueryClient();

  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Supplier | undefined>();
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Supplier | null>(null);

  const { data: suppliers = [], isLoading } = useQuery<Supplier[]>({
    queryKey: ['suppliers', search],
    queryFn: async () => (await api.get('/suppliers', { params: { search } })).data,
  });

  const del = useMutation({
    mutationFn: (id: number) => api.delete(`/suppliers/${id}`),
    onSuccess: () => {
      toast.success('تم تعطيل المورد');
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      setDeleting(null);
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const visible = suppliers.filter((s) => s.is_active);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={Truck}
        title="الموردون"
        subtitle="إدارة جهات التوريد وشروط الدفع"
        theme={theme}
        actions={canWrite ? (
          <button className="btn-primary" onClick={() => setCreating(true)}>
            <Plus size={15} /> إضافة مورد
          </button>
        ) : undefined}
      />

      <div className="card3d p-3 flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute top-1/2 -translate-y-1/2 inset-inline-start-3 text-[var(--text3)]" />
          <input
            className="input ps-10"
            placeholder="ابحث بالاسم أو جهة الاتصال..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="card3d overflow-hidden">
        {isLoading ? (
          <>
            <div className="h-12 bg-[rgba(23,43,37,.55)]" />
            {Array.from({ length: 4 }).map((_, i) => <SkeletonRow key={i} cols={canWrite ? 5 : 4} />)}
          </>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={Truck}
            title={search ? 'لا توجد نتائج' : 'لا يوجد موردون بعد'}
            description={search
              ? 'جرّب تغيير كلمات البحث.'
              : 'أضف الموردين لتسجيل شحناتهم وتتبع التكاليف.'}
            action={canWrite && !search ? { label: '+ إضافة مورد', onClick: () => setCreating(true) } : undefined}
          />
        ) : (
          <table className="w-full text-[13px]">
            <thead className="text-[11px] text-[var(--text3)]">
              <tr>
                <th className="text-right px-4 py-3.5 font-medium">المورد</th>
                <th className="text-right px-4 py-3.5 font-medium">جهة الاتصال</th>
                <th className="text-right px-4 py-3.5 font-medium">التواصل</th>
                <th className="text-right px-4 py-3.5 font-medium">شروط الدفع</th>
                {canWrite && <th className="px-4 py-3.5 w-[100px]" />}
              </tr>
            </thead>
            <tbody>
              {visible.map((s) => (
                <tr key={s.id} className="border-t border-[var(--border-2)] hover:bg-[rgba(56,189,248,.04)] transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-8 h-8 rounded-lg grid place-items-center font-bold text-[12px] shrink-0"
                        style={{ background: `${theme.color}1f`, color: theme.color }}
                      >
                        {s.name[0]}
                      </div>
                      <span className="font-medium">{s.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-[var(--text2)]">{s.contact_name || '—'}</td>
                  <td className="px-4 py-3 text-[var(--text2)] text-[12px] font-en">
                    <div className="flex flex-col gap-0.5">
                      {s.contact_email && (
                        <span className="flex items-center gap-1.5"><Mail size={11} />{s.contact_email}</span>
                      )}
                      {s.contact_phone && (
                        <span className="flex items-center gap-1.5"><Phone size={11} />{s.contact_phone}</span>
                      )}
                      {!s.contact_email && !s.contact_phone && '—'}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="badge" style={{ background: `${theme.color}1a`, color: theme.color, border: `1px solid ${theme.color}40` }}>
                      {s.payment_terms || '—'}
                    </span>
                  </td>
                  {canWrite && (
                    <td className="px-4 py-3">
                      <div className="flex gap-1.5">
                        <button className="icon-btn" onClick={() => setEditing(s)} aria-label="تعديل" title="تعديل">
                          <Pencil size={13} />
                        </button>
                        <button className="icon-btn is-danger" onClick={() => setDeleting(s)} aria-label="تعطيل" title="تعطيل">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <SupplierFormModal open={creating} onClose={() => setCreating(false)} />
      <SupplierFormModal open={!!editing} onClose={() => setEditing(undefined)} supplier={editing} />
      <ConfirmDialog
        open={!!deleting}
        title="تعطيل المورد"
        message={`هل أنت متأكد من تعطيل "${deleting?.name}"؟ ستظل الشحنات السابقة مرتبطة به.`}
        confirmLabel="تعطيل"
        destructive
        busy={del.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate(deleting.id)}
      />
    </div>
  );
}
