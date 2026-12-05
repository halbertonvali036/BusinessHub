import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  ExternalLink,
  Megaphone,
  Pause,
  Play,
  Plus,
  Save,
  Target,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useBusinessHub } from '../context/BusinessHubContext';
import type { Navigate } from '../hooks/useHashRoute';
import { useChartTheme } from '../hooks/useChartTheme';
import type { Campaign, CampaignStatus } from '../types';
import { campaignRoi, getCampaign } from '../store/selectors';
import { cn } from '../utils/cn';
import { formatCurrency, formatDate, formatNumber } from '../utils/format';
import { CreateCampaignModal } from '../components/workflow/CreateCampaignModal';
import { EditCampaignModal } from '../components/workflow/EditCampaignModal';
import { AvatarStack } from '../components/ui/Avatar';
import { Badge, StatusBadge, statusDefinition } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import type { Column } from '../components/ui/DataTable';
import { DataTable } from '../components/ui/DataTable';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { ProgressBar } from '../components/ui/ProgressBar';
import { SearchInput } from '../components/ui/SearchInput';
import { StatCard } from '../components/ui/StatCard';
import { t, tCount } from '../i18n';

type MarketingPageProps = {
  navigate: Navigate;
  focusId?: string;
};

const STATUS_OPTIONS: Array<{ value: CampaignStatus | 'all'; label: string }> = [
  { value: 'all', label: 'Any status' },
  { value: 'draft', label: 'Draft' },
  { value: 'pending-approval', label: 'Pending approval' },
  { value: 'approved', label: 'Approved' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'completed', label: 'Completed' },
  { value: 'rejected', label: 'Rejected' },
];

