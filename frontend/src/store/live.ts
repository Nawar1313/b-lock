import { create } from 'zustand';

interface TickerState {
  today_revenue: number;
  low_stock_count: number;
  last_invoice: { code: string; total: number };
  top_product: { name: string; total: number };
  now: string;
}

interface LiveState {
  ticker: TickerState | null;
  recentSales: { code: string; total: number; at: string }[];
  setTicker: (t: TickerState) => void;
  pushSale: (s: { code: string; total: number }) => void;
}

export const useLiveStore = create<LiveState>((set) => ({
  ticker: null,
  recentSales: [],
  setTicker: (ticker) => set({ ticker }),
  pushSale: (s) =>
    set((st) => ({
      recentSales: [{ ...s, at: new Date().toISOString() }, ...st.recentSales].slice(0, 20),
    })),
}));
