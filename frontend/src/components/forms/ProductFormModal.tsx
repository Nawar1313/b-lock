import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import { apiError } from '@/api/errors';
import { toast } from '@/store/toast';
import { Modal } from '@/components/ui/Modal';
import { Field } from '@/components/ui/Field';
import type { Product } from '@/types';

interface Props {
  open: boolean;
  onClose: () => void;
  /** When provided, the form is in edit mode. Omit for create. */
  product?: Product;
}

interface FormState {
  sku: string;
  name: string;
  category: string;
  quantity: string;
  min_qty: string;
  price: string;
  supplier: string;
}

const empty: FormState = { sku: '', name: '', category: '', quantity: '0', min_qty: '0', price: '0', supplier: '' };

const fromProduct = (p: Product): FormState => ({
  sku: p.sku, name: p.name, category: p.category,
  quantity: String(p.quantity), min_qty: String(p.min_qty),
  price: String(p.price), supplier: p.supplier,
});

export function ProductFormModal({ open, onClose, product }: Props) {
  const isEdit = !!product;
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(empty);

  // Reset form when (re-)opened or when the target product changes.
  useEffect(() => {
    if (open) setForm(product ? fromProduct(product) : empty);
  }, [open, product]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        sku: form.sku.trim(),
        name: form.name.trim(),
        category: form.category.trim(),
        quantity: Number(form.quantity) || 0,
        min_qty: Number(form.min_qty) || 0,
        price: Number(form.price) || 0,
        supplier: form.supplier.trim(),
      };
      if (isEdit) return (await api.patch(`/products/${product!.id}`, payload)).data;
      return (await api.post('/products', payload)).data;
    },
    onSuccess: () => {
      toast.success(isEdit ? 'تم تحديث المنتج' : 'تم إضافة المنتج');
      qc.invalidateQueries({ queryKey: ['products'] });
      onClose();
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.sku.trim() || !form.name.trim()) {
      toast.error('SKU والاسم مطلوبان');
      return;
    }
    save.mutate();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `تعديل المنتج · ${product!.name}` : 'إضافة منتج جديد'}
      size="lg"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={save.isPending}>إلغاء</button>
          <button type="submit" form="product-form" className="btn-primary" disabled={save.isPending}>
            {save.isPending ? '...' : isEdit ? 'حفظ التغييرات' : 'إضافة'}
          </button>
        </>
      }
    >
      <form id="product-form" onSubmit={submit} className="grid grid-cols-2 gap-3">
        <Field label="رمز المنتج (SKU)" required>
          <input className="input font-en" value={form.sku} onChange={(e) => set('sku', e.target.value)} placeholder="INV001" />
        </Field>
        <Field label="الاسم" required>
          <input className="input" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="أرز بسمتي 5كج" />
        </Field>
        <Field label="الفئة">
          <input className="input" value={form.category} onChange={(e) => set('category', e.target.value)} placeholder="حبوب" />
        </Field>
        <Field label="المورّد">
          <input className="input" value={form.supplier} onChange={(e) => set('supplier', e.target.value)} placeholder="مطاحن النور" />
        </Field>
        <Field label="الكمية" required>
          <input className="input font-en" type="number" min={0} value={form.quantity} onChange={(e) => set('quantity', e.target.value)} />
        </Field>
        <Field label="الحد الأدنى" hint="عند هذا الرقم تظهر تنبيهات المخزون">
          <input className="input font-en" type="number" min={0} value={form.min_qty} onChange={(e) => set('min_qty', e.target.value)} />
        </Field>
        <Field label="السعر (ر.س)" required className="col-span-2">
          <input className="input font-en" type="number" min={0} step={0.01} value={form.price} onChange={(e) => set('price', e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}
