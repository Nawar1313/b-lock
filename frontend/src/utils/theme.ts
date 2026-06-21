/**
 * Per-page hues — «الدُكّان» edition.
 *
 * Warm market inks, deep enough for white-on-hue tiles and AA text on
 * cream. The hue marks the page (header tile, hairline tick, active
 * chips, key figures) — surfaces stay cream, saffron stays the one CTA.
 */

export interface PageTheme {
  /** Deep hue — safe as a solid tile fill behind white, and as text on cream. */
  color: string;
  /** Soft fill for selected rows / icon chips. */
  gradient: string;
  /** Faint background tint. */
  bg: string;
  /** Border at low alpha. */
  border: string;
  /** Soft shadow tint (rarely used). */
  glow: string;
}

const make = (hex: string, r: number, g: number, b: number): PageTheme => ({
  color:    hex,
  gradient: `rgba(${r},${g},${b},0.10)`,
  bg:       `rgba(${r},${g},${b},0.09)`,
  border:   `rgba(${r},${g},${b},0.30)`,
  glow:     `rgba(${r},${g},${b},0.18)`,
});

export const PAGE_THEMES: Record<string, PageTheme> = {
  dashboard:  make('#8a5a14', 138,  90,  20), // saffron-ink (home = the brand)
  inventory:  make('#b07514', 176, 117,  20), // amber
  shipments:  make('#2e6f63',  46, 111,  99), // teal-pine
  suppliers:  make('#41699c',  65, 105, 156), // ledger blue
  invoices:   make('#a8543a', 168,  84,  58), // clay
  sales:      make('#3a7d44',  58, 125,  68), // market green
  insights:   make('#7b4a9e', 123,  74, 158), // aubergine (AI)
  promotions: make('#b04a7c', 176,  74, 124), // berry
  settings:   make('#6a6f5c', 106, 111,  92), // warm slate
};

export const DEFAULT_THEME = PAGE_THEMES.dashboard;
