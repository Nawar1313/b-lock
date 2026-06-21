import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUIStore } from '@/store/ui';

/**
 * Global keyboard shortcuts. Mounted once in the Shell so they're
 * always active when the user is signed in. Skipped while typing in
 * an input/textarea so we don't hijack normal typing.
 */
export function useShortcuts() {
  const nav = useNavigate();
  const setPaletteOpen = useUIStore((s) => s.setPaletteOpen);
  const setAIChatOpen = useUIStore((s) => s.setAIChatOpen);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const inField = t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t?.isContentEditable;

      // Cmd/Ctrl+K — palette (also handled inside CommandPalette but
      // we keep this as a backup so shortcut works even when palette
      // hasn't been opened yet).
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }

      // ? = open AI chat (without modifiers, only when not typing).
      if (!inField && e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (!inField && e.key === '?' && e.shiftKey) {
        e.preventDefault();
        setAIChatOpen(true);
        return;
      }

      if (inField) return;

      // Page jumps via "G then X" (vim-style). To keep things simple we
      // do single-letter jumps on plain keypresses:
      //   D = dashboard, I = inventory, V = invoices (V for "voucher"),
      //   S = sales, P = promotions, T = settings (T for "tweak")
      const map: Record<string, string> = {
        d: '/', i: '/inventory', v: '/invoices', s: '/sales',
        p: '/promotions', t: '/settings',
      };
      if (map[e.key.toLowerCase()] && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        nav(map[e.key.toLowerCase()]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nav, setPaletteOpen, setAIChatOpen]);
}
