import { useEffect, useRef } from 'react';
import { useAuthStore } from '@/store/auth';
import { useLiveStore } from '@/store/live';
import type { WSEvent } from '@/types';

const WS_URL = import.meta.env.VITE_WS_URL || `ws://${location.host}/ws`;

export function useWebSocket() {
  const token = useAuthStore((s) => s.accessToken);
  const ref = useRef<WebSocket | null>(null);
  const retry = useRef(0);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    const connect = () => {
      if (cancelled) return;
      const ws = new WebSocket(`${WS_URL}?token=${encodeURIComponent(token)}`);
      ref.current = ws;

      ws.onopen = () => { retry.current = 0; };
      ws.onmessage = (e) => {
        try {
          const ev = JSON.parse(e.data) as WSEvent<any>;
          handleEvent(ev);
        } catch { /* ignore */ }
      };
      ws.onclose = () => {
        if (cancelled) return;
        const delay = Math.min(30_000, 1000 * 2 ** retry.current);
        retry.current += 1;
        setTimeout(connect, delay);
      };
      ws.onerror = () => ws.close();
    };

    connect();
    return () => { cancelled = true; ref.current?.close(); };
  }, [token]);
}

function handleEvent(ev: WSEvent<any>) {
  const live = useLiveStore.getState();
  switch (ev.type) {
    case 'ticker.update':
      live.setTicker(ev.payload);
      break;
    case 'sale.created':
      live.pushSale({ code: ev.payload.invoice_code, total: ev.payload.total });
      break;
    case 'inventory.low_stock':
      // Surfaced via ticker low_stock_count; no extra state for now.
      break;
    case 'invoice.paid':
    case 'notification.new':
      // React Query consumers refetch on focus; nothing to do here.
      break;
  }
}
