interface BrandProps {
  /** Tile edge in px — the wordmark scales with it. */
  size?: number;
  /** Show only the mark (icon mode). */
  iconOnly?: boolean;
  /** Hide the small Latin caption under the wordmark. */
  compact?: boolean;
  /** Render the wordmark for dark (pine) surfaces. */
  onDark?: boolean;
}

/**
 * The بلوك mark: a saffron block with the price-tag notch, holding a
 * smaller pine block — block-in-block. Wordmark set in Alexandria.
 * Works flat at any size, in print, on sand or on pine.
 */
export function Brand({ size = 36, iconOnly = false, compact = false, onDark = false }: BrandProps) {
  const notch = Math.max(6, size * 0.22);
  const tile = (
    <span
      className="grid place-items-center shrink-0 select-none"
      style={{
        width: size,
        height: size,
        background: 'var(--brand)',
        clipPath: `polygon(${notch}px 0, 100% 0, 100% 100%, 0 100%, 0 ${notch}px)`,
      }}
      aria-hidden
    >
      <span
        style={{
          width: size * 0.42,
          height: size * 0.42,
          background: 'var(--pine)',
          clipPath: `polygon(${notch * 0.45}px 0, 100% 0, 100% 100%, 0 100%, 0 ${notch * 0.45}px)`,
        }}
      />
    </span>
  );

  if (iconOnly) return tile;

  return (
    <span className="inline-flex items-center gap-2.5">
      {tile}
      <span className="flex flex-col leading-none">
        <span
          className="font-display font-extrabold"
          style={{ fontSize: size * 0.52, color: onDark ? 'var(--cream)' : 'var(--text1)' }}
        >
          بلوك
        </span>
        {!compact && (
          <span
            className="font-mono font-medium"
            style={{
              fontSize: size * 0.21,
              color: onDark ? 'var(--brand)' : 'var(--brand-deep)',
              letterSpacing: '0.30em',
              marginTop: 3,
            }}
          >
            DUKKAN OS
          </span>
        )}
      </span>
    </span>
  );
}
