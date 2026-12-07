import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ClipboardList,
  Megaphone,
  Plus,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react';
import { useBusinessHub } from '../context/BusinessHubContext';
import type { Navigate } from '../hooks/useHashRoute';
import { formatCurrency } from '../utils/format';
import { CreateCampaignModal } from '../components/workflow/CreateCampaignModal';
import { WorkflowCard } from '../components/workflow/WorkflowCard';
import { WorkflowDetail } from '../components/workflow/WorkflowDetail';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardBody } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { SearchInput } from '../components/ui/SearchInput';
import { StatCard } from '../components/ui/StatCard';
import { Tabs } from '../components/ui/Tabs';
import { t, tCount } from '../i18n';

type WorkflowsPageProps = {
  navigate: Navigate;
  focusId?: string;
};

const FILTERS = [
  { id: 'all', label: 'All workflows' },
  { id: 'action', label: 'Needs action' },
  { id: 'in-flight', label: 'In flight' },
  { id: 'completed', label: 'Completed' },
  { id: 'rejected', label: 'Rejected' },
] as const;

type FilterId = (typeof FILTERS)[number]['id'];

const STATUS_ORDER: Record<string, number> = {
  'budget-review': 0,
  'hr-assignment': 1,
  'ops-planning': 2,
  'in-flight': 3,
  completed: 4,
  rejected: 5,
};

