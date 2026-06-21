import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import { apiError } from '@/api/errors';
import { toast } from '@/store/toast';
import { Modal } from '@/components/ui/Modal';
import { Field } from '@/components/ui/Field';
import type { Supplier } from '@/types';

interface Props {
  open: boolean;
  onClose: () => void;
  supplier?: Supplier;
}

interface FormState {
  name: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  payment_terms: string;
  notes: string;
}

const empty: FormState = {
  name: '', contact_name: '', contact_email: '',
  contact_phone: '', payment_terms: 'صافي 30', notes: '',
};

const fromSupplier = (s: Supplier): FormState => ({
  name: s.name, contact_name: s.contact_name, contact_email: s.contact_email,
  contact_phone: s.contact_phone, payment_terms: s.payment_terms, notes: s.notes,
});

export function SupplierFormModal({ open, onClose, supplier }: Props) {
  const isEdit = !!supplier;
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(empty);

  useEffect(() => {
    if (open) setForm(supplier ? fromSupplier(supplier) : empty);
  }, [open, supplier]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        contact_name: form.contact_name.trim(),
        contact_email: form.contact_email.trim(),
        contact_phone: form.contact_phone.trim(),
        payment_terms: form.payment_terms.trim(),
        notes: form.notes.trim(),
        is_active: true,
      };
      if (isEdit) return (await api.patch(`/suppliers/${supplier!.id}`, payload)).data;
      return (await api.post('/suppliers', payload)).data;
    },
    onSuccess: () => {
      toast.success(isEdit ? 'تم تحديث المورد' : 'تم إضافة المورد');
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      onClose();
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('اسم المورد مطلوب');
      return;
    }
    save.mutate();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `تعديل المورد · ${supplier!.name}` : 'إضافة مورد جديد'}
      size="lg"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={save.isPending}>إلغاء</button>
          <button type="submit" form="supplier-form" className="btn-primary" disabled={save.isPending}>
            {save.isPending ? '...' : isEdit ? 'حفظ التغييرات' : 'إضافة'}
          </button>
        </>
      }
    >
      <form id="supplier-form" onSubmit={submit} className="grid grid-cols-2 gap-3">
        <Field label="اسم المورد" required className="col-span-2">
          <input className="input" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="مطاحن النور" />
        </Field>
        <Field label="اسم جهة الاتصال">
          <input className="input" value={form.contact_name} onChange={(e) => set('contact_name', e.target.value)} placeholder="أحمد العتيبي" />
        </Field>
        <Field label="البريد الإلكتروني">
          <input className="input font-en" type="email" value={form.contact_email} onChange={(e) => set('contact_email', e.target.value)} placeholder="info@example.com" />
        </Field>
        <Field label="رقم الهاتف">
          <input className="input font-en" value={form.contact_phone} onChange={(e) => set('contact_phone', e.target.value)} placeholder="+966 50 000 0000" />
        </Field>
        <Field label="شروط الدفع" hint="صافي 30 / صافي 60 / دفع نقدي">
          <input className="input" value={form.payment_terms} onChange={(e) => set('payment_terms', e.target.value)} />
        </Field>
        <Field label="ملاحظات" className="col-span-2">
          <textarea className="input min-h-[80px]" value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="أي ملاحظات إضافية..." />
        </Field>
      </form>
    </Modal>
  );
}
