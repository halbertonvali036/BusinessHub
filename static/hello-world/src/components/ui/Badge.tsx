import type { ReactNode } from 'react';
import { t, tNode } from '../../i18n';
import { cn } from '../../utils/cn';

export type BadgeTone =
  | 'neutral'
  | 'brand'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'purple';

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'border-line bg-raised text-muted',
  brand: 'border-brand/20 bg-brand-soft text-brand',
  success: 'border-success/20 bg-success-soft text-success',
  warning: 'border-warning/20 bg-warning-soft text-warning',
  danger: 'border-danger/20 bg-danger-soft text-danger',
  info: 'border-info/20 bg-info-soft text-info',
  purple: 'border-brand/20 bg-brand-soft text-brand',
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-muted',
  brand: 'bg-brand',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
  purple: 'bg-brand',
};

type BadgeProps = {
  tone?: BadgeTone;
  children: ReactNode;
  dot?: boolean;
  className?: string;
};

/** Compact status pill shared by tables, cards and workflow stages. */
export function Badge({ tone = 'neutral', children, dot = false, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4',
        TONE_CLASSES[tone],
        className,
      )}
    >
      {dot ? (
        <span className={cn('h-1.5 w-1.5 rounded-full', DOT_CLASSES[tone])} aria-hidden="true" />
      ) : null}
      {tNode(children)}
    </span>
  );
}

type StatusDefinition = { label: string; tone: BadgeTone };

/**
 * One lookup for every status used across departments. Centralising the labels
 * keeps campaign, task, approval and HR language consistent.
 */
const STATUS_DEFINITIONS: Record<string, StatusDefinition> = {
  // Campaigns
  draft: { label: 'Draft', tone: 'neutral' },
  'pending-approval': { label: 'Pending approval', tone: 'warning' },
  approved: { label: 'Approved', tone: 'brand' },
  rejected: { label: 'Rejected', tone: 'danger' },
  active: { label: 'Active', tone: 'success' },
  paused: { label: 'Paused', tone: 'warning' },
  completed: { label: 'Completed', tone: 'info' },
  // Budget requests
  pending: { label: 'Pending', tone: 'warning' },
  // People
  onboarding: { label: 'Onboarding', tone: 'info' },
  'on-leave': { label: 'On leave', tone: 'warning' },
  // Tasks
  backlog: { label: 'Backlog', tone: 'neutral' },
  todo: { label: 'To do', tone: 'neutral' },
  'in-progress': { label: 'In progress', tone: 'brand' },
  review: { label: 'In review', tone: 'purple' },
  done: { label: 'Done', tone: 'success' },
  // Projects
  planning: { label: 'Planning', tone: 'neutral' },
  blocked: { label: 'Blocked', tone: 'danger' },
  // CRM
  new: { label: 'New', tone: 'info' },
  qualified: { label: 'Qualified', tone: 'brand' },
  proposal: { label: 'Proposal', tone: 'purple' },
  negotiation: { label: 'Negotiation', tone: 'warning' },
  won: { label: 'Won', tone: 'success' },
  lost: { label: 'Lost', tone: 'danger' },
  healthy: { label: 'Healthy', tone: 'success' },
  'at-risk': { label: 'At risk', tone: 'warning' },
  churned: { label: 'Churned', tone: 'danger' },
  // Workflow stages
  'budget-review': { label: 'Budget review', tone: 'warning' },
  'hr-assignment': { label: 'HR assignment', tone: 'purple' },
  'ops-planning': { label: 'Delivery planning', tone: 'info' },
  'in-flight': { label: 'In flight', tone: 'success' },
  // Candidates
  applied: { label: 'Applied', tone: 'neutral' },
  screening: { label: 'Screening', tone: 'info' },
  interview: { label: 'Interview', tone: 'brand' },
  offer: { label: 'Offer', tone: 'purple' },
  hired: { label: 'Hired', tone: 'success' },
  // Integrations
  connected: { label: 'Connected', tone: 'success' },
  'not-connected': { label: 'Not connected', tone: 'neutral' },
  simulated: { label: 'Simulated', tone: 'warning' },
  // Priorities
  low: { label: 'Low', tone: 'neutral' },
  medium: { label: 'Medium', tone: 'info' },
  high: { label: 'High', tone: 'warning' },
  urgent: { label: 'Urgent', tone: 'danger' },
  // Leave
  annual: { label: 'Annual leave', tone: 'brand' },
  sick: { label: 'Sick leave', tone: 'warning' },
  parental: { label: 'Parental leave', tone: 'purple' },
  unpaid: { label: 'Unpaid leave', tone: 'neutral' },
};

export function statusDefinition(status: string): StatusDefinition {
  const definition = STATUS_DEFINITIONS[status] ?? {
    label: status
      .split('-')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' '),
    tone: 'neutral' as const,
  };
  // Translations are read at render time, not when this module is imported, so
  // switching language updates every status pill without a reload.
  return { ...definition, label: t(definition.label) };
}

export function StatusBadge({ status, dot = true }: { status: string; dot?: boolean }) {
  const definition = statusDefinition(status);
  return (
    <Badge tone={definition.tone} dot={dot}>
      {definition.label}
    </Badge>
  );
}

export function CountBadge({ count }: { count: number }) {
  return (
    <span className="inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-line/70 px-1.5 text-[10px] font-semibold leading-5 text-muted">
      {count}
    </span>
  );
}
