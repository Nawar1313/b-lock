import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import { apiError } from '@/api/errors';
import { toast } from '@/store/toast';
import { Modal } from '@/components/ui/Modal';
import { Field } from '@/components/ui/Field';
import type { Promotion } from '@/types';

interface Props {
  open: boolean;
  onClose: () => void;
  promotion?: Promotion;
}

interface FormState {
  name: string;
  type: Promotion['type'];
  value: string;
  target_category: string;
  status: Promotion['status'];
  starts_at: string;
  expires_at: string;
}

const empty: FormState = {
  name: '', type: 'percent', value: '10', target_category: '',
  status: 'draft', starts_at: '', expires_at: '',
};

const TYPE_LABELS: Record<Promotion['type'], string> = {
  percent: 'خصم بالنسبة المئوية',
  fixed:   'خصم بمبلغ ثابت',
  bundle:  'باقة (1+1، 2+1...)',
  free_shipping: 'شحن مجاني',
};

const STATUS_LABELS: Record<Promotion['status'], string> = {
  draft: 'مسودة', scheduled: 'مجدول', active: 'نشط', expired: 'منتهي',
};

const fromPromo = (p: Promotion): FormState => ({
  name: p.name, type: p.type, value: String(p.value),
  target_category: p.target_category || '', status: p.status,
  starts_at: p.starts_at?.slice(0, 16) || '',
  expires_at: p.expires_at?.slice(0, 16) || '',
});

export function PromotionFormModal({ open, onClose, promotion }: Props) {
  const isEdit = !!promotion;
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(empty);
  const [aiBusy, setAiBusy] = useState(false);

  useEffect(() => {
    if (open) setForm(promotion ? fromPromo(promotion) : empty);
  }, [open, promotion]);

  // Categories from products endpoint — gives the manager a real list to pick from.
  const { data: cats = [] } = useQuery<string[]>({
    queryKey: ['products/categories'],
    queryFn: async () => (await api.get('/products/categories')).data,
    enabled: open,
  });

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        type: form.type,
        value: Number(form.value) || 0,
        target_category: form.target_category.trim(),
        status: form.status,
        starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
        expires_at: form.expires_at ? new Date(form.expires_at).toISOString() : null,
      };
      if (isEdit) return (await api.patch(`/promotions/${promotion!.id}`, payload)).data;
      return (await api.post('/promotions', payload)).data;
    },
    onSuccess: () => {
      toast.success(isEdit ? 'تم تحديث العرض' : 'تم إنشاء العرض');
      qc.invalidateQueries({ queryKey: ['promotions'] });
      onClose();
    },
    onError: (e) => toast.error(apiError(e)),
  });

  // Ask the Python AI to suggest values for a category. Falls back gracefully
  // if the service isn't running — the rest of the form still works.
  async function suggestFromAI() {
    if (!form.target_category) {
      toast.info('اختر الفئة أولاً ليقترح المساعد');
      return;
    }
    setAiBusy(true);
    try {
      const res = await fetch(`/ai/ai/suggest-promotion?category=${encodeURIComponent(form.target_category)}`);
      if (res.ok) {
        const data = await res.json();
        const first = data?.suggestions?.[0];
        if (first) {
          set('value', String(first.suggested_discount_percent));
          set('type', 'percent');
          set('name', `عرض ${form.target_category}`);
          toast.success('تم استرجاع اقتراح من المساعد');
        } else {
          toast.info('المساعد لم يجد اقتراحاً مناسباً');
        }
      } else {
        toast.error('المساعد الذكي غير متاح حالياً');
      }
    } catch {
      toast.error('تعذّر الوصول للمساعد');
    } finally {
      setAiBusy(false);
    }
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.error('اسم العرض مطلوب'); return; }
    save.mutate();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `تعديل العرض · ${promotion!.name}` : '✨ إنشاء عرض ترويجي'}
      size="lg"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={save.isPending}>إلغاء</button>
          {!isEdit && (
            <button type="button" className="btn-ghost" onClick={suggestFromAI} disabled={aiBusy || save.isPending}>
              {aiBusy ? 'يفكر...' : '🤖 اقتراح من المساعد'}
            </button>
          )}
          <button type="submit" form="promo-form" className="btn-primary" disabled={save.isPending}>
            {save.isPending ? '...' : isEdit ? 'حفظ' : 'إنشاء'}
          </button>
        </>
      }
    >
      <form id="promo-form" onSubmit={submit} className="grid grid-cols-2 gap-3">
        <Field label="اسم العرض" required className="col-span-2">
          <input className="input" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="خصم نهاية الأسبوع" />
        </Field>
        <Field label="نوع الخصم">
          <select className="select" value={form.type} onChange={(e) => set('type', e.target.value as Promotion['type'])}>
            {Object.entries(TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field
          label="القيمة"
          hint={form.type === 'percent' ? 'النسبة المئوية' : form.type === 'fixed' ? 'المبلغ بالريال' : '—'}
        >
          <input
            className="input font-en"
            type="number"
            min={0}
            step={0.01}
            value={form.value}
            onChange={(e) => set('value', e.target.value)}
            disabled={form.type === 'free_shipping'}
          />
        </Field>
        <Field label="الفئة المستهدفة">
          <input
            className="input"
            list="cat-list"
            value={form.target_category}
            onChange={(e) => set('target_category', e.target.value)}
            placeholder="عام / حبوب / ألبان..."
          />
          <datalist id="cat-list">
            {cats.map((c) => <option key={c} value={c} />)}
          </datalist>
        </Field>
        <Field label="الحالة">
          <select className="select" value={form.status} onChange={(e) => set('status', e.target.value as Promotion['status'])}>
            {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="يبدأ في">
          <input className="input font-en" type="datetime-local" value={form.starts_at} onChange={(e) => set('starts_at', e.target.value)} />
        </Field>
        <Field label="ينتهي في">
          <input className="input font-en" type="datetime-local" value={form.expires_at} onChange={(e) => set('expires_at', e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}
