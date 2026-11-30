import { cn } from '../../utils/cn';

/**
 * Loading placeholders use a soft shimmer instead of a hard pulse. `animate-pulse`
 * remains as a fallback for browsers that ignore the pseudo-element sweep.
 */
export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'relative block animate-pulse overflow-hidden rounded-md bg-line/70',
        'after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer',
        'after:bg-gradient-to-r after:from-transparent after:via-white/30 after:to-transparent dark:after:via-white/10',
        className,
      )}
      aria-hidden="true"
    />
  );
}

export function TableSkeleton({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <tr key={rowIndex} className="border-b border-line/70">
          {Array.from({ length: columns }).map((__, columnIndex) => (
            <td key={columnIndex} className="px-4 py-3">
              <Skeleton
                className={cn('h-3.5', columnIndex === 0 ? 'w-32' : columnIndex === 1 ? 'w-24' : 'w-16')}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function CardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="bh-card p-5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-4 h-7 w-32" />
          <Skeleton className="mt-3 h-3 w-40" />
        </div>
      ))}
    </div>
  );
}
