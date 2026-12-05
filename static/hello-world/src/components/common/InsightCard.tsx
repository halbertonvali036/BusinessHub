import { AlertTriangle, ArrowRight, CheckCircle2, Info, Lightbulb } from 'lucide-react';
import type { Insight } from '../../types';
import type { Navigate } from '../../hooks/useHashRoute';
import { cn } from '../../utils/cn';
import { t } from '../../i18n';

const SEVERITY_STYLES: Record<
  Insight['severity'],
  { icon: typeof AlertTriangle; iconClass: string; rail: string; label: string }
> = {
  critical: {
    icon: AlertTriangle,
    iconClass: 'border-danger/20 bg-danger-soft text-danger',
    rail: 'bg-danger',
    label: 'Critical',
  },
  warning: {
    icon: AlertTriangle,
    iconClass: 'border-warning/20 bg-warning-soft text-warning',
    rail: 'bg-warning',
    label: 'Attention',
  },
  positive: {
    icon: CheckCircle2,
    iconClass: 'border-success/20 bg-success-soft text-success',
    rail: 'bg-success',
    label: 'Positive',
  },
  neutral: {
    icon: Info,
    iconClass: 'border-info/20 bg-info-soft text-info',
    rail: 'bg-info',
    label: 'Insight',
  },
};

type InsightCardProps = {
  insight: Insight;
  navigate?: Navigate;
  compact?: boolean;
  className?: string;
};

/**
 * Rule-based business observation.
 *
 * The "Rule-based" label is deliberate: this is deterministic analysis over
 * records the caller can read, not model output. It never claims to be Rovo.
 */
export function InsightCard({ insight, navigate, compact = false, className }: InsightCardProps) {
  const style = SEVERITY_STYLES[insight.severity];
  const Icon = style.icon;

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-lg border border-line bg-surface p-3',
        className,
      )}
    >
      <span className={cn('absolute inset-y-0 left-0 w-0.5', style.rail)} aria-hidden="true" />
      <div className="flex items-start gap-2.5">
        <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full border', style.iconClass)}>
          <Icon size={13} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-1.5">
            <p className="text-xs font-semibold leading-5 text-ink">{t(insight.title)}</p>
            <span className="rounded bg-raised px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted">
              {t("Rule-based")}
            </span>
          </div>
          <p className={cn('mt-0.5 text-2xs leading-4 text-muted', compact && 'line-clamp-2')}>
            {t(insight.body)}
          </p>
          {!compact ? (
            <div className="mt-2 flex items-start gap-1.5 rounded-md bg-raised/70 px-2.5 py-1.5">
              <Lightbulb size={11} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
              <p className="text-2xs leading-4 text-muted">
                <span className="font-medium text-ink">{t("Recommended:")} </span>
                {t(insight.recommendation)}
              </p>
            </div>
          ) : null}
          {navigate && insight.route ? (
            <button
              type="button"
              onClick={() => {
                const route = insight.route?.replace('#/', '').split('?')[0];
                if (route) navigate(route as Parameters<Navigate>[0]);
              }}
              className="mt-1.5 inline-flex items-center gap-1 rounded text-2xs font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
            >
              {t("Review in workspace")} <ArrowRight size={11} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
