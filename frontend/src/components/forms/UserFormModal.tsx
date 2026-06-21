import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import { apiError } from '@/api/errors';
import { toast } from '@/store/toast';
import { Modal } from '@/components/ui/Modal';
import { Field } from '@/components/ui/Field';
import type { Role, User } from '@/types';

interface Props {
  open: boolean;
  onClose: () => void;
  user?: User;
}

interface FormState {
  username: string;
  password: string;
  full_name: string;
  role: Role;
  is_active: boolean;
}

const empty: FormState = {
  username: '', password: '', full_name: '', role: 'cashier', is_active: true,
};

const ROLE_LABELS: Record<Role, string> = {
  admin: 'مدير النظام',
  manager: 'مدير المتجر',
  cashier: 'كاشير',
  viewer: 'مشاهد فقط',
};

const fromUser = (u: User): FormState => ({
  username: u.username, password: '', full_name: u.full_name,
  role: u.role, is_active: u.is_active,
});

export function UserFormModal({ open, onClose, user }: Props) {
  const isEdit = !!user;
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(empty);

  useEffect(() => {
    if (open) setForm(user ? fromUser(user) : empty);
  }, [open, user]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const save = useMutation({
    mutationFn: async () => {
      if (isEdit) {
        // Empty password = don't change it (server-side: skip the field).
        const payload: Record<string, unknown> = {
          full_name: form.full_name.trim(),
          role: form.role,
          is_active: form.is_active,
        };
        if (form.password) payload.password = form.password;
        return (await api.patch(`/users/${user!.id}`, payload)).data;
      }
      return (await api.post('/users', {
        username: form.username.trim(),
        password: form.password,
        full_name: form.full_name.trim(),
        role: form.role,
        is_active: form.is_active,
      })).data;
    },
    onSuccess: () => {
      toast.success(isEdit ? 'تم تحديث المستخدم' : 'تم إضافة المستخدم');
      qc.invalidateQueries({ queryKey: ['users'] });
      onClose();
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEdit && (!form.username.trim() || !form.password)) {
      toast.error('اسم المستخدم وكلمة المرور مطلوبان');
      return;
    }
    save.mutate();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `تعديل · ${user!.username}` : 'إضافة مستخدم'}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={save.isPending}>إلغاء</button>
          <button type="submit" form="user-form" className="btn-primary" disabled={save.isPending}>
            {save.isPending ? '...' : isEdit ? 'حفظ' : 'إضافة'}
          </button>
        </>
      }
    >
      <form id="user-form" onSubmit={submit} className="grid grid-cols-2 gap-3">
        <Field label="اسم المستخدم" required>
          <input
            className="input font-en"
            value={form.username}
            onChange={(e) => set('username', e.target.value)}
            placeholder="cashier1"
            disabled={isEdit}
          />
        </Field>
        <Field label={isEdit ? 'كلمة مرور جديدة (اختياري)' : 'كلمة المرور'} required={!isEdit}>
          <input
            className="input font-en"
            type="password"
            value={form.password}
            onChange={(e) => set('password', e.target.value)}
            placeholder={isEdit ? 'اتركه فارغاً لعدم التغيير' : '••••••••'}
          />
        </Field>
        <Field label="الاسم الكامل" className="col-span-2">
          <input className="input" value={form.full_name} onChange={(e) => set('full_name', e.target.value)} placeholder="أحمد محمد" />
        </Field>
        <Field label="الدور">
          <select className="select" value={form.role} onChange={(e) => set('role', e.target.value as Role)}>
            {Object.entries(ROLE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="الحالة">
          <select
            className="select"
            value={form.is_active ? '1' : '0'}
            onChange={(e) => set('is_active', e.target.value === '1')}
          >
            <option value="1">نشط</option>
            <option value="0">معطّل</option>
          </select>
        </Field>
      </form>
    </Modal>
  );
}
