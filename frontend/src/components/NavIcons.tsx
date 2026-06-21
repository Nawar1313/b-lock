/**
 * Bespoke icon set — «الدُكّان» edition. Nine hand-drawn, block-geometric
 * marks designed for the pine sidebar. Two-tone language:
 *   idle   → translucent cream silhouettes
 *   active → SAFFRON blocks with pine cutout details
 * No strokes — everything is filled shapes, like the ◼ brand mark.
 */
interface IconProps {
  active?: boolean;
  size?: number;
}

const SAFFRON = '#e9a13b';
const PINE    = '#16261f';
const IDLE    = 'rgba(244, 237, 220, 0.45)';
const IDLE_2  = 'rgba(244, 237, 220, 0.70)';

const main = (active?: boolean) => (active ? SAFFRON : IDLE);
const cut  = (active?: boolean) => (active ? PINE : IDLE_2);

/** Four blocks, one offset — the بلوك mark itself. */
export function IconDashboard({ active, size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3" y="3" width="9" height="9" rx="1.5" fill={main(active)} />
      <rect x="14" y="3" width="7" height="9" rx="1.5" fill={main(active)} opacity={active ? 1 : 0.55} />
      <rect x="3" y="14" width="7" height="7" rx="1.5" fill={main(active)} opacity={active ? 1 : 0.55} />
      <rect x="12" y="14" width="9" height="7" rx="1.5" fill={main(active)} />
    </svg>
  );
}

/** Produce crate with slats. */
export function IconBox({ active, size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4 7h16l-1.2 13.2a1.5 1.5 0 0 1-1.5 1.3H6.7a1.5 1.5 0 0 1-1.5-1.3L4 7Z" fill={main(active)} />
      <rect x="5.4" y="10" width="13.2" height="1.6" fill={cut(active)} />
      <rect x="5.8" y="14" width="12.4" height="1.6" fill={cut(active)} />
      <rect x="9" y="3" width="6" height="2.4" rx="1" fill={main(active)} />
    </svg>
  );
}

/** Two stacked shipment boxes. */
export function IconCrates({ active, size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="6.5" y="3.5" width="11" height="8" rx="1.2" fill={main(active)} opacity={active ? 1 : 0.6} />
      <rect x="11" y="3.5" width="2" height="3.6" fill={cut(active)} />
      <rect x="3.5" y="13" width="11" height="8" rx="1.2" fill={main(active)} />
      <rect x="8" y="13" width="2" height="3.6" fill={cut(active)} />
      <rect x="16.5" y="13" width="4" height="8" rx="1.2" fill={main(active)} opacity={active ? 1 : 0.6} />
    </svg>
  );
}

/** Blocky delivery truck. */
export function IconTruck({ active, size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="2" y="6" width="12" height="10" rx="1.2" fill={main(active)} />
      <path d="M14 9h4.2a1.5 1.5 0 0 1 1.2.6l2.1 2.8a1.5 1.5 0 0 1 .3.9V15a1 1 0 0 1-1 1H14V9Z" fill={main(active)} opacity={active ? 1 : 0.6} />
      <circle cx="7" cy="17.5" r="2.4" fill={main(active)} />
      <circle cx="7" cy="17.5" r="1" fill={cut(active)} />
      <circle cx="17.5" cy="17.5" r="2.4" fill={main(active)} />
      <circle cx="17.5" cy="17.5" r="1" fill={cut(active)} />
    </svg>
  );
}

/** Receipt with a torn zigzag foot. */
export function IconReceipt({ active, size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M6 2.5h12V19l-2-1.6-2 1.6-2-1.6-2 1.6-2-1.6L6 19V2.5Z" fill={main(active)} transform="translate(0 1.2)" />
      <rect x="8.4" y="6.4" width="7.2" height="1.7" fill={cut(active)} />
      <rect x="8.4" y="10" width="7.2" height="1.7" fill={cut(active)} />
      <rect x="8.4" y="13.6" width="4" height="1.7" fill={cut(active)} />
    </svg>
  );
}

/** Three market bars, tallest leading. */
export function IconChart({ active, size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3.5" y="12" width="4.6" height="8.5" rx="1" fill={main(active)} opacity={active ? 1 : 0.55} />
      <rect x="9.7" y="7" width="4.6" height="13.5" rx="1" fill={main(active)} opacity={active ? 1 : 0.75} />
      <rect x="15.9" y="3" width="4.6" height="17.5" rx="1" fill={main(active)} />
      {active && <rect x="15.9" y="3" width="4.6" height="3.4" rx="1" fill={cut(active)} opacity={0.85} />}
    </svg>
  );
}

/** Four-point spark — the insight star. */
export function IconSpark({ active, size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 2.5c.9 4.6 2.4 6.1 7 7-4.6.9-6.1 2.4-7 7-.9-4.6-2.4-6.1-7-7 4.6-.9 6.1-2.4 7-7Z" fill={main(active)} />
      <path d="M18.6 14.5c.45 2.3 1.2 3.05 3.5 3.5-2.3.45-3.05 1.2-3.5 3.5-.45-2.3-1.2-3.05-3.5-3.5 2.3-.45 3.05-1.2 3.5-3.5Z" fill={active ? SAFFRON : IDLE_2} opacity={active ? 0.75 : 1} />
    </svg>
  );
}

/** Price tag with punched hole — the promotion mark. */
export function IconTag({ active, size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M11.4 2.8a2 2 0 0 1 1.5-.6l6 .3a2 2 0 0 1 1.9 1.9l.3 6a2 2 0 0 1-.6 1.5l-9.2 9.2a2 2 0 0 1-2.8 0l-6.2-6.2a2 2 0 0 1 0-2.8l9.1-9.3Z" fill={main(active)} />
      <circle cx="16.2" cy="7.8" r="1.7" fill={cut(active)} />
    </svg>
  );
}

/** Legacy star export — promotions used IconStar before IconTag existed. */
export function IconStar(props: IconProps) {
  return <IconTag {...props} />;
}

/** Control sliders — settings without the cliché gear. */
export function IconSettings({ active, size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3" y="5" width="18" height="2.6" rx="1.3" fill={main(active)} opacity={active ? 1 : 0.55} />
      <rect x="13.5" y="3.6" width="4.4" height="5.4" rx="1.2" fill={main(active)} />
      {active && <rect x="15" y="5.1" width="1.4" height="2.4" fill={cut(active)} />}
      <rect x="3" y="11.2" width="18" height="2.6" rx="1.3" fill={main(active)} opacity={active ? 1 : 0.55} />
      <rect x="6" y="9.8" width="4.4" height="5.4" rx="1.2" fill={main(active)} />
      {active && <rect x="7.5" y="11.3" width="1.4" height="2.4" fill={cut(active)} />}
      <rect x="3" y="17.4" width="18" height="2.6" rx="1.3" fill={main(active)} opacity={active ? 1 : 0.55} />
      <rect x="11" y="16" width="4.4" height="5.4" rx="1.2" fill={main(active)} />
      {active && <rect x="12.5" y="17.5" width="1.4" height="2.4" fill={cut(active)} />}
    </svg>
  );
}

/** Kept for compatibility — small blocky bot. */
export function IconRobot({ size = 16, color = 'currentColor' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="4" y="9" width="16" height="11" rx="2" fill={color} />
      <rect x="8" y="13" width="2.4" height="2.4" rx="0.6" fill={PINE} />
      <rect x="13.6" y="13" width="2.4" height="2.4" rx="0.6" fill={PINE} />
      <rect x="10.8" y="3" width="2.4" height="4.5" rx="1" fill={color} />
    </svg>
  );
}
