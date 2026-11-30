import { useId } from 'react';
import { cn } from '../../utils/cn';

type SparklineProps = {
  data: number[];
  /** Any CSS colour; the line is drawn with it and the area fades out. */
  color?: string;
  width?: number;
  height?: number;
  className?: string;
  label?: string;
};

/**
 * Tiny dependency-free trend line for KPI cards.
 *
 * Recharts is great for full charts but mounting a responsive chart per KPI is
 * expensive. This SVG only renders a path, so six KPI cards stay cheap.
 */
export function Sparkline({
  data,
  color = 'rgb(var(--bh-brand))',
  width = 96,
  height = 30,
  className,
  label,
}: SparklineProps) {
  const gradientId = useId().replace(/:/g, '');
  const safe = data.filter((value) => Number.isFinite(value));
  if (safe.length < 2) return null;

  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = max - min || 1;
  const stepX = width / (safe.length - 1);
  const pad = 2;

  const points = safe.map((value, index) => {
    const x = index * stepX;
    const y = height - pad - ((value - min) / span) * (height - pad * 2);
    return [x, y] as const;
  });

  const line = points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const area = `${line} L${width} ${height} L0 ${height} Z`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={cn('overflow-visible', className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.24" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
