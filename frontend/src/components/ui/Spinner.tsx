interface Props {
  size?: number;
  className?: string;
}

/**
 * Inline spinner used inside loading buttons. CSS-only animation, no
 * library dependency. Accepts `size` in pixels (default 16) which scales
 * the SVG cleanly.
 */
export function Spinner({ size = 16, className = '' }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={`spinner ${className}`}
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="10"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="48"
        strokeDashoffset="36"
      />
    </svg>
  );
}