export function MarketingPage({ navigate, focusId }: MarketingPageProps) {
  const { state, toast } = useBusinessHub();
  const chart = useChartTheme();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<CampaignStatus | 'all'>('all');
  const [channel, setChannel] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(focusId ?? null);
  const [createOpen, setCreateOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);

  const channels = useMemo(
    () => Array.from(new Set(state.campaigns.map((campaign) => campaign.channel))).sort(),
    [state.campaigns],
  );

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return state.campaigns.filter((campaign) => {
      if (status !== 'all' && campaign.status !== status) return false;
      if (channel !== 'all' && campaign.channel !== channel) return false;
      if (!normalized) return true;
      return `${campaign.name} ${campaign.code} ${campaign.channel} ${campaign.goal}`
        .toLowerCase()
        .includes(normalized);
    });
  }, [state.campaigns, query, status, channel]);

  const selected = getCampaign(state, selectedId ?? undefined) ?? null;

  const totals = useMemo(() => {
    const active = state.campaigns.filter(
      (campaign) => campaign.status === 'active' || campaign.status === 'approved',
    );
    const budget = active.reduce((total, campaign) => total + campaign.budget, 0);
    const spend = active.reduce((total, campaign) => total + campaign.spend, 0);
    const revenue = active.reduce((total, campaign) => total + campaign.revenue, 0);
    const leads = active.reduce((total, campaign) => total + campaign.leads, 0);
    const conversions = active.reduce((total, campaign) => total + campaign.conversions, 0);
    const roi = spend > 0 ? Math.round(((revenue - spend) / spend) * 100) : 0;

    return { active: active.length, budget, spend, revenue, leads, conversions, roi };
  }, [state.campaigns]);

  const chartData = useMemo(
    () =>
      [...state.campaigns]
        .filter((campaign) => campaign.spend > 0 || campaign.revenue > 0)
        .sort((a, b) => b.budget - a.budget)
        .slice(0, 7)
        .map((campaign) => ({
          name: campaign.code,
          fullName: campaign.name,
          budget: campaign.budget,
          spend: campaign.spend,
          revenue: campaign.revenue,
        })),
    [state.campaigns],
  );

  const columns: Array<Column<Campaign>> = [
    {
      key: 'name',
      header: 'Campaign',
      sortValue: (campaign) => campaign.name,
      render: (campaign) => (
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-ink">{campaign.name}</p>
          <p className="truncate text-2xs text-muted">
            {campaign.code} · {campaign.channel}
          </p>
        </div>
      ),
    },
    {
      key: 'owner',
      header: 'Owner',
      hideBelow: 'lg',
      sortValue: (campaign) => campaign.ownerId,
      render: (campaign) => (
        <span className="text-xs text-muted">
          {state.employees.find((employee) => employee.id === campaign.ownerId)?.name ?? '—'}
        </span>
      ),
    },
    {
      key: 'budget',
      header: 'Budget',
      align: 'right',
      sortValue: (campaign) => campaign.budget,
      render: (campaign) => (
        <span className="text-xs font-medium text-ink">
          {formatCurrency(campaign.budget, { compact: true })}
        </span>
      ),
    },
    {
      key: 'spend',
      header: 'Spend',
      align: 'right',
      hideBelow: 'sm',
      sortValue: (campaign) => campaign.spend,
      render: (campaign) => (
        <div className="min-w-[92px]">
          <p className="text-xs text-ink">{formatCurrency(campaign.spend, { compact: true })}</p>
          <ProgressBar
            value={campaign.budget > 0 ? (campaign.spend / campaign.budget) * 100 : 0}
            tone={campaign.spend > campaign.budget ? 'danger' : 'brand'}
          />
        </div>
      ),
    },
    {
      key: 'roi',
      header: 'ROI',
      align: 'right',
      hideBelow: 'md',
      sortValue: (campaign) => campaignRoi(campaign),
      render: (campaign) => {
        const roi = campaignRoi(campaign);
        return (
          <span
            className={cn(
              'text-xs font-medium',
              roi > 0 ? 'text-success' : roi < 0 ? 'text-danger' : 'text-muted',
            )}
          >
            {roi > 0 ? '+' : ''}
            {roi}%
          </span>
        );
      },
    },
    {
      key: 'dates',
      header: 'Window',
      hideBelow: 'xl',
      sortValue: (campaign) => campaign.startDate,
      render: (campaign) => (
        <span className="whitespace-nowrap text-2xs text-muted">
          {formatDate(campaign.startDate, 'short')} – {formatDate(campaign.endDate, 'short')}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (campaign) => campaign.status,
      render: (campaign) => <StatusBadge status={campaign.status} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("Marketing")}
        title={t("Campaigns & performance")}
        description={t("Plan campaigns, request budget and track return. Creating a campaign starts the cross-department workflow.")}
        actions={
          <>
            <Button aria-expanded={calendarOpen} onClick={() => setCalendarOpen(!calendarOpen)}>
              {calendarOpen ? t("Hide calendar") : t("Campaign calendar")}
            </Button>
            <Button icon={Target} onClick={() => navigate('workflows')}>
              {t("Workflow queue")}
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => setCreateOpen(true)}>
              {t("New campaign")}
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("Active campaigns")}
          value={String(totals.active)}
          icon={Megaphone}
          tone="brand"
          hint={tCount(state.campaigns.filter((campaign) => campaign.status === 'pending-approval').length, '{count} awaiting approval', '{count} awaiting approval')}
        />
        <StatCard
          label={t("Budget in market")}
          value={formatCurrency(totals.budget, { compact: true })}
          icon={Wallet}
          tone="info"
          hint={t('{amount} spent', { amount: formatCurrency(totals.spend, { compact: true }) })}
        />
        <StatCard
          label={t("Attributed revenue")}
          value={formatCurrency(totals.revenue, { compact: true })}
          icon={TrendingUp}
          tone="success"
          delta={totals.roi}
          deltaLabel="return on spend"
        />
        <StatCard
          label={t("Leads generated")}
          value={formatNumber(totals.leads, true)}
          icon={Users}
          tone="purple"
          hint={tCount(totals.conversions, '{count} conversion', '{count} conversions', { count: formatNumber(totals.conversions, true) })}
        />
      </div>

      {calendarOpen && (
        <Card>
          <CardHeader title={t("Campaign calendar")} description={t("Campaign windows, ordered by start date.")} />
          <DataTable
            rows={[...filtered].sort((a, b) => a.startDate.localeCompare(b.startDate))}
            columns={columns.filter(({ key }) => key === 'name' || key === 'status').concat({
              key: 'window', header: 'Campaign window', sortValue: (campaign) => campaign.startDate,
              render: (campaign) => `${formatDate(campaign.startDate)} – ${formatDate(campaign.endDate)}`,
            })}
            onRowClick={(campaign) => setSelectedId(campaign.id)}
            emptyTitle="No campaigns scheduled"
          />
        </Card>
      )}

      <Card>
        <CardHeader
          title={t("Budget, spend and revenue")}
          description={t("Budget, spend and attributed revenue from saved campaign records.")}
          icon={BarChart3}
        />
        <div className="h-[300px] w-full px-2 pb-3 pt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 5, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="name"
                tickLine={false}
                axisLine={false}
                tick={{ fill: chart.axis, fontSize: 11 }}
                dy={6}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tick={{ fill: chart.axis, fontSize: 11 }}
                tickFormatter={(value: number) => formatCurrency(value, { compact: true })}
                width={58}
              />
              <Tooltip
                formatter={(value, name) => [
                  formatCurrency(Number(value)),
                  name === 'budget' ? t('Budget') : name === 'spend' ? t('Spend') : t('Revenue'),
                ]}
                labelFormatter={(label) =>
                  chartData.find((point) => point.name === label)?.fullName ?? String(label)
                }
                contentStyle={{
                  background: chart.tooltipBg,
                  border: `1px solid ${chart.tooltipBorder}`,
                  borderRadius: 10,
                  fontSize: 12,
                }}
              />
              <Legend
                iconType="circle"
                iconSize={7}
                wrapperStyle={{ fontSize: 11, color: chart.axis, paddingTop: 8 }}
              />
              <Bar dataKey="budget" fill={chart.grid} radius={[3, 3, 0, 0]} name={t("Budget")} />
              <Bar dataKey="spend" fill={chart.palette.amber} radius={[3, 3, 0, 0]} name={t("Spend")} />
              <Bar
                dataKey="revenue"
                fill={chart.palette.brand}
                radius={[3, 3, 0, 0]}
                name={t("Revenue")}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card>
        <CardHeader
          title={t("All campaigns")}
          description={t('{shown} of {total} campaigns', { shown: filtered.length, total: state.campaigns.length })}
          icon={Megaphone}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                value={query}
                onChange={setQuery}
                placeholder={t("Search campaigns…")}
                ariaLabel="Search campaigns"
                className="w-full sm:w-56"
              />
              <select
                value={channel}
                onChange={(event) => setChannel(event.target.value)}
                aria-label={t("Filter by channel")}
                className="bh-input h-9 w-full cursor-pointer text-xs sm:w-36"
              >
                <option value="all">{t("Any channel")}</option>
                {channels.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value as CampaignStatus | 'all')}
                aria-label={t("Filter by status")}
                className="bh-input h-9 w-full cursor-pointer text-xs sm:w-40"
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {t(option.label)}
                  </option>
                ))}
              </select>
            </div>
          }
        />
        <DataTable
          columns={columns}
          rows={filtered}
          onRowClick={(campaign) => setSelectedId(campaign.id)}
          initialSort={{ key: 'budget', direction: 'desc' }}
          emptyTitle="No campaigns match"
          emptyDescription="Adjust the search, channel or status filter."
          emptyAction={
            <Button size="sm" variant="primary" icon={Plus} onClick={() => setCreateOpen(true)}>
              {t("New campaign")}
            </Button>
          }
        />
      </Card>

      <CampaignDetailModal
        campaign={selected}
        navigate={navigate}
        onClose={() => setSelectedId(null)}
        onDeleted={() => setSelectedId(null)}
        notify={(title, variant, description) => toast(title, variant, description)}
      />

      <CreateCampaignModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        navigate={navigate}
      />
    </div>
  );
}

