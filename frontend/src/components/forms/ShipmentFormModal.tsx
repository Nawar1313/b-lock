import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/api/client';
import { apiError } from '@/api/errors';
import { toast } from '@/store/toast';
import { Modal } from '@/components/ui/Modal';
import { Field } from '@/components/ui/Field';
import { formatMoney } from '@/utils/format';
import type { Product, Supplier } from '@/types';

interface Props {
  open: boolean;
  onClose: () => void;
}

interface LineState {
  product_id: string;
  qty: string;
  unit_cost: string;
  expiration_date: string; // YYYY-MM-DD or empty
  weight: string;
  notes: string;
}

const emptyLine: LineState = {
  product_id: '', qty: '1', unit_cost: '0', expiration_date: '', weight: '0', notes: '',
};

const todayISO = () => new Date().toISOString().slice(0, 10);

export function ShipmentFormModal({ open, onClose }: Props) {
  const qc = useQueryClient();
  const [supplierID, setSupplierID] = useState('');
  const [receivedAt, setReceivedAt] = useState(todayISO());
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<LineState[]>([{ ...emptyLine }]);

  // Reset on open.
  useEffect(() => {
    if (!open) return;
    setSupplierID('');
    setReceivedAt(todayISO());
    setNotes('');
    setLines([{ ...emptyLine }]);
  }, [open]);

  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ['suppliers', ''],
    queryFn: async () => (await api.get('/suppliers', { params: { active: '1' } })).data,
    enabled: open,
  });
  const { data: products = [] } = useQuery<Product[]>({
    queryKey: ['products', '', ''],
    queryFn: async () => (await api.get('/products')).data,
    enabled: open,
  });

  const setLine = (idx: number, patch: Partial<LineState>) =>
    setLines((ls) => ls.map((l, i) => (i === idx ? { ...l, ...patch } : l)));

  const addLine = () => setLines((ls) => [...ls, { ...emptyLine }]);
  const removeLine = (idx: number) =>
    setLines((ls) => (ls.length === 1 ? ls : ls.filter((_, i) => i !== idx)));

  const totalCost = lines.reduce(
    (sum, l) => sum + (Number(l.qty) || 0) * (Number(l.unit_cost) || 0),
    0,
  );

  const save = useMutation({
    mutationFn: async () => {
      const items = lines
        .filter((l) => l.product_id && Number(l.qty) > 0)
        .map((l) => ({
          product_id: Number(l.product_id),
          qty: Number(l.qty),
          unit_cost: Number(l.unit_cost) || 0,
          expiration_date: l.expiration_date ? new Date(l.expiration_date).toISOString() : null,
          weight: Number(l.weight) || 0,
          notes: l.notes.trim(),
        }));
      const payload = {
        supplier_id: Number(supplierID),
        received_at: new Date(receivedAt).toISOString(),
        notes: notes.trim(),
        items,
      };
      return (await api.post('/shipments', payload)).data;
    },
    onSuccess: () => {
      toast.success('تم تسجيل الشحنة');
      qc.invalidateQueries({ queryKey: ['shipments'] });
      qc.invalidateQueries({ queryKey: ['products'] });
      qc.invalidateQueries({ queryKey: ['lots'] });
      onClose();
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierID) {
      toast.error('اختر المورد');
      return;
    }
    const valid = lines.filter((l) => l.product_id && Number(l.qty) > 0);
    if (valid.length === 0) {
      toast.error('أضف منتجاً واحداً على الأقل بكمية موجبة');
      return;
    }
    save.mutate();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="تسجيل شحنة جديدة"
      size="xl"
      footer={
        <>
          <div className="flex-1 text-[12px] text-[var(--text2)]">
            <span className="text-[var(--text3)]">إجمالي التكلفة: </span>
            <span className="font-en font-bold text-[14px]" style={{ color: '#14b8a6' }}>
              {formatMoney(totalCost)}
            </span>
          </div>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={save.isPending}>إلغاء</button>
          <button type="submit" form="shipment-form" className="btn-primary" disabled={save.isPending}>
            {save.isPending ? '...' : 'تسجيل الشحنة'}
          </button>
        </>
      }
    >
      <form id="shipment-form" onSubmit={submit} className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="المورد" required>
            <select className="input" value={supplierID} onChange={(e) => setSupplierID(e.target.value)}>
              <option value="">— اختر —</option>
              {suppliers.filter((s) => s.is_active).map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </Field>
          <Field label="تاريخ الاستلام" required>
            <input className="input font-en" type="date" value={receivedAt} onChange={(e) => setReceivedAt(e.target.value)} />
          </Field>
        </div>

        <div className="flex items-center justify-between mt-1">
          <span className="text-[12px] text-[var(--text2)] font-medium">الأصناف</span>
          <button type="button" className="btn-ghost text-[12px]" onClick={addLine}>
            <Plus size={13} /> إضافة سطر
          </button>
        </div>

        <div className="flex flex-col gap-2">
          {lines.map((l, idx) => {
            const lineTotal = (Number(l.qty) || 0) * (Number(l.unit_cost) || 0);
            return (
              <div key={idx} className="card3d p-3 grid grid-cols-12 gap-2 items-end">
                <div className="col-span-12 md:col-span-4">
                  <Field label={`المنتج #${idx + 1}`} required>
                    <select
                      className="input"
                      value={l.product_id}
                      onChange={(e) => setLine(idx, { product_id: e.target.value })}
                    >
                      <option value="">— اختر —</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>
                      ))}
                    </select>
                  </Field>
                </div>
                <div className="col-span-4 md:col-span-1">
                  <Field label="الكمية" required>
                    <input
                      className="input font-en" type="number" min={1}
                      value={l.qty}
                      onChange={(e) => setLine(idx, { qty: e.target.value })}
                    />
                  </Field>
                </div>
                <div className="col-span-4 md:col-span-2">
                  <Field label="تكلفة الوحدة">
                    <input
                      className="input font-en" type="number" min={0} step={0.01}
                      value={l.unit_cost}
                      onChange={(e) => setLine(idx, { unit_cost: e.target.value })}
                    />
                  </Field>
                </div>
                <div className="col-span-4 md:col-span-2">
                  <Field label="انتهاء الصلاحية">
                    <input
                      className="input font-en" type="date"
                      value={l.expiration_date}
                      onChange={(e) => setLine(idx, { expiration_date: e.target.value })}
                    />
                  </Field>
                </div>
                <div className="col-span-6 md:col-span-1">
                  <Field label="الوزن">
                    <input
                      className="input font-en" type="number" min={0} step={0.01}
                      value={l.weight}
                      onChange={(e) => setLine(idx, { weight: e.target.value })}
                    />
                  </Field>
                </div>
                <div className="col-span-5 md:col-span-1 text-[12px] text-end">
                  <div className="text-[10px] text-[var(--text3)] mb-1">المجموع</div>
                  <div className="font-en font-bold" style={{ color: '#14b8a6' }}>
                    {formatMoney(lineTotal)}
                  </div>
                </div>
                <div className="col-span-1 flex justify-end">
                  <button
                    type="button"
                    className="icon-btn is-danger"
                    onClick={() => removeLine(idx)}
                    disabled={lines.length === 1}
                    aria-label="حذف السطر"
                    title="حذف السطر"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <Field label="ملاحظات على الشحنة">
          <textarea
            className="input min-h-[60px]"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="أي ملاحظات أو رقم بوليصة شحن..."
          />
        </Field>
      </form>
    </Modal>
  );
}
