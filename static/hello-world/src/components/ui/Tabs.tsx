import type { ReactNode } from 'react';
import { t } from '../../i18n';
import { cn } from '../../utils/cn';
import { CountBadge } from './Badge';

export type TabItem = {
  id: string;
  label: string;
  count?: number;
  icon?: ReactNode;
};

type TabsProps = {
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
  className?: string;
  ariaLabel?: string;
  /** `pill` is the default product style; `underline` suits dense toolbars. */
  variant?: 'pill' | 'underline';
};

/**
 * Controlled tabs. The bar scrolls horizontally rather than forcing the page
 * wider than the viewport, which matters at 375px inside the Jira iframe.
 */
export function Tabs({
  items,
  value,
  onChange,
  className,
  ariaLabel = 'Sections',
  variant = 'pill',
}: TabsProps) {
  if (variant === 'underline') {
    return (
      <div className={cn('border-b border-line', className)}>
        <div role="tablist" aria-label={t(ariaLabel)} className="no-scrollbar -mb-px flex gap-1 overflow-x-auto">
          {items.map((item) => {
            const selected = item.id === value;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => onChange(item.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-medium transition-colors duration-150',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-inset',
                  selected
                    ? 'border-brand text-brand'
                    : 'border-transparent text-muted hover:border-line hover:text-ink',
                )}
              >
                {item.icon}
                {t(item.label)}
                {typeof item.count === 'number' ? <CountBadge count={item.count} /> : null}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className={cn('min-w-0', className)}>
      <div
        role="tablist"
        aria-label={t(ariaLabel)}
        className="no-scrollbar inline-flex max-w-full gap-0.5 overflow-x-auto rounded-lg border border-line bg-raised/80 p-1"
      >
        {items.map((item) => {
          const selected = item.id === value;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onChange(item.id)}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-all duration-150',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40',
                selected
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-muted hover:bg-surface/60 hover:text-ink',
              )}
            >
              {item.icon}
              {t(item.label)}
              {typeof item.count === 'number' ? <CountBadge count={item.count} /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
