import { cn } from '../../utils/cn';

type ProgressTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';

const TONE_CLASSES: Record<ProgressTone, string> = {
  brand: 'bg-gradient-to-r from-brand to-brand-strong',
  success: 'bg-gradient-to-r from-success to-success/75',
  warning: 'bg-gradient-to-r from-warning to-warning/75',
  danger: 'bg-gradient-to-r from-danger to-danger/75',
  neutral: 'bg-muted',
};

type ProgressBarProps = {
  value: number;
  tone?: ProgressTone;
  size?: 'sm' | 'md';
  showLabel?: boolean;
  label?: string;
  className?: string;
};

export function ProgressBar({
  value,
  tone = 'brand',
  size = 'sm',
  showLabel = false,
  label,
  className,
}: ProgressBarProps) {
  const clamped = Math.min(Math.max(Math.round(value), 0), 100);

  return (
    <div className={cn('w-full', className)}>
      {showLabel || label ? (
        <div className="mb-1 flex items-center justify-between gap-3">
          <span className="truncate text-2xs text-muted">{label}</span>
          <span className="bh-tabular text-2xs font-semibold text-ink">{clamped}%</span>
        </div>
      ) : null}
      <div
        className={cn('w-full overflow-hidden rounded-full bg-sunken', size === 'sm' ? 'h-1.5' : 'h-2')}
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? 'Progress'}
      >
        <div
          className={cn('h-full rounded-full transition-[width] duration-500 ease-out', TONE_CLASSES[tone])}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
