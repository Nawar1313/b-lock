import { useEffect, useState } from 'react';

/** A persisted "recently touched" item — used by the command palette and
 *  the dashboard's quick-access tiles. Type discriminates the kind so we
 *  can group by page/product/invoice in one localStorage list. */
export interface RecentItem {
  id: string;
  type: 'page' | 'product' | 'invoice';
  label: string;
  path: string;
  /** Epoch ms when it was last touched. Used for ordering. */
  ts: number;
}

const KEY = 'block-recents';
const MAX = 12;

const read = (): RecentItem[] => {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    return JSON.parse(raw) as RecentItem[];
  } catch {
    return [];
  }
};

const write = (items: RecentItem[]) => {
  localStorage.setItem(KEY, JSON.stringify(items));
};

/**
 * Tracks the user's most recently visited pages and items. Returns both
 * the live list and a `record` function to push new entries. New entries
 * deduplicate by `id`, bump to the front, and the list is capped at
 * MAX items so localStorage stays small.
 */
export function useRecents() {
  const [items, setItems] = useState<RecentItem[]>(() => read());

  // Listen for cross-tab updates so the palette stays in sync if the
  // user has the dashboard open in two windows.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) setItems(read());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const record = (it: Omit<RecentItem, 'ts'>) => {
    const next = [{ ...it, ts: Date.now() }, ...read().filter((x) => x.id !== it.id)].slice(0, MAX);
    write(next);
    setItems(next);
  };

  const clear = () => { write([]); setItems([]); };

  return { items, record, clear };
}
