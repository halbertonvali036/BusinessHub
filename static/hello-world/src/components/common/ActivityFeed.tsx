import {
  ClipboardList,
  Handshake,
  Megaphone,
  Settings,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Activity, ActivityType, RouteKey } from '../../types';
import type { Navigate } from '../../hooks/useHashRoute';
import { cn } from '../../utils/cn';
import { relativeTime } from '../../utils/format';
import { t } from '../../i18n';

const ACTIVITY_ICONS: Record<ActivityType, { icon: LucideIcon; className: string }> = {
  campaign: { icon: Megaphone, className: 'border-brand/20 bg-brand-soft text-brand' },
  budget: { icon: Wallet, className: 'border-success/20 bg-success-soft text-success' },
  hr: { icon: Users, className: 'border-info/20 bg-info-soft text-info' },
  sales: { icon: Handshake, className: 'border-brand/20 bg-brand-soft text-brand' },
  finance: { icon: Wallet, className: 'border-success/20 bg-success-soft text-success' },
  operations: { icon: ClipboardList, className: 'border-warning/20 bg-warning-soft text-warning' },
  workflow: { icon: Workflow, className: 'border-brand/20 bg-brand-soft text-brand' },
  system: { icon: Settings, className: 'border-line bg-raised text-muted' },
};

const KNOWN_ROUTES: RouteKey[] = [
  'overview',
  'workflows',
  'hr',
  'marketing',
  'sales',
  'finance',
  'operations',
  'ai',
  'settings',
];

function routeFromHref(href?: string): RouteKey | undefined {
  if (!href) return undefined;
  const route = href.replace(/^#\/?/, '').split('?')[0];
  return (KNOWN_ROUTES as string[]).includes(route) ? (route as RouteKey) : undefined;
}

type ActivityFeedProps = {
  activities: Activity[];
  limit?: number;
  navigate?: Navigate;
  showDepartment?: boolean;
  compact?: boolean;
};

/**
 * Audit-style activity timeline. The connecting line makes the order obvious
 * without turning the feed into a decorative graphic.
 */
export function ActivityFeed({
  activities,
  limit = 6,
  navigate,
  showDepartment = false,
  compact = false,
}: ActivityFeedProps) {
  const visible = activities.slice(0, limit);

  return (
    <ul className={cn('relative px-4 py-1 sm:px-5', compact && 'text-xs')}>
      {visible.map((activity, index) => {
        const config = ACTIVITY_ICONS[activity.type] ?? ACTIVITY_ICONS.system;
        const Icon = config.icon;
        const targetRoute = routeFromHref(activity.href);
        const clickable = Boolean(targetRoute && navigate);

        const content = (
          <>
            <span className="relative z-10 flex shrink-0 flex-col items-center">
              <span className={cn('flex h-7 w-7 items-center justify-center rounded-full border', config.className)}>
                <Icon size={12} aria-hidden="true" />
              </span>
              {index < visible.length - 1 ? (
                <span className="absolute top-7 h-[calc(100%+0.75rem)] w-px bg-line" aria-hidden="true" />
              ) : null}
            </span>
            <span className="min-w-0 flex-1 pb-3">
              <span className="block text-xs leading-5 text-muted">
                <span className="font-medium text-ink">{activity.actorName}</span> {t(activity.action)}{' '}
                <span className="font-medium text-ink">{activity.target}</span>
              </span>
              <span className="mt-0.5 flex items-center gap-2 text-2xs text-muted">
                <span>{relativeTime(activity.timestamp)}</span>
                {showDepartment ? (
                  <span className="rounded bg-raised px-1.5 py-0.5 uppercase tracking-wide">
                     {t(activity.departmentId)}
                  </span>
                ) : null}
              </span>
            </span>
          </>
        );

        return (
          <li key={activity.id} className="relative">
            {clickable ? (
              <button
                type="button"
                onClick={() => navigate?.(targetRoute as RouteKey)}
                className="flex w-full items-start gap-3 rounded-md py-2 pr-1 text-left transition-colors hover:bg-raised/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
              >
                {content}
              </button>
            ) : (
              <div className="flex items-start gap-3 py-2 pr-1">{content}</div>
            )}
          </li>
        );
      })}
      {visible.length === 0 ? (
        <li className="py-6 text-center text-xs text-muted">{t("No recorded activity yet.")}</li>
      ) : null}
    </ul>
  );
}
