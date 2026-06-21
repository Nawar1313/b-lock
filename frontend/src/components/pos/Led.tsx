/**
 * Physical-looking LED dot with a glassy highlight + soft glow. Used as
 * a status indicator on receipt cards (red = at risk, amber = warning,
 * green = healthy, blue = info).
 */
export function Led({
  tone = 'green',
  steady = false,
  className = '',
}: {
  tone?: 'red' | 'amber' | 'green' | 'blue';
  steady?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`led led--${tone} ${steady ? 'led--steady' : ''} ${className}`}
      aria-hidden
    />
  );
}
