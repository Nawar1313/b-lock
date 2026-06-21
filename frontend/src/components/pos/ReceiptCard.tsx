import type { ReactNode } from 'react';

type Tone = 'default' | 'red' | 'amber' | 'green' | 'blue';

/**
 * Receipt-paper card. Sharp corners, monospaced contents, optional
 * marker stripe on the leading edge, and an optional barcode footer
 * baked-in via the `barcode` slot. The body is rendered as-is so the
 * caller controls padding/typography.
 */
export function ReceiptCard({
  children,
  tone = 'default',
  paper = false,
  className = '',
  perforated = false,
  scanZone = false,
}: {
  children: ReactNode;
  /** Marker stripe colour. Default is the receipt cream. */
  tone?: Tone;
  /** When true, flip to a cream "paper" background (ink text). */
  paper?: boolean;
  /** Top + bottom punched circles (page bg shows through). */
  perforated?: boolean;
  /** Adds `.scan-zone` so a `<ScanLaser/>` child animates inside. */
  scanZone?: boolean;
  className?: string;
}) {
  const toneClass =
    tone === 'red' ? 'receipt--accent' :
    tone === 'amber' ? 'receipt--accent-amber' :
    tone === 'green' ? 'receipt--accent-green' :
    tone === 'blue' ? 'receipt--accent-blue' :
    '';

  return (
    <div
      className={[
        'receipt',
        paper ? 'receipt--paper' : '',
        toneClass,
        perforated ? 'receipt-perf' : '',
        scanZone ? 'scan-zone' : '',
        className,
      ].filter(Boolean).join(' ')}
    >
      {children}
    </div>
  );
}
