import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Settings as SettingsIcon, Plus, Pencil, Trash2, Store, Bell, Users as UsersIcon, ShieldCheck } from 'lucide-react';
import { api } from '@/api/client';
import { apiError } from '@/api/errors';
import { toast } from '@/store/toast';
import { useAuthStore } from '@/store/auth';
import { UserFormModal } from '@/components/forms/UserFormModal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Spinner } from '@/components/ui/Spinner';
import { PAGE_THEMES } from '@/utils/theme';
import { formatDateTime } from '@/utils/format';
import type { Role, User } from '@/types';

const theme = PAGE_THEMES.settings;

const STORE_FIELDS: { key: string; label: string; placeholder?: string }[] = [
  { key: 'store_name',    label: 'اسم المتجر',     placeholder: 'Block بقالة' },
  { key: 'store_address', label: 'العنوان',        placeholder: 'الرياض، حي الملقا' },
  { key: 'store_phone',   label: 'رقم الجوال',     placeholder: '+966 5X XXX XXXX' },
  { key: 'store_email',   label: 'البريد الإلكتروني', placeholder: 'info@store.sa' },
];

const TOGGLES: { key: string; label: string; description: string }[] = [
  { key: 'alert_low_stock_enabled', label: 'تنبيه المخزون المنخفض', description: 'إشعار فوري عندما يصل أي منتج تحت الحد الأدنى' },
  { key: 'alert_overdue_enabled',   label: 'إشعار الفاتورة المتأخرة', description: 'إشعار يومي للفواتير المعلّقة لأكثر من 7 أيام' },
  { key: 'daily_report_enabled',    label: 'تقرير يومي تلقائي',     description: 'ملخص للمبيعات والمخزون في نهاية كل يوم' },
];

const ROLE_LABELS: Record<Role, string> = {
  admin: 'مدير النظام', manager: 'مدير المتجر', cashier: 'كاشير', viewer: 'مشاهد فقط',
};

const ROLE_COLORS: Record<Role, string> = {
  admin: '#c54632', manager: '#3a7d44', cashier: '#41699c', viewer: '#6a6f5c',
};

