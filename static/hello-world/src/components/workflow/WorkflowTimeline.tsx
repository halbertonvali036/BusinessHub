import {
  AlertTriangle,
  Check,
  ClipboardList,
  ExternalLink,
  Megaphone,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Workflow, WorkspaceState } from '../../types';
import { cn, daysUntil, isOverdue } from '../../utils/cn';
import { formatCurrency, formatDate, relativeTime } from '../../utils/format';
import { Badge } from '../ui/Badge';
import type { BadgeTone } from '../ui/Badge';
import { ProgressBar } from '../ui/ProgressBar';
import { campaignBudgetRestricted } from '../../store/selectors';
import { t, tCount } from '../../i18n';

type StageState = 'complete' | 'current' | 'waiting' | 'failed';

type Stage = {
  id: string;
  title: string;
  owner: string;
  icon: LucideIcon;
  state: StageState;
  detail: string;
  meta?: string;
  date?: string;
  blocker?: string;
  /** True when the blocker describes an overdue delivery item. */
  overdue?: boolean;
};

const STATE_LABEL: Record<StageState, { label: string; tone: BadgeTone }> = {
  complete: { label: 'Complete', tone: 'success' },
  current: { label: 'In progress', tone: 'brand' },
  waiting: { label: 'Waiting', tone: 'neutral' },
  failed: { label: 'Blocked', tone: 'danger' },
};

/**
 * Marketing → Finance → HR → Operations → Jira delivery.
 *
 * The timeline is computed from the workflow's own records (campaign, budget
 * request, assignees, project and tasks), never from a decorative status
 * string. That keeps the visual story and the persisted state in sync.
 */
export function buildStages(workflow: Workflow, state: WorkspaceState): TimelineStage[] {
  const campaign = state.campaigns.find((item) => item.id === workflow.campaignId);
  const request = state.budgetRequests.find((item) => item.id === workflow.budgetRequestId);
  const project = state.projects.find((item) => item.id === workflow.projectId);
  const tasks = project ? state.tasks.filter((task) => task.projectId === project.id) : [];
  const team = workflow.assigneeIds
    .map((id) => state.employees.find((employee) => employee.id === id)?.name)
    .filter((name): name is string => Boolean(name));
  const doneTasks = tasks.filter((task) => task.status === 'done').length;
  const jiraLinked = tasks.filter((task) => task.jiraSynced).length;
  const jiraPending = tasks.filter((task) => task.jiraState === 'pending').length;
  const overdue = tasks.filter(
    (task) => task.status !== 'done' && isOverdue(task.dueDate),
  ).length;

  const order: Record<string, number> = {
    draft: 0,
    'campaign-created': 0,
    'budget-review': 1,
    'hr-assignment': 2,
    'ops-planning': 3,
    'in-flight': 4,
    completed: 5,
    rejected: 1,
  };
  const currentIndex = order[workflow.status] ?? 0;
  const rejected = workflow.status === 'rejected';
  const complete = workflow.status === 'completed';

  const stageState = (index: number): StageState => {
    if (complete) return 'complete';
    if (rejected) return index === 0 ? 'complete' : index === 1 ? 'failed' : 'waiting';
    if (index < currentIndex) return 'complete';
    if (index === currentIndex) return 'current';
    return 'waiting';
  };

  const eventAt = (stage: string) =>
    workflow.events.find((event) => event.stage === stage)?.at;

  const budgetState: StageState = rejected ? 'failed' : request?.status === 'approved' || currentIndex > 1 ? 'complete'
    : request?.status === 'pending' ? 'current' : stageState(1);

  const stages: Stage[] = [
    {
      id: 'marketing',
      title: 'Marketing',
      owner: 'Campaign brief',
      icon: Megaphone,
      state: stageState(0),
      detail: !campaign
        ? t('Campaign record')
        : campaignBudgetRestricted(campaign)
          ? t('{channel} · budget restricted', { channel: campaign.channel })
          : t('{channel} · {amount} budget', {
              channel: campaign.channel,
              amount: formatCurrency(campaign.budget, { compact: true }),
            }),
      meta: campaign ? `${campaign.goal}` : undefined,
      date: workflow.createdAt,
    },
    {
      id: 'finance',
      title: 'Finance',
      owner: 'Budget review',
      icon: Wallet,
      state: budgetState,
      detail: request
        ? t(
            request.status === 'approved'
              ? '{amount} approved'
              : request.status === 'rejected'
                ? '{amount} rejected'
                : '{amount} requested',
            { amount: formatCurrency(request.amount) },
          )
        : t('Budget request'),
      meta: request?.decisionNote || (request?.status === 'pending'
        ? t('Waiting {time}', { time: relativeTime(request.submittedAt) })
        : undefined),
      date: request?.decidedAt ?? request?.submittedAt,
      blocker: rejected
        ? t('Rejected at Finance review')
        : request?.status === 'pending'
          ? t('Awaiting Finance decision')
          : undefined,
    },
    {
      id: 'hr',
      title: 'HR & People',
      owner: 'Team assignment',
      icon: Users,
      state: stageState(2),
      detail: team.length > 0
        ? tCount(team.length, '{count} person assigned', '{count} people assigned')
        : t('No delivery team yet'),
      meta: team.length > 0 ? team.slice(0, 3).join(', ') + (team.length > 3 ? ` +${team.length - 3}` : '') : undefined,
      date: eventAt('hr-assignment'),
      blocker: stageState(2) === 'waiting' && currentIndex === 1
        ? t('Unlocks after budget approval')
        : undefined,
    },
    {
      id: 'operations',
      title: 'Operations',
      owner: 'Delivery planning',
      icon: ClipboardList,
      state: stageState(3),
      detail: project
        ? tCount(tasks.length, '{key} · {count} task', '{key} · {count} tasks', { key: project.key })
        : t('Project not created'),
      meta: project ? t('{percent}% complete', { percent: project.progress }) : undefined,
      date: eventAt('ops-planning'),
    },
    {
      id: 'jira',
      title: 'Jira delivery',
      owner: 'Issue sync',
      icon: ExternalLink,
      state: stageState(4),
      detail: project
        ? t('{done}/{total} tasks done · {linked} linked', {
            done: doneTasks,
            total: tasks.length,
            linked: jiraLinked,
          })
        : t('Starts with the delivery plan'),
      meta: jiraPending > 0
        ? tCount(jiraPending, '{count} issue awaiting a result', '{count} issues awaiting a result')
        : project?.jiraConnected
          ? t('Jira project connected')
          : t('BusinessHub only'),
      date: eventAt('in-flight'),
      blocker: overdue > 0
        ? tCount(overdue, '{count} task overdue', '{count} tasks overdue')
        : undefined,
      overdue: overdue > 0,
    },
  ];

  return stages.map((stage) => ({ ...stage, badge: STATE_LABEL[stage.state] }));
}

