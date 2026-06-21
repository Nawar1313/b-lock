/**
 * Red laser sweep that travels top→bottom across the parent. Parent must
 * be `position: relative` with `overflow: hidden` (the `.scan-zone`
 * helper handles both). Strictly decorative — no JS, no layout cost.
 */
export function ScanLaser({ className = '' }: { className?: string }) {
  return <span className={`scan-laser ${className}`} aria-hidden />;
}
