import { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, AlertTriangle, AlertCircle, Info } from 'lucide-react';
import { api } from '@/api/client';
import { PulseRings } from '@/components/effects/Effects';
import { formatRelative } from '@/utils/format';
import type { Notification } from '@/types';

const ICONS = {
  critical: AlertCircle,
  warning:  AlertTriangle,
  info:     Info,
} as const;

const COLORS = {
  critical: 'var(--red)',
  warning:  'var(--yellow)',
  info:     'var(--accent2)',
} as const;

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();

  const { data: items = [] } = useQuery<Notification[]>({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get('/notifications')).data,
    refetchInterval: 20_000,
  });

  const unread = items.filter((n) => !n.read).length;

  const mark = useMutation({
    mutationFn: (id: number) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const markAll = useMutation({
    mutationFn: async () => {
      // No bulk endpoint yet — fan out individually. Cheap (≤50 items typical).
      await Promise.all(items.filter((n) => !n.read).map((n) => api.patch(`/notifications/${n.id}/read`)));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  // Click-outside to close.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative w-9 h-9 rounded-lg border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--brand-tint)] hover:border-[var(--brand)] grid place-items-center transition-colors"
        aria-label={`الإشعارات ${unread ? `(${unread} غير مقروءة)` : ''}`}
      >
        <Bell size={16} className="text-[var(--text2)]" />
        {unread > 0 && (
          <>
            {/* Pulsing rings around the badge — only shown when there's something to notice. */}
            <span className="absolute -top-1 -end-1 grid place-items-center" style={{ width: 18, height: 18 }}>
              <PulseRings color="#c54632" size={12} />
            </span>
            <span
              className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 grid place-items-center rounded-full text-[10px] font-bold text-white z-10 tab-nums"
              style={{ background: 'var(--red)' }}
            >
              {unread > 9 ? '9+' : unread}
            </span>
          </>
        )}
      </button>

      {open && (
        <div
          className="absolute end-0 top-12 w-[360px] card3d p-0 z-50 overflow-hidden"
          style={{ animation: 'slideInDown 0.18s ease' }}
        >
          <div className="flex items-center justify-between p-4 border-b border-[var(--border-2)]">
            <div className="text-[14px] font-bold">الإشعارات</div>
            {unread > 0 && (
              <button
                type="button"
                className="text-[11px] text-[var(--accent2)] hover:underline"
                onClick={() => markAll.mutate()}
              >
                تعليم الكل كمقروء
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <div className="text-[12px] text-[var(--text3)] py-8 text-center">لا توجد إشعارات</div>
          ) : (
            <div className="flex flex-col max-h-[420px] overflow-y-auto">
              {items.map((n) => {
                const Icon = ICONS[n.level];
                const color = COLORS[n.level];
                return (
                  <button
                    key={n.id}
                    onClick={() => !n.read && mark.mutate(n.id)}
                    className="text-right p-3.5 hover:bg-[var(--card-2)] flex gap-3 items-start border-b border-[var(--border-2)] last:border-b-0 transition-colors"
                    style={{ opacity: n.read ? 0.55 : 1 }}
                  >
                    <div
                      className="w-8 h-8 rounded-lg grid place-items-center shrink-0 mt-0.5"
                      style={{ background: `${color}1f`, color }}
                    >
                      <Icon size={15} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12.5px] font-bold mb-0.5 truncate">{n.title}</div>
                      <div className="text-[11.5px] text-[var(--text3)] line-clamp-2 leading-relaxed">{n.message}</div>
                      <div className="text-[10px] text-[var(--text3)] mt-1 font-en">{formatRelative(n.created_at)}</div>
                    </div>
                    {!n.read && (
                      <span className="w-2 h-2 rounded-full mt-2 shrink-0" style={{ background: color }} />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
