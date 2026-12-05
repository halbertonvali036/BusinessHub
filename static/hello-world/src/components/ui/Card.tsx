import type { HTMLAttributes, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { t, tNode } from '../../i18n';
import { cn } from '../../utils/cn';

/** Base surface used by every panel in the application. */
export function Card({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('bh-card min-w-0', className)} {...rest}>
      {children}
    </div>
  );
}

type CardHeaderProps = {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  icon?: LucideIcon;
  className?: string;
  /** Remove the bottom divider for cards that visually continue into content. */
  bordered?: boolean;
};

export function CardHeader({
  title,
  description,
  action,
  icon: Icon,
  className,
  bordered = true,
}: CardHeaderProps) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5',
        bordered && 'border-b border-line',
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon ? (
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line bg-raised text-muted">
            <Icon size={14} aria-hidden="true" />
          </span>
        ) : null}
        <div className="min-w-0">
          <h2 className="truncate text-[13px] font-semibold tracking-tight text-ink">{tNode(title)}</h2>
          {description ? (
            <p className="mt-0.5 text-2xs leading-4 text-muted">{tNode(description)}</p>
          ) : null}
        </div>
      </div>
      {action ? <div className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-1.5 sm:w-auto">{action}</div> : null}
    </div>
  );
}

export function CardBody({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('p-4 sm:p-5', className)} {...rest}>
      {children}
    </div>
  );
}

export function CardFooter({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5', className)}
      {...rest}
    >
      {children}
    </div>
  );
}
