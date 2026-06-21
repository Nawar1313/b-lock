import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Boxes, Plus, ChevronDown, Banknote, CalendarClock, Wallet } from 'lucide-react';
import { api } from '@/api/client';
import { useAuthStore } from '@/store/auth';
import { ShipmentFormModal } from '@/components/forms/ShipmentFormModal';
import { PageHeader } from '@/components/ui/PageHeader';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { StatCard } from '@/components/ui/StatCard';
import { PAGE_THEMES } from '@/utils/theme';
import { formatMoney, formatDateShort } from '@/utils/format';
import type { Shipment } from '@/types';

const theme = PAGE_THEMES.shipments;

export default function Shipments() {
  const role = useAuthStore((s) => s.user?.role);
  const canWrite = role === 'admin' || role === 'manager';
  const [creating, setCreating] = useState(false);
  const [expandedID, setExpandedID] = useState<number | null>(null);

  const { data: shipments = [], isLoading } = useQuery<Shipment[]>({
    queryKey: ['shipments'],
    queryFn: async () => (await api.get('/shipments')).data,
  });

  const summary = useMemo(() => {
    const totalCost = shipments.reduce((s, sh) => s + sh.total_cost, 0);
    const lastWeek = shipments.filter((sh) => {
      const dt = new Date(sh.received_at);
      return dt.getTime() > Date.now() - 7 * 86_400_000;
    });
    return {
      totalCost,
      count: shipments.length,
      weekCount: lastWeek.length,
      weekCost: lastWeek.reduce((s, sh) => s + sh.total_cost, 0),
    };
  }, [shipments]);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={Boxes}
        title="الشحنات"
        subtitle="استلام البضائع من الموردين وإنشاء الدفعات في المخزون"
        theme={theme}
        actions={canWrite ? (
          <button className="btn-primary" onClick={() => setCreating(true)}>
            <Plus size={15} /> تسجيل شحنة
          </button>
        ) : undefined}
      />

      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon={Boxes}         label="إجمالي الشحنات"       value={summary.count}     color={theme.color} />
        <StatCard icon={Banknote}      label="إجمالي التكلفة"       value={summary.totalCost} format="money" color="#41699c" delay={70} />
        <StatCard icon={CalendarClock} label="شحنات الأسبوع الماضي" value={summary.weekCount} color="#7b4a9e" delay={140} />
        <StatCard icon={Wallet}        label="تكلفة الأسبوع الماضي" value={summary.weekCost}  format="money" color="#b07514" delay={210} />
      </div>

      <div className="card3d overflow-hidden">
        {isLoading ? (
          <>
            <div className="h-12 bg-[rgba(23,43,37,.55)]" />
            {Array.from({ length: 4 }).map((_, i) => <SkeletonRow key={i} cols={6} />)}
          </>
        ) : shipments.length === 0 ? (
          <EmptyState
            icon={Boxes}
            title="لا توجد شحنات بعد"
            description="ابدأ بتسجيل أول شحنة من موردك لإضافة دفعات إلى المخزون مع تتبع تواريخ الصلاحية والتكلفة."
            action={canWrite ? { label: '+ تسجيل شحنة', onClick: () => setCreating(true) } : undefined}
          />
        ) : (
          <table className="w-full text-[13px]">
            <thead className="text-[11px] text-[var(--text3)]">
              <tr>
                <th className="text-right px-4 py-3.5 font-medium">الكود</th>
                <th className="text-right px-4 py-3.5 font-medium">المورد</th>
                <th className="text-right px-4 py-3.5 font-medium">تاريخ الاستلام</th>
                <th className="text-right px-4 py-3.5 font-medium">عدد الأصناف</th>
                <th className="text-right px-4 py-3.5 font-medium">إجمالي التكلفة</th>
                <th className="text-right px-4 py-3.5 font-medium w-[40px]" />
              </tr>
            </thead>
            <tbody>
              {shipments.map((sh) => {
                const open = expandedID === sh.id;
                return (
                  <ShipmentRow
                    key={sh.id}
                    shipment={sh}
                    open={open}
                    onToggle={() => setExpandedID(open ? null : sh.id)}
                  />
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <ShipmentFormModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

function ShipmentRow({
  shipment, open, onToggle,
}: { shipment: Shipment; open: boolean; onToggle: () => void }) {
  // Pull full detail (with items) only when expanded.
  const { data: full } = useQuery<Shipment>({
    queryKey: ['shipment', shipment.id],
    queryFn: async () => (await api.get(`/shipments/${shipment.id}`)).data,
    enabled: open,
  });

  return (
    <>
      <tr
        className="border-t border-[var(--border-2)] hover:bg-[rgba(20,184,166,.04)] transition-colors cursor-pointer"
        onClick={onToggle}
      >
        <td className="px-4 py-3 tab-nums font-bold" style={{ color: theme.color }}>{shipment.code}</td>
        <td className="px-4 py-3">{shipment.supplier?.name || '—'}</td>
        <td className="px-4 py-3 tab-nums text-[var(--text2)] text-[12px]">
          {formatDateShort(shipment.received_at)}
        </td>
        <td className="px-4 py-3 tab-nums">{shipment.items?.length ?? '—'}</td>
        <td className="px-4 py-3 tab-nums font-bold">{formatMoney(shipment.total_cost)}</td>
        <td className="px-4 py-3">
          <ChevronDown
            size={14}
            style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
          />
        </td>
      </tr>
      {open && (
        <tr className="bg-[rgba(23,43,37,.35)]">
          <td colSpan={6} className="px-4 py-3">
            {!full ? (
              <div className="text-[12px] text-[var(--text3)]">جاري التحميل...</div>
            ) : (
              <div className="flex flex-col gap-2">
                {full.items?.map((it) => (
                  <div key={it.id} className="flex items-center gap-3 text-[12px] py-1.5 border-b border-[var(--border-2)] last:border-0">
                    <div className="flex-1 font-medium">{it.product?.name || `#${it.product_id}`}</div>
                    <div className="tab-nums text-[var(--text2)]">×{it.qty}</div>
                    <div className="tab-nums text-[var(--text2)]">@ {formatMoney(it.unit_cost)}</div>
                    {it.expiration_date && (
                      <div className="text-[var(--text3)] text-[11px]">
                        ينتهي <span className="tab-nums">{formatDateShort(it.expiration_date)}</span>
                      </div>
                    )}
                    <div className="tab-nums font-bold w-[100px] text-end">{formatMoney(it.line_total)}</div>
                  </div>
                ))}
                {full.notes && (
                  <div className="text-[11px] text-[var(--text3)] mt-1">ملاحظات: {full.notes}</div>
                )}
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
