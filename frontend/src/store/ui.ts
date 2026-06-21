import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface UIState {
  /** Sidebar visibility (drawer mode on mobile). */
  sidebarOpen: boolean;
  setSidebarOpen: (v: boolean) => void;

  /** Mini sidebar (icons only, desktop only). */
  sidebarMini: boolean;
  setSidebarMini: (v: boolean) => void;

  /** Command palette (Cmd+K) is currently open. */
  paletteOpen: boolean;
  setPaletteOpen: (v: boolean) => void;

  /** AI Chat panel visibility — kept here so the palette can open it. */
  aiChatOpen: boolean;
  setAIChatOpen: (v: boolean) => void;
}

/**
 * Cross-cutting UI state. The two persisted bits (`sidebarOpen`,
 * `sidebarMini`) survive reloads. Ephemeral bits like palette/aiChat
 * always reset.
 */
export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      sidebarOpen: true,
      setSidebarOpen: (v) => set({ sidebarOpen: v }),
      sidebarMini: false,
      setSidebarMini: (v) => set({ sidebarMini: v }),
      paletteOpen: false,
      setPaletteOpen: (v) => set({ paletteOpen: v }),
      aiChatOpen: false,
      setAIChatOpen: (v) => set({ aiChatOpen: v }),
    }),
    {
      name: 'block-ui',
      partialize: (s) => ({ sidebarOpen: s.sidebarOpen, sidebarMini: s.sidebarMini }) as Partial<UIState>,
    },
  ),
);
