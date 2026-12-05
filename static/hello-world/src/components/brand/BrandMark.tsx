import { useId } from 'react';
import { cn } from '../../utils/cn';
import { t } from '../../i18n';

type BrandMarkProps = {
  size?: number;
  className?: string;
  /** Screen-reader label. Pass an empty string for purely decorative usage. */
  label?: string;
};

/**
 * BusinessHub logo mark.
 *
 * Four department nodes feed a central hub, which is the product's core idea:
 * one workspace connecting every team. The mark is drawn as inline SVG so it
 * stays sharp at any size and needs no network request inside the Jira iframe.
 */
export function BrandMark({ size = 36, className, label = 'BusinessHub' }: BrandMarkProps) {
  const gradientId = useId().replace(/:/g, '');

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      className={cn('shrink-0', className)}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6366f1" />
          <stop offset="55%" stopColor="#4f46e5" />
          <stop offset="100%" stopColor="#3730a3" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill={`url(#${gradientId})`} />
      {/* Connectors */}
      <path
        d="M20 8.5v6.5M31.5 20H25M20 31.5V25M8.5 20H15"
        stroke="#ffffff"
        strokeOpacity="0.5"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      {/* Department nodes */}
      <circle cx="20" cy="6.8" r="2.7" fill="#ffffff" fillOpacity="0.92" />
      <circle cx="33.2" cy="20" r="2.7" fill="#ffffff" fillOpacity="0.92" />
      <circle cx="20" cy="33.2" r="2.7" fill="#ffffff" fillOpacity="0.92" />
      <circle cx="6.8" cy="20" r="2.7" fill="#ffffff" fillOpacity="0.92" />
      {/* Central hub */}
      <rect
        x="14.2"
        y="14.2"
        width="11.6"
        height="11.6"
        rx="3.4"
        transform="rotate(45 20 20)"
        fill="#ffffff"
      />
      <circle cx="20" cy="20" r="1.9" fill="#4f46e5" />
    </svg>
  );
}

/** Wordmark used beside the mark in the navigation rail. */
export function BrandName({ className }: { className?: string }) {
  return (
    <span className={cn('block min-w-0 leading-tight', className)}>
      <span className="block truncate text-[15px] font-semibold tracking-tight text-white">
        {t("BusinessHub")}
      </span>
      <span className="block truncate text-[10px] font-medium uppercase tracking-[0.18em] text-slate-400">
        {t("One workspace")}
      </span>
    </span>
  );
}
