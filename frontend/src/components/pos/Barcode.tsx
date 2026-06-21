import { useMemo } from 'react';

/**
 * Decorative barcode strip. Pure CSS via `repeating-linear-gradient` —
 * cheap to render and looks like a real Code-128 from a distance. The
 * `seed` only affects the optional caption ("00 2044 47239 8") so each
 * card gets a distinct "scan code". Pass a className for sizing/colour.
 */
export function Barcode({
  seed = '',
  caption = true,
  className = '',
  size = 'md',
}: {
  seed?: string;
  caption?: boolean;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const code = useMemo(() => {
    // Deterministic 11-digit "barcode number" from the seed string.
    let h = 0;
    for (const c of seed || 'BLOCK') {
      h = (h * 33 + c.charCodeAt(0)) & 0x7fffffff;
    }
    const digits = String(h).padStart(11, '0').slice(0, 11);
    return `${digits.slice(0, 1)}  ${digits.slice(1, 5)}  ${digits.slice(5, 9)}  ${digits.slice(9)}`;
  }, [seed]);

  const sizeClass = size === 'sm' ? 'barcode--thin' : size === 'lg' ? 'barcode--thick' : '';

  return (
    <div className={className}>
      <div className={`barcode ${sizeClass}`} aria-hidden />
      {caption && <div className="barcode-caption mt-1">{code}</div>}
    </div>
  );
}