type TimelineStage = Stage & { badge: { label: string; tone: BadgeTone } };

const STATE_STYLES: Record<StageState, { card: string; node: string; line: string }> = {
  complete: {
    card: 'border-line bg-surface',
    node: 'border-success/30 bg-success-soft text-success',
    line: 'bg-success',
  },
  current: {
    card: 'border-brand/35 bg-brand-soft/40 ring-1 ring-brand/10',
    node: 'border-brand/40 bg-brand text-white',
    line: 'bg-brand',
  },
  waiting: {
    card: 'border-line bg-raised/40',
    node: 'border-line bg-surface text-muted',
    line: 'bg-line-strong',
  },
  failed: {
    card: 'border-danger/30 bg-danger-soft/50',
    node: 'border-danger/30 bg-danger text-white',
    line: 'bg-danger',
  },
};

type WorkflowTimelineProps = {
  workflow: Workflow;
  state: WorkspaceState;
  /** Condensed rail used on the Overview dashboard. */
  compact?: boolean;
  className?: string;
};

export function WorkflowTimeline({ workflow, state, compact = false, className }: WorkflowTimelineProps) {
  const stages = buildStages(workflow, state);
  const current = stages.find((stage) => stage.state === 'current') ?? stages[stages.length - 1];
  const completed = stages.filter((stage) => stage.state === 'complete').length;

  if (compact) {
    return (
      <div className={cn('min-w-0', className)}>
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto pb-1">
          {stages.map((stage, index) => {
            const Icon = stage.icon;
            const styles = STATE_STYLES[stage.state];
            return (
              <div key={stage.id} className="flex min-w-0 shrink-0 items-center gap-1">
                <div className="flex items-center gap-1.5 rounded-md border border-line bg-surface px-2 py-1">
                  <span className={cn('flex h-5 w-5 items-center justify-center rounded-full border text-[10px]', styles.node)}>
                    {stage.state === 'complete' ? <Check size={10} aria-hidden="true" />
                      : stage.state === 'failed' ? <X size={10} aria-hidden="true" />
                        : <Icon size={10} aria-hidden="true" />}
                  </span>
                  <span className={cn('text-2xs font-medium', stage.state === 'current' ? 'text-ink' : 'text-muted')}>
                    {t(stage.title)}
                  </span>
                </div>
                {index < stages.length - 1 ? (
                  <span className={cn('h-px w-3 shrink-0', stage.state === 'complete' ? 'bg-success/50' : 'bg-line-strong')} aria-hidden="true" />
                ) : null}
              </div>
            );
          })}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-2xs font-medium text-ink">
            {current.state === 'failed'
              ? t("Blocked at Finance")
              : t('Now with {stage}', { stage: t(current.title) })}
          </span>
          <span className="text-2xs text-muted">·</span>
          <span className="text-2xs text-muted">{current.detail}</span>
          <span className="ml-auto text-2xs text-muted">{t('{completed}/5 stages complete', { completed })}</span>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('min-w-0', className)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-2xs font-semibold uppercase tracking-[0.12em] text-muted">
            {t("Cross-department timeline")}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {t("Marketing → Finance → HR → Operations → Jira delivery")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-2xs font-medium text-ink">{t('{completed}/5 complete', { completed })}</span>
          <div className="w-24">
            <ProgressBar
              value={(completed / 5) * 100}
              tone={workflow.status === 'rejected' ? 'danger' : workflow.status === 'completed' ? 'success' : 'brand'}
            />
          </div>
        </div>
      </div>

      <ol className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-5">
        {stages.map((stage, index) => {
          const Icon = stage.icon;
          const styles = STATE_STYLES[stage.state];
          const overdue = stage.overdue;
          return (
            <li
              key={stage.id}
              aria-current={stage.state === 'current' ? 'step' : undefined}
              className={cn('relative flex min-w-0 flex-col rounded-lg border p-3', styles.card)}
            >
              <div className="flex items-start gap-2">
                <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full border', styles.node)}>
                  {stage.state === 'complete' ? <Check size={13} aria-hidden="true" />
                    : stage.state === 'failed' ? <X size={13} aria-hidden="true" />
                      : <Icon size={13} aria-hidden="true" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-ink">{t(stage.title)}</p>
                  <p className="truncate text-2xs text-muted">{t(stage.owner)}</p>
                </div>
                <Badge tone={stage.badge.tone} dot={false} className="shrink-0">
                  {stage.badge.label}
                </Badge>
              </div>

              <p className="mt-2 text-2xs font-medium text-ink">{stage.detail}</p>
              {stage.meta ? (
                <p className="mt-0.5 line-clamp-2 break-words text-2xs leading-4 text-muted">{stage.meta}</p>
              ) : null}
              {stage.blocker ? (
                <p className={cn('mt-1.5 flex items-center gap-1 text-2xs font-medium', overdue || stage.state === 'failed' ? 'text-danger' : 'text-warning')}>
                  <AlertTriangle size={10} aria-hidden="true" />
                  {stage.blocker}
                </p>
              ) : null}
              <p className="mt-auto pt-2 text-2xs text-muted">
                {stage.date ? formatDate(stage.date, 'short') : '—'}
              </p>

              {index < stages.length - 1 ? (
                <span
                  className="absolute -right-[7px] top-7 z-10 hidden h-1.5 w-1.5 rounded-full bg-line-strong xl:block"
                  aria-hidden="true"
                />
              ) : null}
            </li>
          );
        })}
      </ol>

      {current.blocker ? (
        <p className="mt-2 flex items-start gap-1.5 rounded-md border border-warning/20 bg-warning-soft/50 px-2.5 py-2 text-2xs leading-4 text-warning">
          <AlertTriangle size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
          {current.blocker}
        </p>
      ) : null}
    </div>
  );
}

/** Small deadline helper used by the dashboard workflow card. */
export function workflowDueLabel(date?: string): string | null {
  if (!date) return null;
  const days = daysUntil(date);
  if (days < 0) return tCount(Math.abs(days), '{count}d overdue', '{count}d overdue');
  if (days === 0) return t('Due today');
  return tCount(days, 'Due in {count}d', 'Due in {count}d');
}