export function WorkflowsPage({ navigate, focusId }: WorkflowsPageProps) {
  const { state } = useBusinessHub();
  const [filter, setFilter] = useState<FilterId>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const counts = useMemo(() => {
    const active = state.workflows.filter(
      (workflow) => workflow.status !== 'completed' && workflow.status !== 'rejected',
    );
    return {
      active: active.length,
      finance: state.workflows.filter((workflow) => workflow.status === 'budget-review').length,
      hr: state.workflows.filter((workflow) => workflow.status === 'hr-assignment').length,
      opsPlanning: state.workflows.filter((workflow) => workflow.status === 'ops-planning').length,
      inFlight: state.workflows.filter((workflow) => workflow.status === 'in-flight').length,
      completed: state.workflows.filter((workflow) => workflow.status === 'completed').length,
      rejected: state.workflows.filter((workflow) => workflow.status === 'rejected').length,
    };
  }, [state.workflows]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return state.workflows
      .filter((workflow) => {
        if (filter === 'action') {
          return ['budget-review', 'hr-assignment', 'ops-planning'].includes(workflow.status);
        }
        if (filter === 'in-flight') return workflow.status === 'in-flight';
        if (filter === 'completed') return workflow.status === 'completed';
        if (filter === 'rejected') return workflow.status === 'rejected';
        return true;
      })
      .filter((workflow) => {
        if (!normalized) return true;
        const campaign = state.campaigns.find((item) => item.id === workflow.campaignId);
        return `${workflow.name} ${workflow.code} ${campaign?.channel ?? ''}`
          .toLowerCase()
          .includes(normalized);
      })
      .sort((a, b) => {
        const order = (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9);
        if (order !== 0) return order;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [state.workflows, state.campaigns, filter, query]);

  useEffect(() => {
    if (focusId && state.workflows.some((workflow) => workflow.id === focusId)) {
      setSelectedId(focusId);
    }
  }, [focusId, state.workflows]);

  useEffect(() => {
    setSelectedId((previous) => {
      if (previous && filtered.some((workflow) => workflow.id === previous)) return previous;
      return filtered[0]?.id ?? null;
    });
  }, [filtered]);

  const selected = state.workflows.find((workflow) => workflow.id === selectedId) ?? null;
  const selectedCampaign = selected
    ? state.campaigns.find((campaign) => campaign.id === selected.campaignId)
    : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("Core workflow")}
        title={t("Cross-department workflows")}
        description={t("Marketing creates a campaign, Finance approves the budget, HR assigns the team, and Operations delivers. One state, four departments.")}
        actions={
          <>
            <Button icon={Workflow} onClick={() => setSelectedId(state.workflows[0]?.id ?? null)}>
              {t("Jump to latest")}
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => setCreateOpen(true)}>
              {t("New campaign workflow")}
            </Button>
          </>
        }
      />

      {/* Process explainer */}
      <Card>
        <CardBody className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              step: '01',
              icon: Megaphone,
              title: t('Marketing'),
              text: t('Creates the campaign, goal and budget request.'),
            },
            {
              step: '02',
              icon: Wallet,
              title: t('Finance'),
              text: t('Approves or rejects against the department envelope.'),
            },
            {
              step: '03',
              icon: Users,
              title: t('HR'),
              text: t('Assigns the delivery team and allocation.'),
            },
            {
              step: '04',
              icon: ClipboardList,
              title: t('Operations'),
              text: t('Creates the project and tracks Jira tasks.'),
            },
          ].map((item, index) => {
            const Icon = item.icon;
            return (
              <div key={item.step} className="relative flex gap-3 rounded-lg border border-line bg-raised/40 p-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface text-brand shadow-sm">
                  <Icon size={15} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <span className="text-2xs font-medium text-muted">{item.step}</span>
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-2xs leading-4 text-muted">{item.text}</p>
                </div>
                {index < 3 ? (
                  <ArrowRight
                    size={13}
                    className="absolute -right-2.5 top-1/2 hidden -translate-y-1/2 text-muted xl:block"
                    aria-hidden="true"
                  />
                ) : null}
              </div>
            );
          })}
        </CardBody>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("Active workflows")}
          value={String(counts.active)}
          icon={Workflow}
          tone="brand"
          hint={tCount(counts.completed, '{count} completed', '{count} completed')}
        />
        <StatCard
          label={t("Awaiting Finance")}
          value={String(counts.finance)}
          icon={Wallet}
          tone="warning"
          hint={formatCurrency(
            state.budgetRequests
              .filter((request) => request.status === 'pending' && request.kind === 'campaign')
              .reduce((total, request) => total + request.amount, 0),
            { compact: true },
          )}
        />
        <StatCard
          label={t("Awaiting HR")}
          value={String(counts.hr)}
          icon={Users}
          tone="purple"
          hint={t("Approved, no team yet")}
        />
        <StatCard
          label={t("In delivery")}
          value={String(counts.inFlight)}
          icon={ClipboardList}
          tone="success"
          hint={tCount(counts.rejected, '{count} rejected', '{count} rejected')}
        />
      </div>

      {/* Same stretch safeguard as the AI page: the list and detail panes have
          independent heights, so neither should be padded to match the other. */}
      <div className="grid items-start gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
        {/* List */}
        <div className="min-w-0">
          <div className="mb-3 flex flex-col gap-2">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder={t("Search workflows…")}
              ariaLabel="Search workflows"
              className="sm:max-w-none"
            />
            <Tabs
              items={FILTERS.map((item) => ({
                id: item.id,
                label: item.label,
                count:
                  item.id === 'all'
                    ? state.workflows.length
                    : item.id === 'action'
                      ? counts.finance + counts.hr + counts.opsPlanning
                      : undefined,
              }))}
              value={filter}
              onChange={(id) => setFilter(id as FilterId)}
              ariaLabel="Workflow filters"
            />
          </div>

          <div className="space-y-2">
            {filtered.length === 0 ? (
              <div className="bh-card">
                <EmptyState
                  icon={Workflow}
                  title={t("No workflows match")}
                  description={t("Try a different filter or create a new campaign workflow.")}
                  action={
                    <Button size="sm" variant="primary" icon={Plus} onClick={() => setCreateOpen(true)}>
                      {t("New workflow")}
                    </Button>
                  }
                />
              </div>
            ) : (
              filtered.map((workflow) => (
                <WorkflowCard
                  key={workflow.id}
                  workflow={workflow}
                  campaign={state.campaigns.find((campaign) => campaign.id === workflow.campaignId)}
                  state={state}
                  selected={workflow.id === selectedId}
                  onSelect={() => setSelectedId(workflow.id)}
                />
              ))
            )}
          </div>
        </div>

        {/* Detail */}
        <div className="min-w-0">
          {selected ? (
            <div className="bh-card p-4 sm:p-5">
              <WorkflowDetail key={selected.id} workflow={selected} navigate={navigate} />
            </div>
          ) : (
            <div className="bh-card flex min-h-[400px] items-center justify-center">
              <EmptyState
                icon={Workflow}
                title={t("Select a workflow")}
                description={t("Choose a workflow from the list to see its hand-offs, approvals and delivery plan.")}
              />
            </div>
          )}
        </div>
      </div>

      {selectedCampaign ? (
        <div className="flex flex-wrap items-center gap-2 text-2xs text-muted">
          <Badge tone="neutral">{t("Selected")}</Badge>
          <span>
            {selectedCampaign.name} · {formatCurrency(selectedCampaign.budget)} ·{' '}
            {selectedCampaign.channel}
          </span>
        </div>
      ) : null}

      <CreateCampaignModal open={createOpen} onClose={() => setCreateOpen(false)} navigate={navigate} />
    </div>
  );
}