export default function Settings() {
  const me = useAuthStore((s) => s.user);
  const canEdit = me?.role === 'admin';
  const qc = useQueryClient();

  const { data: cfg = {}, isLoading: lCfg } = useQuery<Record<string, string>>({
    queryKey: ['settings'],
    queryFn: async () => (await api.get('/settings')).data,
  });
  const [draft, setDraft] = useState<Record<string, string>>({});
  useEffect(() => setDraft(cfg), [cfg]);

  const save = useMutation({
    mutationFn: (payload: Record<string, string>) => api.patch('/settings', payload),
    onSuccess: () => {
      toast.success('تم حفظ الإعدادات');
      qc.invalidateQueries({ queryKey: ['settings'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const dirty = Object.keys(draft).some((k) => draft[k] !== cfg[k]);

  const { data: users = [], isLoading: lUsers } = useQuery<User[]>({
    queryKey: ['users'],
    queryFn: async () => (await api.get('/users')).data,
    enabled: canEdit,
  });

  const [creatingUser, setCreatingUser] = useState(false);
  const [editingUser, setEditingUser] = useState<User | undefined>();
  const [deletingUser, setDeletingUser] = useState<User | null>(null);

  const delUser = useMutation({
    mutationFn: (id: number) => api.delete(`/users/${id}`),
    onSuccess: () => {
      toast.success('تم حذف المستخدم');
      qc.invalidateQueries({ queryKey: ['users'] });
      setDeletingUser(null);
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={SettingsIcon}
        title="الإعدادات"
        subtitle="تخصيص متجرك، تنبيهاتك، ومستخدميك"
        theme={theme}
      />

      {/* Store info */}
      <Section icon={Store} title="معلومات المتجر" description="ستظهر هذه المعلومات في الفواتير المطبوعة وفي التقارير.">
        {lCfg ? (
          <Skeleton rows={4} className="h-10" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {STORE_FIELDS.map((f) => (
              <label key={f.key} className="flex flex-col gap-1.5">
                <span className="text-[11.5px] text-[var(--text3)]">{f.label}</span>
                <input
                  className="input"
                  disabled={!canEdit}
                  value={draft[f.key] ?? ''}
                  onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                  placeholder={f.placeholder}
                />
              </label>
            ))}
          </div>
        )}
      </Section>

      {/* Notifications */}
      <Section icon={Bell} title="التنبيهات" description="فعّل ما يهمك من تنبيهات لتظل على اطّلاع بدون ضوضاء.">
        <div className="flex flex-col gap-1">
          {TOGGLES.map((t) => {
            const on = draft[t.key] === '1';
            return (
              <div key={t.key} className="flex items-center justify-between py-3 border-b border-[var(--border-2)] last:border-b-0">
                <div className="flex-1 min-w-0 me-4">
                  <div className="text-[13.5px] font-medium">{t.label}</div>
                  <div className="text-[11.5px] text-[var(--text3)] mt-0.5">{t.description}</div>
                </div>
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setDraft((d) => ({ ...d, [t.key]: on ? '0' : '1' }))}
                  className="relative w-12 h-7 rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                  style={{ background: on ? 'var(--green)' : 'var(--border-strong)' }}
                  aria-pressed={on}
                  aria-label={t.label}
                >
                  <span
                    className="absolute top-1 w-5 h-5 rounded-full bg-white shadow-md transition-transform"
                    style={{
                      insetInlineStart: '4px',
                      transform: on ? 'translateX(-20px)' : 'translateX(0)',
                    }}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </Section>

      {canEdit && (
        <div className="flex justify-start gap-2">
          <button className="btn-ghost" onClick={() => setDraft(cfg)} disabled={!dirty}>
            تراجع
          </button>
          <button className="btn-primary" disabled={!dirty || save.isPending} onClick={() => save.mutate(draft)}>
            {save.isPending ? <><Spinner size={14} /> جارٍ الحفظ...</> : 'حفظ التغييرات'}
          </button>
        </div>
      )}
      {!canEdit && (
        <div className="flex items-center justify-center gap-2 text-[12px] text-[var(--text3)] py-2">
          <ShieldCheck size={14} /> تحتاج صلاحيات admin لتعديل الإعدادات.
        </div>
      )}

      {/* Users */}
      {canEdit && (
        <Section
          icon={UsersIcon}
          title="المستخدمون"
          description="إدارة الحسابات والصلاحيات. الكاشير يقدر يصدر فواتير، المدير يدير المخزون والعروض."
          actions={
            <button className="btn-primary !py-2 !text-[13px]" onClick={() => setCreatingUser(true)}>
              <Plus size={14} /> إضافة مستخدم
            </button>
          }
        >
          {lUsers ? (
            <Skeleton rows={3} className="h-12" />
          ) : users.length === 0 ? (
            <EmptyState size="compact" icon={UsersIcon} title="لا يوجد مستخدمون" />
          ) : (
            <div className="overflow-hidden rounded-xl border border-[var(--border-2)]">
              <table className="w-full text-[13px]">
                <thead className="text-[11px] text-[var(--text3)]">
                  <tr>
                    <th className="text-right px-4 py-3 font-medium">المستخدم</th>
                    <th className="text-right px-4 py-3 font-medium">الدور</th>
                    <th className="text-right px-4 py-3 font-medium">الحالة</th>
                    <th className="text-right px-4 py-3 font-medium">آخر دخول</th>
                    <th className="px-4 py-3 w-[100px]" />
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => {
                    const roleColor = ROLE_COLORS[u.role];
                    return (
                      <tr key={u.id} className="border-t border-[var(--border-2)] hover:bg-[#faf9f5] transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div
                              className="w-9 h-9 rounded-full grid place-items-center font-bold text-[13px] shrink-0"
                              style={{ background: 'var(--brand-tint)', color: 'var(--brand)', border: '1px solid color-mix(in srgb, var(--brand) 25%, transparent)' }}
                            >
                              {u.full_name?.[0] || u.username[0]}
                            </div>
                            <div>
                              <div className="font-medium">{u.full_name}</div>
                              <div className="text-[10.5px] font-en text-[var(--text3)]">@{u.username}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="badge" style={{ background: `${roleColor}1a`, color: roleColor, border: `1px solid ${roleColor}40` }}>
                            {ROLE_LABELS[u.role]}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="flex items-center gap-1.5 text-[12px]">
                            <span className="status-dot" style={{ background: u.is_active ? 'var(--green)' : 'var(--text3)', color: u.is_active ? 'var(--green)' : 'var(--text3)' }} />
                            {u.is_active ? 'نشط' : 'معطّل'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[var(--text3)] tab-nums text-[11px]">
                          {u.last_login_at ? formatDateTime(u.last_login_at) : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-1.5">
                            <button className="icon-btn" onClick={() => setEditingUser(u)} aria-label="تعديل" title="تعديل">
                              <Pencil size={13} />
                            </button>
                            <button
                              className="icon-btn is-danger"
                              onClick={() => setDeletingUser(u)}
                              aria-label="حذف"
                              disabled={u.id === me?.id}
                              title={u.id === me?.id ? 'لا يمكنك حذف حسابك' : 'حذف'}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      )}

      <UserFormModal open={creatingUser} onClose={() => setCreatingUser(false)} />
      <UserFormModal open={!!editingUser} onClose={() => setEditingUser(undefined)} user={editingUser} />
      <ConfirmDialog
        open={!!deletingUser}
        title="حذف المستخدم"
        message={`هل تريد حذف المستخدم "${deletingUser?.username}"؟`}
        destructive
        busy={delUser.isPending}
        onCancel={() => setDeletingUser(null)}
        onConfirm={() => deletingUser && delUser.mutate(deletingUser.id)}
      />
    </div>
  );
}

interface SectionProps {
  icon: typeof Store;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}
function Section({ icon: Icon, title, description, actions, children }: SectionProps) {
  return (
    <div className="card3d p-5">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex items-start gap-3">
          <div
            className="w-10 h-10 rounded-xl grid place-items-center shrink-0"
            style={{
              background: 'var(--brand-tint)',
              border: '1px solid color-mix(in srgb, var(--brand) 20%, transparent)',
            }}
          >
            <Icon size={16} className="text-[var(--brand)]" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[14.5px] font-bold">{title}</div>
            {description && <div className="text-[11.5px] text-[var(--text3)] mt-0.5">{description}</div>}
          </div>
        </div>
        {actions}
      </div>
      {children}
    </div>
  );
}
