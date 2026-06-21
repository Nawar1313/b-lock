import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Plus, Minus, Trash2, ScanBarcode, Receipt } from 'lucide-react';
import { api } from '@/api/client';
import { apiError } from '@/api/errors';
import { toast } from '@/store/toast';
import { Modal } from '@/components/ui/Modal';
import { Spinner } from '@/components/ui/Spinner';
import { formatMoney } from '@/utils/format';
import type { Product } from '@/types';

interface Props {
  open: boolean;
  onClose: () => void;
}

interface Line {
  product_id: number;
  qty: number;
}

const TAX_RATE = 0.15;

/**
 * Fast cashier flow optimized for grocery POS:
 * - One search field (top): type SKU/name OR scan a barcode (scanner ends
 *   with Enter, which adds the matched product instantly).
 * - Inline +/- to adjust quantity per line.
 * - Live total updates as you type.
 *
 * The search field stays auto-focused after every action so the cashier
 * can fly through items without touching the mouse.
 */
export function CashierModal({ open, onClose }: Props) {
  const qc = useQueryClient();
  const [customer, setCustomer] = useState('عميل نقدي');
  const [lines, setLines] = useState<Line[]>([]);
  const [search, setSearch] = useState('');
  const [highlight, setHighlight] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);

  // Load products once when the modal opens.
  const { data: products = [] } = useQuery<Product[]>({
    queryKey: ['products', '', ''],
    queryFn: async () => (await api.get('/products')).data,
    enabled: open,
  });
  const productById = useMemo(() => {
    const m = new Map<number, Product>();
    for (const p of products) m.set(p.id, p);
    return m;
  }, [products]);

  // Live filtered list (max 8 results) — searches both name and SKU.
  const matches = useMemo(() => {
    if (!search.trim()) return [];
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))
      .slice(0, 8);
  }, [search, products]);

  // Reset everything each time the modal opens. Auto-focus search.
  useEffect(() => {
    if (open) {
      setCustomer('عميل نقدي');
      setLines([]);
      setSearch('');
      setHighlight(0);
      // Defer until the modal is actually mounted in the DOM.
      setTimeout(() => searchRef.current?.focus(), 50);
    }
  }, [open]);

  // Add a product to the line list. If already present, just bump the qty.
  const addProduct = (p: Product) => {
    if (p.quantity === 0) {
      toast.error(`${p.name} نفذ من المخزون`);
      return;
    }
    setLines((ls) => {
      const i = ls.findIndex((l) => l.product_id === p.id);
      if (i >= 0) {
        const next = ls.slice();
        next[i] = { ...next[i], qty: Math.min(p.quantity, next[i].qty + 1) };
        return next;
      }
      return [...ls, { product_id: p.id, qty: 1 }];
    });
    setSearch('');
    setHighlight(0);
    searchRef.current?.focus();
  };

  const updateQty = (product_id: number, delta: number) => {
    setLines((ls) =>
      ls
        .map((l) =>
          l.product_id === product_id
            ? { ...l, qty: Math.max(0, l.qty + delta) }
            : l,
        )
        .filter((l) => l.qty > 0),
    );
  };

  const removeLine = (product_id: number) =>
    setLines((ls) => ls.filter((l) => l.product_id !== product_id));

  // Keyboard handling for the search field:
  //  ↓/↑ navigate matches, Enter picks the highlighted match (barcode
  //  scanners "type + Enter" — so this also works for scanners).
  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (matches.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlight((h) => (h + 1) % matches.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight((h) => (h - 1 + matches.length) % matches.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const m = matches[highlight];
      if (m) addProduct(m);
    }
  };

  const totals = useMemo(() => {
    let sub = 0;
    for (const l of lines) {
      const p = productById.get(l.product_id);
      if (p) sub += p.price * l.qty;
    }
    const tax = sub * TAX_RATE;
    return { sub, tax, total: sub + tax };
  }, [lines, productById]);

  const create = useMutation({
    mutationFn: async () => {
      const items = lines.filter((l) => l.qty > 0).map((l) => ({ product_id: l.product_id, qty: l.qty }));
      return (await api.post('/invoices', { customer: customer.trim() || 'عميل نقدي', items })).data;
    },
    onSuccess: (data) => {
      toast.success(`تم إصدار الفاتورة ${data.code}`);
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['products'] });
      qc.invalidateQueries({ queryKey: ['sales/summary', 'week'] });
      onClose();
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (lines.length === 0) { toast.error('أضف منتجاً واحداً على الأقل'); return; }
    create.mutate();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="فاتورة جديدة"
      size="xl"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={create.isPending}>
            إلغاء
          </button>
          <div className="flex-1 flex items-center gap-4 text-[12px] text-[var(--text3)] flex-wrap">
            <span>المجموع: <span className="font-en text-[var(--text1)]">{totals.sub.toFixed(2)}</span></span>
            <span>الضريبة: <span className="font-en text-[var(--text1)]">{totals.tax.toFixed(2)}</span></span>
            <span className="font-bold text-[15px] flex items-center gap-1.5" style={{ color: 'var(--green)' }}>
              <Receipt size={14} />
              <span className="font-en">{formatMoney(totals.total)}</span>
            </span>
          </div>
          <button type="submit" form="cashier-form" className="btn-primary" disabled={create.isPending || lines.length === 0}>
            {create.isPending ? <Spinner size={16} /> : <Receipt size={16} />}
            {create.isPending ? 'جارٍ الإصدار...' : 'إصدار الفاتورة'}
          </button>
        </>
      }
    >
      <form id="cashier-form" onSubmit={submit} className="flex flex-col gap-4">
        {/* Customer */}
        <label className="flex flex-col gap-1.5">
          <span className="text-[11.5px] text-[var(--text3)]">اسم العميل</span>
          <input
            className="input"
            value={customer}
            onChange={(e) => setCustomer(e.target.value)}
            placeholder="عميل نقدي"
          />
        </label>

        {/* Search/scan field with live dropdown */}
        <div className="flex flex-col gap-1.5 relative">
          <span className="text-[11.5px] text-[var(--text3)] flex items-center gap-1.5">
            <ScanBarcode size={11} /> ابحث أو امسح الباركود
          </span>
          <div className="relative">
            <Search size={14} className="absolute top-1/2 -translate-y-1/2 inset-inline-start-3 text-[var(--text3)]" />
            <input
              ref={searchRef}
              className="input ps-10"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setHighlight(0); }}
              onKeyDown={onSearchKey}
              placeholder="اكتب اسم المنتج أو SKU، أو امسح الباركود..."
            />
          </div>

          {matches.length > 0 && (
            <div
              className="absolute top-full inset-inline-start-0 inset-inline-end-0 mt-1 rounded-xl border border-[var(--border)] bg-[var(--card)] z-30 max-h-[280px] overflow-y-auto"
              style={{ animation: 'slideInDown 0.15s ease', boxShadow: '0 12px 32px rgba(29, 32, 29, 0.16)' }}
            >
              {matches.map((p, i) => {
                const inCart = lines.find((l) => l.product_id === p.id)?.qty || 0;
                const out = p.quantity === 0;
                return (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => addProduct(p)}
                    onMouseEnter={() => setHighlight(i)}
                    disabled={out}
                    className={`w-full text-right p-3 flex items-center gap-3 border-b border-[var(--border-2)] last:border-b-0 ${
                      i === highlight ? 'bg-[var(--brand-tint)]' : 'hover:bg-[var(--card-2)]'
                    } ${out ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    <div
                      className="w-9 h-9 rounded-lg grid place-items-center font-bold text-[13px] shrink-0"
                      style={{ background: 'var(--brand-tint)', color: 'var(--brand)' }}
                    >
                      {p.name[0]}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] font-medium truncate">{p.name}</div>
                      <div className="text-[10.5px] font-en text-[var(--text3)]">
                        {p.sku} · متوفر {p.quantity}{inCart > 0 ? ` · في السلة ${inCart}` : ''}
                      </div>
                    </div>
                    <div className="text-[13px] font-en font-bold text-[var(--green)] shrink-0">
                      {formatMoney(p.price)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {search.trim() && matches.length === 0 && (
            <div className="text-[12px] text-[var(--text3)] mt-1 px-1">لا توجد منتجات مطابقة لـ "{search}"</div>
          )}
        </div>

        {/* Cart */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] text-[var(--text3)] uppercase tracking-wide">عناصر الفاتورة ({lines.length})</span>
            {lines.length > 0 && (
              <button type="button" className="text-[11px] text-[var(--text3)] hover:text-[var(--red)] transition-colors" onClick={() => setLines([])}>
                مسح الكل
              </button>
            )}
          </div>

          {lines.length === 0 ? (
            <div className="text-center py-10 text-[12.5px] text-[var(--text3)] border-2 border-dashed border-[var(--border-2)] rounded-xl">
              <ScanBarcode size={28} className="mx-auto mb-2 opacity-50" />
              ابدأ بمسح باركود المنتج، أو ابحث عنه بالاسم
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {lines.map((l) => {
                const p = productById.get(l.product_id);
                if (!p) return null;
                const lineTotal = p.price * l.qty;
                const overStock = l.qty > p.quantity;
                return (
                  <div
                    key={l.product_id}
                    className="flex items-center gap-3 p-3 rounded-xl bg-[var(--card-2)] border border-[var(--border-2)]"
                  >
                    <div
                      className="w-10 h-10 rounded-lg grid place-items-center font-bold shrink-0"
                      style={{ background: 'var(--brand-tint)', color: 'var(--brand)' }}
                    >
                      {p.name[0]}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13.5px] font-medium truncate">{p.name}</div>
                      <div className="text-[11px] text-[var(--text3)]">
                        <span className="font-en">{formatMoney(p.price)}</span> · متوفر {p.quantity}
                      </div>
                      {overStock && (
                        <div className="text-[10.5px] text-[var(--red)] mt-0.5">
                          الكمية أكبر من المتوفر
                        </div>
                      )}
                    </div>

                    {/* Qty controls */}
                    <div className="flex items-center gap-1 bg-[var(--card-2)] border border-[var(--border)] rounded-lg p-0.5 shrink-0">
                      <button
                        type="button"
                        className="icon-btn !w-7 !h-7 !border-0"
                        onClick={() => updateQty(l.product_id, -1)}
                        aria-label="نقصان"
                      >
                        <Minus size={12} />
                      </button>
                      <span className="font-en font-bold w-7 text-center text-[13.5px]">{l.qty}</span>
                      <button
                        type="button"
                        className="icon-btn !w-7 !h-7 !border-0"
                        onClick={() => updateQty(l.product_id, 1)}
                        disabled={l.qty >= p.quantity}
                        aria-label="زيادة"
                      >
                        <Plus size={12} />
                      </button>
                    </div>

                    <div className="font-en font-bold text-[14px] text-[var(--green)] w-[90px] text-end shrink-0">
                      {lineTotal.toFixed(2)}
                    </div>

                    <button
                      type="button"
                      className="icon-btn is-danger shrink-0"
                      onClick={() => removeLine(l.product_id)}
                      aria-label="حذف"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}
