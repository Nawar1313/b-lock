/**
 * Animated placeholder used in place of real content while it's loading.
 * The shimmer is purely CSS — no JS animation, no perf cost.
 */
interface Props {
  className?: string;
  /** Multiple stacked rows of equal-height skeletons. */
  rows?: number;
}

export function Skeleton({ className = '', rows = 1 }: Props) {
  if (rows > 1) {
    return (
      <div className="flex flex-col gap-2">
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className={className} />
        ))}
      </div>
    );
  }
  return <div className={`skeleton ${className}`} />;
}

/** Convenient pre-shaped skeleton for KPI cards. */
export function SkeletonKPI() {
  return (
    <div className="card3d p-4">
      <Skeleton className="h-3 w-24 mb-2" />
      <Skeleton className="h-9 w-20" />
    </div>
  );
}

/** Convenient pre-shaped skeleton for a table row. */
export function SkeletonRow({ cols = 5 }: { cols?: number }) {
  return (
    <div className="flex gap-4 px-4 py-3 border-t border-[var(--border-2)]">
      {Array.from({ length: cols }).map((_, i) => (
        <Skeleton key={i} className="h-4 flex-1" />
      ))}
    </div>
  );
}
