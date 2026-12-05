import type { ReactNode } from 'react';
import { t } from '../../i18n';
import { cn } from '../../utils/cn';

type PageHeaderProps = {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: ReactNode;
  /** Small chips or status rows shown under the description. */
  meta?: ReactNode;
  className?: string;
};

/**
 * Page-level heading used by every route.
 *
 * Actions stay in normal flow on small screens instead of collapsing into a
 * menu, so the primary task is always one tap away inside the Jira iframe.
 */
export function PageHeader({ title, description, eyebrow, actions, meta, className }: PageHeaderProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between',
        className,
      )}
    >
      <div className="min-w-0">
        {eyebrow ? (
          <p className="mb-1.5 flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-[0.14em] text-brand">
            <span className="h-1 w-1 rounded-full bg-brand" aria-hidden="true" />
            {t(eyebrow)}
          </p>
        ) : null}
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-[26px]">
          {t(title)}
        </h1>
        {description ? (
          <p className="mt-1.5 max-w-2xl text-[13px] leading-6 text-muted">{t(description)}</p>
        ) : null}
        {meta ? <div className="mt-3 flex flex-wrap items-center gap-2">{meta}</div> : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">{actions}</div>
      ) : null}
    </div>
  );
}
