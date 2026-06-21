# Design System Master File — بلوك · «الدُكّان» (Dukkān)

> **LOGIC:** When building a specific page, first check `design-system/block/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** Block (بلوك) — Arabic-first (RTL) grocery-store management app
**Identity concept:** the neighborhood dukkān elevated — pine chalkboard, sand paper, saffron price-tags
**Stack:** React 18 + Vite + Tailwind + framer-motion; tokens in `frontend/src/styles/globals.css`
**Updated:** 2026-06-11 (fourth and final redesign — ground-up identity build)

---

## The Identity (what makes this OURS)

1. **The ◼ block mark.** The app is named بلوك. A small saffron square with a notched
   corner precedes every section heading (`.receipt-head::before`), marks the active
   nav row, sits inside the logo, and ticks the page-header hairline. One mark, everywhere.
2. **The notch (price-tag cut).** One clipped corner on logo, icon tiles (`.stat-icon`),
   PageHeader tiles, counters, avatars, the FAB (`clip-path: polygon(Npx 0, …)`).
   Squares with a notch — never plain rounded squares for identity surfaces.
3. **The awning (`.tape-strip`).** A saffron diagonal-stripe canopy line. Used exactly
   twice: crowning the dashboard welcome card and the login form. Don't spread it.
4. **The chalkboard.** Sidebar, AI-chat header, and login hero are deep pine with cream
   text — the dark board behind the counter. Content lives on warm sand + cream cards.
5. **Saffron is sacred.** `#e9a13b` appears as: the one CTA («بيع جديد»), the active
   ◼ marks, key data series, the brand. Never as body text on light (use `--brand-deep`
   `#8a5a14` for that), never as a background wash.
6. **Bespoke icons.** `NavIcons.tsx` is a hand-drawn filled-geometry set (no strokes):
   idle = translucent cream silhouettes, active = saffron blocks with pine cutouts.
   New nav entries must be drawn in this language, not imported from Lucide.

## Color Palette

| Role | Value | CSS Variable |
|------|-------|--------------|
| Canvas (sand) | `#f4eddc` | `--bg-0` |
| Canvas recessed | `#eadfc6` | `--bg-1` |
| Card (cream) | `#fdfbf4` | `--card` |
| Card fill | `#f3ecd9` | `--card-2` |
| Hairlines | `#e3d9bf` / `#ece4cf` / `#cfc3a2` | `--border` / `-2` / `-strong` |
| **Pine (chrome)** | `#16261f` / `#20342a` / `#2b4537` | `--pine` / `-2` / `-3` |
| Cream on pine | `#f4eddc` / 66% / 42% | `--cream` / `-dim` / `-fade` |
| **Saffron** | `#e9a13b` (hover `#d18a1f`) | `--brand` / `--brand-2` |
| Saffron-ink (text) | `#8a5a14` | `--brand-deep` |
| Saffron tint | `#f9efd8` | `--brand-tint` |
| Ink | `#20261c` / `#4a5142` / `#636a58` | `--text1/2/3` |
| Success | `#3a7d44` | `--green` |
| Warning | `#b07514` | `--yellow` |
| Destructive | `#c54632` | `--red` |
| Info | `#41699c` | `--blue` |
| Marketing | `#b04a7c` | `--pink` |

**Page hues** (`utils/theme.ts`): dashboard saffron-ink, inventory amber, shipments
teal-pine `#2e6f63`, suppliers ledger-blue, invoices clay `#a8543a`, sales market-green,
insights aubergine `#7b4a9e`, promotions berry, settings warm-slate `#6a6f5c`.
Hue = solid notched tile fill (white icon) + hairline tick + active chips. Surfaces stay cream.

## Typography

- **Display — `Alexandria`** (600–800): every h1/h2/h3 (global rule), section heads,
  stat labels, buttons, brand. This face IS the voice of the app.
- **Body — `IBM Plex Sans Arabic`** (400–600).
- **Figures — `JetBrains Mono`** via `.tab-nums`, LTR inside RTL. Money is always mono.
- Base 14px · section heads 11.5px/700 display · page titles 21px/700 · greeting 22px/800.

## Layout Architecture (the "from 0" frame)

```
┌──────────────────────────────┬─────────────┐
│ AppHeader (60px, one row):   │  Sidebar    │
│ [☰][بحث…][هدف اليوم ▰▰▱ 34%] │  (pine      │
│        […][●مباشر][+بيع جديد][🔔] │  chalkboard,│
├──────────────────────────────┤  240px,     │
│ main → sheet:                │  ◼ slides   │
│   max-w 1240px, px-8 py-8    │  between    │
│   PageHeader → toolbar →     │  rows)      │
│   content, gap-5/6           │             │
└──────────────────────────────┴─────────────┘
```
- ONE header row. The old TopBar + goal bar + KPI strip are gone; the daily-goal is a
  compact meter in the header, and the live figures belong to the dashboard's welcome card.
- «بيع جديد» (→ `/invoices?new=1`) is the only saffron key in the chrome.

## Components (canonical)

| Component | Class / File | Identity detail |
|-----------|--------------|-----------------|
| Section head | `.receipt-head` | ◼ saffron mark baked into `::before` |
| KPI tile | `.stat-card` + `StatCard` | notched solid hue tile, ink mono value |
| Filter pill | `.chip` + `Chip` | active = hue tint + inset bottom bar |
| Card | `.card3d` / `.receipt` | cream, 12px, hairline; tone stripe variants |
| Receipt row | `.leader` | dotted leader between label and figure |
| Buttons | `.btn-primary` (saffron tag) / `.btn-pos` (weighted key) / `.btn-ghost` | primary presses down 2px |
| Charts | `Charts3D.tsx` | saffron data on sand comparison, ink labels |
| Brand | `Brand.tsx` (`onDark` for pine) | block-in-block, notched |
| Splash | `SplashScreen` | pine board, mark assembles, ~1.3s, CSS/timer exit only |

## Accessibility (locked in)

- Buttons keep the global `:focus-visible` ring; inputs swap to border+shadow.
- `prefers-reduced-motion` global collapse + `<MotionConfig reducedMotion="user">`.
- Saffron never carries small text on light; `--brand-deep` does (≥4.5:1 on cream).
- Icon-only buttons labeled in Arabic; toasts `role="status"`; modal ESC + `role="dialog"`.

## Anti-Patterns (Do NOT use)

- ❌ Generic identity: default Tailwind grays/blues, Inter/Noto-everything, plain Lucide nav icons
- ❌ Dark full-app themes, glassmorphism, gradients-as-decoration, glows, aurora anything
- ❌ Saffron as long text on light, or flooding card backgrounds
- ❌ A second CTA color competing with «بيع جديد»
- ❌ Rounded-square icon chips without the notch on identity surfaces
- ❌ Re-adding chrome rows above the content (the one-header rule)
- ❌ Emojis in UI; physical CSS (`left/right`) that breaks RTL
- ❌ Tailwind utility classes on `<body>`; framer-gated unmounts for boot UI

## Pre-Delivery Checklist

- [ ] Section heads use `.receipt-head` (the ◼ comes free)
- [ ] Identity surfaces carry the notch; hue arrives via `--tone`/`PAGE_THEMES`
- [ ] Headings render in Alexandria; figures in mono LTR
- [ ] Saffron count on screen: CTA + marks + one data series, nothing else
- [ ] Keyboard ring, ESC, aria-labels, reduced-motion verified
- [ ] Contrast on cream measured (≥4.5:1 body)
- [ ] 375 / 768 / 1024 / 1440 px; RTL checked
- [ ] `npm run build` passes
