import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

/** Order matters — the index in this array determines whether moving
 *  from page A to page B is "forward" (deeper) or "backward" (out). */
const PAGE_ORDER = ['/', '/inventory', '/invoices', '/sales', '/promotions', '/settings'];

const indexOf = (path: string) => {
  // Strip query/hash and trailing slashes.
  const clean = path.split('?')[0].split('#')[0].replace(/\/$/, '') || '/';
  const i = PAGE_ORDER.indexOf(clean);
  return i === -1 ? 0 : i;
};

/**
 * Returns -1 / 0 / +1 indicating navigation direction. -1 = back (closer
 * to home), +1 = forward (deeper), 0 = same page or first render. The
 * AnimatedRoutes wrapper consumes this to flip its slide direction so
 * forward navigation animates leading→trailing and back navigation
 * animates trailing→leading. Subtle but conveys spatial sense.
 */
export function useNavDirection(): number {
  const location = useLocation();
  const lastIdx = useRef<number>(indexOf(location.pathname));
  const lastDir = useRef<number>(0);

  useEffect(() => {
    const idx = indexOf(location.pathname);
    if (idx > lastIdx.current) lastDir.current = 1;
    else if (idx < lastIdx.current) lastDir.current = -1;
    else lastDir.current = 0;
    lastIdx.current = idx;
  }, [location.pathname]);

  return lastDir.current;
}
