import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { t, tNode } from '../../i18n';
import { cn } from '../../utils/cn';
import { Sparkline } from './Sparkline';

type StatCardProps = {
  label: string;
  value: string;
  icon: LucideIcon;
  hint?: string;
  delta?: number;
  deltaLabel?: string;
  tone?: 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'purple';
  footer?: ReactNode;
  /** Optional trend series. Values are already authorized by the caller. */
  spark?: number[];
  className?: string;
};

const TONES: Record<NonNullable<StatCardProps['tone']>, { icon: string; spark: string; line: string }> = {
  brand: {
    icon: 'border-brand/15 bg-brand-soft text-brand',
    spark: 'rgb(var(--bh-brand))',
    line: 'from-brand/70 to-brand/0',
  },
  success: {
    icon: 'border-success/20 bg-success-soft text-success',
    spark: 'rgb(var(--bh-success))',
    line: 'from-success/70 to-success/0',
  },
  warning: {
    icon: 'border-warning/20 bg-warning-soft text-warning',
    spark: 'rgb(var(--bh-warning))',
    line: 'from-warning/70 to-warning/0',
  },
  danger: {
    icon: 'border-danger/20 bg-danger-soft text-danger',
    spark: 'rgb(var(--bh-danger))',
    line: 'from-danger/70 to-danger/0',
  },
  info: {
    icon: 'border-info/20 bg-info-soft text-info',
    spark: 'rgb(var(--bh-info))',
    line: 'from-info/70 to-info/0',
  },
  purple: {
    icon: 'border-brand/20 bg-brand-soft text-brand-strong dark:text-brand',
    spark: 'rgb(var(--bh-brand))',
    line: 'from-brand/70 to-brand/0',
  },
};

/**
 * KPI card used across every department page.
 *
 * The optional `spark` series draws a tiny trend line in the same space as the
 * hint, so dense dashboards stay readable at 1440px and down to 375px.
 */
export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  delta,
  deltaLabel,
  tone = 'brand',
  footer,
  spark,
  className,
}: StatCardProps) {
  const positive = (delta ?? 0) >= 0;
  const palette = TONES[tone];

  return (
    <div className={cn('bh-card relative min-w-0 overflow-hidden p-4 sm:p-[18px]', className)}>
      <span
        className={cn('pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r', palette.line)}
        aria-hidden="true"
      />
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 truncate text-2xs font-semibold uppercase tracking-[0.1em] text-muted">
          {t(label)}
        </p>
        <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border', palette.icon)}>
          <Icon size={15} aria-hidden="true" />
        </span>
      </div>

      <p className="bh-tabular mt-2.5 text-[26px] font-semibold leading-none tracking-tight text-ink">
        {value}
      </p>

      <div className="mt-2.5 flex min-w-0 items-end justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          {typeof delta === 'number' ? (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-2xs font-semibold',
                positive ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
              )}
            >
              {positive ? (
                <ArrowUpRight size={11} aria-hidden="true" />
              ) : (
                <ArrowDownRight size={11} aria-hidden="true" />
              )}
              {Math.abs(delta).toFixed(1)}%
            </span>
          ) : null}
          {deltaLabel ? <span className="text-2xs text-muted">{t(deltaLabel)}</span> : null}
          {hint ? <span className="line-clamp-1 text-2xs text-muted">{tNode(hint)}</span> : null}
        </div>
        {spark && spark.length > 1 ? (
          <Sparkline data={spark} color={palette.spark} className="-mb-1 shrink-0 opacity-90" />
        ) : null}
      </div>
      {footer ? <div className="mt-3 border-t border-line/70 pt-2.5">{footer}</div> : null}
    </div>
  );
}