type CampaignDetailModalProps = {
  campaign: Campaign | null;
  navigate: Navigate;
  onClose: () => void;
  onDeleted: () => void;
  notify: (
    title: string,
    variant?: 'success' | 'error' | 'info' | 'warning',
    description?: string,
  ) => void;
};

function CampaignDetailModal({
  campaign,
  navigate,
  onClose,
  onDeleted,
  notify,
}: CampaignDetailModalProps) {
  const { state, dispatch, actor } = useBusinessHub();
  const [budgetDraft, setBudgetDraft] = useState('');
  const [budgetError, setBudgetError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  // Keep the budget field in step with whichever campaign is open.
  const campaignId = campaign?.id;
  const campaignBudget = campaign?.budget;
  useEffect(() => {
    setBudgetDraft(campaignBudget !== undefined ? String(campaignBudget) : '');
    setBudgetError('');
  }, [campaignId, campaignBudget]);
  useEffect(() => {
    setEditOpen(false);
    setDeleteOpen(false);
  }, [campaignId]);

  if (!campaign) return null;

  const workflow = state.workflows.find((item) => item.campaignId === campaign.id);
  const request = state.budgetRequests.find((item) => item.campaignId === campaign.id);
  const owner = state.employees.find((employee) => employee.id === campaign.ownerId);
  const teamNames = campaign.teamIds
    .map((id) => state.employees.find((employee) => employee.id === id)?.name)
    .filter((name): name is string => Boolean(name));
  const roi = campaignRoi(campaign);
  const spendPercent =
    campaign.budget > 0 ? Math.round((campaign.spend / campaign.budget) * 100) : 0;

  const saveBudget = async () => {
    const next = Number(budgetDraft);
    if (!Number.isFinite(next) || next <= 0) {
      setBudgetError('Enter a budget greater than zero.');
      return;
    }
    setBudgetError('');
    if (!await dispatch({
      type: 'UPDATE_CAMPAIGN',
      campaignId: campaign.id,
      patch: { budget: next },
      actor,
    })) return;
    notify(
      'Campaign budget updated',
      'success',
      request?.status === 'pending'
        ? 'The linked Finance request was updated with the new amount.'
        : 'The campaign budget has been updated.',
    );
  };

  const togglePause = async () => {
    const nextStatus: CampaignStatus = campaign.status === 'paused' ? 'active' : 'paused';
    if (!await dispatch({
      type: 'UPDATE_CAMPAIGN',
      campaignId: campaign.id,
      patch: { status: nextStatus },
      actor,
    })) return;
    notify(
      nextStatus === 'paused' ? 'Campaign paused' : 'Campaign resumed',
      'info',
      t('{name} is now {status}.', { name: campaign.name, status: statusDefinition(nextStatus).label }),
    );
  };

  const confirmDelete = async () => {
    if (!await dispatch({ type: 'DELETE_CAMPAIGN', campaignId: campaign.id, actor })) return;
    notify(
      'Campaign deleted',
      'warning',
      t('{name} and its linked budget request and workflow were removed.', { name: campaign.name }),
    );
    setDeleteOpen(false);
    onDeleted();
    onClose();
  };

  return (
    <>
      <Modal
        open={!editOpen && !deleteOpen}
        onClose={onClose}
         title={<>{campaign.name}</>}
        description={`${campaign.code} · ${campaign.channel} · ${statusDefinition(campaign.status).label}`}
        size="xl"
        footer={
          <>
            {['draft', 'pending-approval'].includes(campaign.status) && <Button
              variant="ghost"
              icon={Trash2}
              className="mr-auto text-danger"
              onClick={() => setDeleteOpen(true)}
            >
              {t("Delete")}
            </Button>}
            <Button onClick={() => setEditOpen(true)}>{t("Edit campaign")}</Button>
            {campaign.status === 'active' || campaign.status === 'paused' ? (
              <Button
                variant="secondary"
                icon={campaign.status === 'paused' ? Play : Pause}
                onClick={togglePause}
              >
                 {t(campaign.status === 'paused' ? 'Resume campaign' : 'Pause campaign')}
              </Button>
            ) : null}
            <Button variant="secondary" onClick={onClose}>
              {t("Close")}
            </Button>
            {workflow ? (
              <Button
                variant="primary"
                icon={ArrowRight}
                onClick={() => {
                  navigate('workflows', { focus: workflow.id });
                  onClose();
                }}
              >
                {t("Open workflow")}
              </Button>
            ) : null}
          </>
        }
      >
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={campaign.status} />
            <Badge tone={roi >= 0 ? 'success' : 'danger'}>
              {roi > 0 ? '+' : ''}
              {roi}{t("% ROI")}
            </Badge>
            <Badge tone="neutral">{campaign.channel}</Badge>
            <span className="text-2xs text-muted">
              {formatDate(campaign.startDate)} – {formatDate(campaign.endDate)}
            </span>
          </div>

          <p className="rounded-md border border-line bg-raised/50 px-3 py-2 text-xs leading-5 text-muted">
            {campaign.goal}
          </p>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <DetailMetric label={t("Budget")} value={formatCurrency(campaign.budget)} />
            <DetailMetric label={t("Spend")} value={formatCurrency(campaign.spend)} />
            <DetailMetric label={t("Revenue")} value={formatCurrency(campaign.revenue)} />
            <DetailMetric label={t("Leads")} value={formatNumber(campaign.leads)} />
          </div>

          <div>
            <ProgressBar
              value={spendPercent}
              showLabel
              label={t('Budget consumed · {amount} remaining', { amount: formatCurrency(campaign.budget - campaign.spend) })}
              tone={spendPercent > 100 ? 'danger' : spendPercent > 85 ? 'warning' : 'brand'}
              size="md"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-line p-4">
              <p className="text-2xs font-semibold uppercase tracking-wide text-muted">{t("Owner")}</p>
              <p className="mt-1.5 text-sm font-medium text-ink">{owner?.name ?? t("Unassigned")}</p>
              <p className="text-2xs text-muted">{owner?.role ?? t("No owner on record")}</p>

              <p className="mt-4 text-2xs font-semibold uppercase tracking-wide text-muted">{t("Team")}</p>
              <div className="mt-1.5">
                <AvatarStack names={teamNames} max={5} emptyLabel={t("No team assigned yet")} />
              </div>

              <p className="mt-4 text-2xs font-semibold uppercase tracking-wide text-muted">
                {t("Conversions")}
              </p>
              <p className="mt-1 text-sm font-medium text-ink">
                {formatNumber(campaign.conversions)} (
                {campaign.leads > 0
                  ? t('{percent}% of leads', { percent: Math.round((campaign.conversions / campaign.leads) * 100) })
                  : t("no leads yet")}
                )
              </p>
            </div>

            <div className="rounded-lg border border-line p-4">
              <p className="text-2xs font-semibold uppercase tracking-wide text-muted">
                {t("Finance request")}
              </p>
              {request ? (
                <div className="mt-1.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-ink">{request.id}</span>
                    <StatusBadge status={request.status} />
                  </div>
                  <p className="text-2xs text-muted">
                    {formatCurrency(request.amount)} {t("· submitted")} {formatDate(request.submittedAt)}
                  </p>
                  {request.decisionNote ? (
                    <p className="text-2xs leading-4 text-muted">“{request.decisionNote}”</p>
                  ) : null}
                </div>
              ) : (
                <p className="mt-1.5 text-xs text-muted">{t("No budget request linked.")}</p>
              )}

              {campaign.status === 'pending-approval' && <><p className="mt-4 text-2xs font-semibold uppercase tracking-wide text-muted">
                {t("Adjust budget")}
              </p>
              <div className="mt-1.5 flex items-start gap-2">
                <Input
                  type="number"
                  min={1000}
                  step={1000}
                  value={budgetDraft}
                  onChange={(event) => {
                    setBudgetDraft(event.target.value);
                    setBudgetError('');
                  }}
                  error={budgetError}
                  aria-label={t("Campaign budget")}
                  containerClassName="flex-1"
                />
                <Button icon={Save} onClick={saveBudget}>
                  {t("Save")}
                </Button>
              </div></>}
            </div>
          </div>

          {workflow ? (
            <button
              type="button"
              onClick={() => {
                navigate('workflows', { focus: workflow.id });
                onClose();
              }}
              className="flex w-full items-center gap-3 rounded-lg border border-line bg-raised/40 p-3 text-left transition-colors hover:border-brand/25 hover:bg-raised"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-md bg-brand-soft text-brand">
                <Target size={15} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-ink">
                  {t("Cross-department workflow")}
                </span>
                <span className="block text-2xs text-muted">
                  {workflow.code} · {statusDefinition(workflow.status).label} ·{' '}
                  {tCount(workflow.assigneeIds.length, '{count} assignee', '{count} assignees')}
                </span>
              </span>
              <ExternalLink size={14} className="shrink-0 text-muted" aria-hidden="true" />
            </button>
          ) : (
            <EmptyState
              icon={Target}
              title={t("No workflow linked")}
              description={t("This campaign was created before the workflow engine was enabled.")}
              compact
            />
          )}
        </div>
      </Modal>

      {editOpen && <EditCampaignModal campaign={campaign} onClose={() => setEditOpen(false)} />}
      <ConfirmDialog
        open={deleteOpen}
        title={t("Delete this campaign?")}
        description={t('{name} will be deleted along with its budget request and workflow. Operational tasks already created will remain in Operations.', { name: campaign.name })}
        confirmLabel={t("Delete campaign")}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteOpen(false)}
      />
    </>
  );
}

function DetailMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-line bg-raised/50 p-3">
      <p className="text-2xs uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-sm font-semibold text-ink">{value}</p>
    </div>
  );
}
