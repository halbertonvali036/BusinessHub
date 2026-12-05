import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { t } from '../../i18n';
import { cn } from '../../utils/cn';

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
};

/**
 * Consistent empty state. It explains what is missing and offers the next real
 * action, rather than leaving a blank table or panel.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center px-6 text-center',
        compact ? 'py-8' : 'py-12',
        className,
      )}
    >
      <span className="relative mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-raised text-muted">
        <span className="absolute inset-0 rounded-xl border border-brand/10" aria-hidden="true" />
        <Icon size={19} aria-hidden="true" />
      </span>
      <p className="text-[13px] font-semibold text-ink">{t(title)}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-xs leading-5 text-muted">{t(description)}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
