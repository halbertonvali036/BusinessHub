import { ChevronRight, Clock, Flag } from 'lucide-react';
import type { Campaign, Workflow, WorkspaceState } from '../../types';
import { campaignBudgetRestricted, workflowProgress } from '../../store/selectors';
import { cn } from '../../utils/cn';
import { formatCurrency, relativeTime } from '../../utils/format';
import { AvatarStack } from '../ui/Avatar';
import { Badge, StatusBadge, statusDefinition } from '../ui/Badge';
import { ProgressBar } from '../ui/ProgressBar';
import { t } from '../../i18n';

const RISK_TONE = {
  low: 'success',
  medium: 'warning',
  high: 'danger',
} as const;

type WorkflowCardProps = {
  workflow: Workflow;
  campaign?: Campaign;
  state: WorkspaceState;
  selected?: boolean;
  onSelect: () => void;
};

export function WorkflowCard({ workflow, campaign, state, selected, onSelect }: WorkflowCardProps) {
  const progress = workflowProgress(workflow);
  const assigneeNames = workflow.assigneeIds
    .map((id) => state.employees.find((employee) => employee.id === id)?.name)
    .filter((name): name is string => Boolean(name));

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? 'true' : undefined}
      className={cn(
        'relative w-full rounded-lg border p-4 text-left transition-all duration-150',
        selected
          ? 'border-brand/40 bg-brand-soft/30 shadow-card'
          : 'border-line bg-surface hover:border-brand/25 hover:bg-raised/40',
      )}
    >
      {selected ? (
        <span className="absolute inset-y-3 left-0 w-0.5 rounded-r bg-brand" aria-hidden="true" />
      ) : null}

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{workflow.name}</p>
          <p className="mt-0.5 text-2xs text-muted">
            {workflow.code} · {campaign?.channel ?? t("Campaign")}
          </p>
        </div>
        <StatusBadge status={workflow.status} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-2xs text-muted">
        {campaign && campaignBudgetRestricted(campaign) ? (
          <span className="font-medium text-ink">{t("Budget restricted")}</span>
        ) : campaign ? (
          <>
            <span className="font-medium text-ink">{formatCurrency(campaign.budget, { compact: true })}</span>
            <span aria-hidden="true">·</span>
            <span>{t('{amount} spent', { amount: formatCurrency(campaign.spend, { compact: true }) })}</span>
          </>
        ) : null}
        <span className="ml-auto inline-flex items-center gap-1">
          <Flag size={10} aria-hidden="true" />
          <Badge tone={RISK_TONE[workflow.riskLevel]}>
            {t('{level} risk', { level: statusDefinition(workflow.riskLevel).label })}
          </Badge>
        </span>
      </div>

      <div className="mt-3">
        <ProgressBar
          value={progress}
          tone={workflow.status === 'rejected' ? 'danger' : workflow.status === 'completed' ? 'success' : 'brand'}
        />
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <AvatarStack names={assigneeNames} max={3} emptyLabel={t("No team yet")} />
        <span className="flex items-center gap-1 text-2xs text-muted">
          <Clock size={10} aria-hidden="true" />
          {relativeTime(workflow.updatedAt)}
          <ChevronRight size={12} aria-hidden="true" />
        </span>
      </div>
    </button>
  );
}
