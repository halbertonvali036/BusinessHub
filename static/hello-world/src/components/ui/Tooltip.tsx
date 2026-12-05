import type { ReactNode } from 'react';
import { t } from '../../i18n';
import { cn } from '../../utils/cn';

type TooltipProps = {
  label: string;
  side?: 'right' | 'top';
  children: ReactNode;
  className?: string;
};

/**
 * Lightweight tooltip for icon-only controls.
 *
 * The trigger is wrapped in a focusable group, so the same hint appears for
 * keyboard users. `aria-hidden` keeps the duplicated text out of screen-reader
 * output; the wrapped control still needs its own accessible label.
 */
export function Tooltip({ label, side = 'right', children, className }: TooltipProps) {
  return (
    <span className={cn('group/tip relative inline-flex', className)}>
      {children}
      <span
        role="tooltip"
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute z-50 whitespace-nowrap rounded-md border border-white/10',
          'bg-slate-950 px-2 py-1 text-2xs font-medium text-white opacity-0 shadow-pop',
          'transition-opacity duration-150 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100',
          side === 'right' ? 'left-full top-1/2 ml-3 -translate-y-1/2' : 'bottom-full left-1/2 mb-2 -translate-x-1/2',
        )}
      >
        {t(label)}
      </span>
    </span>
  );
}
