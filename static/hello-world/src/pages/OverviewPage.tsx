import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  CircleAlert,
  ClipboardList,
  Clock,
  Database,
  Gauge,
  Handshake,
  Megaphone,
  Plus,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  UserRound,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  Area,
  AreaChart,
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
import {
  campaignRoi,
  departmentUtilization,
  financialSeries,
  financeMetrics,
  getCampaign,
  overviewMetrics,
  pipelineStages,
  salesMetrics,
  salesSeries,
  upcomingDeadlines,
  workflowProgress,
} from '../store/selectors';
import { canOpenRoute, ROLE_LABELS, ROLE_SUMMARIES } from '../config/navigation';
import { deriveInsights } from '../services/insights';
import { formatCurrency, formatDate, formatPercent, relativeTime } from '../utils/format';
import { ActivityFeed } from '../components/common/ActivityFeed';
import { DeadlineList } from '../components/common/DeadlineList';
import { InsightCard } from '../components/common/InsightCard';
import { CreateCampaignModal } from '../components/workflow/CreateCampaignModal';
import { WorkflowTimeline } from '../components/workflow/WorkflowTimeline';
import { Avatar, AvatarStack } from '../components/ui/Avatar';
import { Badge, StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { ProgressBar } from '../components/ui/ProgressBar';
import { StatCard } from '../components/ui/StatCard';
import { intlLocale, t, tCount } from '../i18n';

type OverviewPageProps = {
  navigate: Navigate;
};

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return t('Good morning');
  if (hour < 18) return t('Good afternoon');
  return t('Good evening');
}

type Stat = {
  id: string;
  label: string;
  value: string;
  icon: LucideIcon;
  tone: 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'purple';
  hint?: string;
  delta?: number;
  deltaLabel?: string;
  spark?: number[];
};

export function OverviewPage({ navigate }: OverviewPageProps) {
  const {
    state,
    role,
    viewer,
    themeMode,
    setThemeMode,
  } = useBusinessHub();
  const chart = useChartTheme();
  const [range, setRange] = useState<'6m' | '12m'>('6m');
  const [createOpen, setCreateOpen] = useState(false);

  const financeAccess = canOpenRoute(role, 'finance');
  const hrAccess = canOpenRoute(role, 'hr');
  const marketingAccess = canOpenRoute(role, 'marketing');
  const salesAccess = canOpenRoute(role, 'sales');
  const operationsAccess = canOpenRoute(role, 'operations');
  const workflowAccess = canOpenRoute(role, 'workflows');
  const personal = role === 'employee' || role === 'viewer';

  const metrics = useMemo(() => overviewMetrics(state), [state]);
  const finances = useMemo(() => financeMetrics(state), [state]);
  const sales = useMemo(() => salesMetrics(state), [state]);
  const locale = intlLocale();
  const monthly = useMemo(() => financialSeries(state, locale), [state, locale]);
  const salesTrend = useMemo(() => salesSeries(state, locale), [state, locale]);
  const series = useMemo(
    () => (range === '6m' ? monthly.slice(-6) : monthly),
    [monthly, range],
  );
  const budgets = useMemo(() => departmentUtilization(state), [state]);
  const insights = deriveInsights(state);
  const deadlines = useMemo(() => upcomingDeadlines(state, 5), [state]);
  const pipeline = useMemo(() => pipelineStages(state), [state]);

  const pendingRequests = useMemo(
    () => state.budgetRequests.filter((request) => request.status === 'pending'),
    [state.budgetRequests],
  );

  const workflowInFocus = useMemo(() => {
    const active = state.workflows.filter(
      (workflow) => workflow.status !== 'completed' && workflow.status !== 'rejected',
    );
    const pool = active.length > 0 ? active : state.workflows;
    return [...pool].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    )[0];
  }, [state.workflows]);

  const focusCampaign = workflowInFocus ? getCampaign(state, workflowInFocus.campaignId) : undefined;

  const pendingLeave = state.leaveRequests.filter((request) => request.status === 'pending');
  const openTasks = state.tasks.filter((task) => task.status !== 'done');
  const overdueTasks = openTasks.filter((task) => new Date(task.dueDate) < new Date());
  const blockedProjects = state.projects.filter((project) => project.status === 'blocked');
  const atRiskCustomers = state.customers.filter((customer) => customer.health === 'at-risk');
  const jiraLinked = state.tasks.filter((task) => task.jiraSynced).length;

  const firstName = (viewer.displayName ?? state.settings.profile.name).split(' ')[0];

  /* ------------------------------------------------------------ KPI sets */

  const stats: Stat[] = [];

  if (financeAccess) {
    stats.push(
      {
        id: 'revenue',
        label: 'Revenue (12 mo)',
        value: formatCurrency(metrics.revenueTtm, { compact: true }),
        icon: TrendingUp,
        tone: 'success',
        delta: metrics.revenueGrowth,
        deltaLabel: 'vs prior 6 months',
        spark: monthly.map((point) => point.revenue),
      },
      {
        id: 'margin',
        label: 'Net margin',
        value: formatCurrency(finances.margin, { compact: true }),
        icon: Gauge,
        tone: finances.margin >= 0 ? 'brand' : 'danger',
        hint: t('{percent} of posted revenue', { percent: formatPercent(finances.marginPercent) }),
      },
      {
        id: 'budget',
        label: 'Budget utilisation',
        value: `${metrics.budgetUtilization}%`,
        icon: Wallet,
        tone: metrics.budgetUtilization > 85 ? 'warning' : 'purple',
        hint: t('{amount} remaining', { amount: formatCurrency(metrics.totalBudget - metrics.totalSpent, { compact: true }) }),
      },
      {
        id: 'approvals',
        label: 'Pending approvals',
        value: String(metrics.pendingApprovals),
        icon: Clock,
        tone: metrics.pendingApprovals > 0 ? 'warning' : 'success',
        hint: t('{amount} blocked', { amount: formatCurrency(metrics.pendingAmount, { compact: true }) }),
      },
    );
  }

  if (role === 'admin') {
    stats.push(
      {
        id: 'employees',
        label: 'Employees',
        value: String(metrics.employees),
        icon: Users,
        tone: 'info',
        hint: tCount(metrics.onboarding, '{count} onboarding', '{count} onboarding'),
      },
      {
        id: 'projects',
        label: 'Active projects',
        value: String(metrics.activeProjects),
        icon: Target,
        tone: blockedProjects.length > 0 ? 'danger' : 'brand',
        hint: blockedProjects.length > 0 ? tCount(blockedProjects.length, '{count} blocked', '{count} blocked') : 'All on track',
      },
    );
  }

  if (hrAccess && !financeAccess) {
    stats.push(
      {
        id: 'headcount',
        label: 'Headcount',
        value: String(state.employees.length),
        icon: Users,
        tone: 'info',
        hint: tCount(state.employees.filter((employee) => employee.status === 'onboarding').length, '{count} onboarding', '{count} onboarding'),
      },
      {
        id: 'vacancies',
        label: 'Open vacancies',
        value: String(state.vacancies.filter((vacancy) => vacancy.status === 'open').length),
        icon: UserRound,
        tone: 'purple',
        hint: tCount(state.candidates.length, '{count} candidate in funnel', '{count} candidates in funnel'),
      },
      {
        id: 'leave',
        label: 'Pending leave',
        value: String(pendingLeave.length),
        icon: CalendarClock,
        tone: pendingLeave.length > 0 ? 'warning' : 'success',
        hint: 'Awaiting a People team decision',
      },
      {
        id: 'staffing',
        label: 'Awaiting staffing',
        value: String(state.workflows.filter((workflow) => workflow.status === 'hr-assignment').length),
        icon: ClipboardList,
        tone: 'brand',
        hint: 'Approved campaigns without a team',
      },
    );
  }

  if (marketingAccess && role !== 'admin') {
    const campaignBudget = state.campaigns.reduce((total, campaign) => total + campaign.budget, 0);
    const campaignSpend = state.campaigns.reduce((total, campaign) => total + campaign.spend, 0);
    const averageRoi = state.campaigns.length > 0
      ? Math.round(state.campaigns.reduce((total, campaign) => total + campaignRoi(campaign), 0) / state.campaigns.length)
      : 0;

    stats.push(
      {
        id: 'campaigns',
        label: 'Active campaigns',
        value: String(metrics.activeCampaigns),
        icon: Megaphone,
        tone: 'brand',
        hint: tCount(state.campaigns.filter((campaign) => campaign.status === 'pending-approval').length, '{count} awaiting approval', '{count} awaiting approval'),
      },
      {
        id: 'campaign-budget',
        label: 'Campaign budget',
        value: formatCurrency(campaignBudget, { compact: true }),
        icon: Wallet,
        tone: 'purple',
        hint: t('{amount} spent', { amount: formatCurrency(campaignSpend, { compact: true }) }),
      },
      {
        id: 'roi',
        label: 'Average ROI',
        value: `${averageRoi}%`,
        icon: TrendingUp,
        tone: averageRoi >= 0 ? 'success' : 'danger',
        hint: 'Across recorded campaigns',
      },
      {
        id: 'awaiting-finance',
        label: 'Awaiting Finance',
        value: String(state.workflows.filter((workflow) => workflow.status === 'budget-review').length),
        icon: Clock,
        tone: 'warning',
        hint: 'Budget decisions in the queue',
      },
    );
  }

  if (salesAccess) {
    stats.push(
      {
        id: 'pipeline',
        label: 'Open pipeline',
        value: formatCurrency(metrics.openPipeline, { compact: true }),
        icon: Handshake,
        tone: 'brand',
        hint: tCount(metrics.openLeads, '{count} open lead', '{count} open leads'),
        spark: salesTrend.map((point) => point.pipeline),
      },
      {
        id: 'forecast',
        label: 'Weighted forecast',
        value: formatCurrency(sales.weightedPipeline, { compact: true }),
        icon: Gauge,
        tone: 'info',
        hint: 'Probability applied',
      },
      {
        id: 'arr',
        label: 'Customer ARR',
        value: formatCurrency(sales.arr, { compact: true }),
        icon: TrendingUp,
        tone: 'success',
        hint: tCount(state.customers.filter((customer) => customer.health !== 'churned').length, '{count} active account', '{count} active accounts'),
      },
      {
        id: 'risk',
        label: 'Accounts at risk',
        value: String(atRiskCustomers.length),
        icon: AlertTriangle,
        tone: atRiskCustomers.length > 0 ? 'warning' : 'success',
        hint: 'Health checks to review',
      },
    );
  }

  if (operationsAccess) {
    stats.push(
      {
        id: 'projects',
        label: 'Active projects',
        value: String(metrics.activeProjects),
        icon: Target,
        tone: 'brand',
        hint: tCount(blockedProjects.length, '{count} blocked', '{count} blocked'),
      },
      {
        id: 'open-tasks',
        label: 'Open tasks',
        value: String(openTasks.length),
        icon: ClipboardList,
        tone: 'info',
        hint: tCount(state.tasks.filter((task) => task.status === 'review').length, '{count} in review', '{count} in review'),
      },
      {
        id: 'overdue',
        label: 'Overdue tasks',
        value: String(overdueTasks.length),
        icon: Clock,
        tone: overdueTasks.length > 0 ? 'danger' : 'success',
        hint: overdueTasks.length > 0 ? 'Rebalance the board' : 'Everything on time',
      },
      {
        id: 'jira',
        label: 'Jira issues linked',
        value: String(jiraLinked),
        icon: BadgeCheck,
        tone: 'success',
        hint: tCount(state.tasks.filter((task) => task.jiraState === 'pending').length, '{count} awaiting a result', '{count} awaiting a result'),
      },
    );
  }

  const nextAction = workflowInFocus
    ? workflowInFocus.status === 'budget-review'
      ? { label: t('Review the budget'), route: financeAccess ? 'finance' : 'workflows' }
      : workflowInFocus.status === 'hr-assignment'
        ? { label: t('Assign the team'), route: 'workflows' }
        : workflowInFocus.status === 'ops-planning'
          ? { label: t('Create the delivery plan'), route: 'workflows' }
          : { label: t('Open the workflow'), route: 'workflows' }
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("Workspace overview")}
        title={`${greeting()}, ${firstName}`}
        description={`${t(ROLE_SUMMARIES[role])} ${t('Every figure on this page is read from records your role is authorised to see.')}`}
        meta={
          <>
            <Badge tone="brand" dot>{t(ROLE_LABELS[role])}</Badge>
            <Badge tone="neutral">
              <Database size={10} aria-hidden="true" />
              {t(state.meta.dataSource === 'demo' ? 'Fictional demo data' : 'Shared Jira workspace')}
            </Badge>
            <Badge tone="success" dot>{t("Server-verified access")}</Badge>
          </>
        }
        actions={
          <>
            {workflowAccess ? (
              <Button icon={Workflow} onClick={() => navigate('workflows')}>
                {t("Open workflows")}
              </Button>
            ) : null}
            {marketingAccess ? (
              <Button variant="primary" icon={Plus} onClick={() => setCreateOpen(true)}>
                {t("New campaign")}
              </Button>
            ) : null}
          </>
        }
      />

      {/* Blocking approvals */}
      {pendingRequests.length > 0 && (financeAccess || marketingAccess) ? (
        <section className="flex flex-col gap-3 rounded-xl border border-warning/25 bg-warning-soft/50 p-4 sm:flex-row sm:items-center">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-warning/20 bg-surface/70 text-warning">
            <Clock size={16} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-ink">
              {tCount(pendingRequests.length, '{count} approval waiting in Finance', '{count} approvals waiting in Finance')}
            </p>
            <p className="mt-0.5 text-xs leading-5 text-muted">
              {formatCurrency(metrics.pendingAmount)} {t("is held. Approval unlocks HR assignment and Operations planning for the linked campaigns.")}
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            iconRight={ArrowRight}
            onClick={() => navigate(financeAccess ? 'finance' : 'workflows')}
          >
            {financeAccess ? 'Review queue' : 'View workflows'}
          </Button>
        </section>
      ) : null}

      {/* Key metrics */}
      {stats.length > 0 ? (
        <section aria-labelledby="kpi-heading" className="space-y-2">
          <div className="flex items-end justify-between gap-2">
            <h2 id="kpi-heading" className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              {t("At a glance")}
            </h2>
            <span className="text-[10px] text-muted">{t("Authorised figures only")}</span>
          </div>
          <div className="bh-stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
            {stats.map((stat) => (
              <StatCard
                key={stat.id}
                label={stat.label}
                value={stat.value}
                icon={stat.icon}
                tone={stat.tone}
                hint={stat.hint}
                delta={stat.delta}
                deltaLabel={stat.deltaLabel}
                spark={stat.spark}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Role-specific chart row */}
      {financeAccess ? (
        <div className="grid items-start gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader
              title={t("Revenue vs expenses")}
              description={t("Posted ledger entries, trailing months, USD.")}
              icon={TrendingUp}
              action={
                <div className="flex rounded-lg border border-line bg-raised p-0.5" role="group" aria-label={t("Chart range")}>
                  {(['6m', '12m'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setRange(option)}
                      aria-pressed={range === option}
                      className={
                        range === option
                          ? 'rounded-md bg-surface px-2 py-1 text-2xs font-semibold text-ink shadow-sm'
                          : 'rounded-md px-2 py-1 text-2xs font-medium text-muted hover:text-ink'
                      }
                    >
                      {option === '6m' ? t('6 months') : t('12 months')}
                    </button>
                  ))}
                </div>
              }
            />
            <div className="h-[280px] w-full px-2 pb-2 pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series} margin={{ top: 5, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={chart.palette.brand} stopOpacity={0.24} />
                      <stop offset="100%" stopColor={chart.palette.brand} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={chart.palette.slate} stopOpacity={0.16} />
                      <stop offset="100%" stopColor={chart.palette.slate} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 11 }} dy={6} />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: chart.axis, fontSize: 11 }}
                    tickFormatter={(value: number) => formatCurrency(value, { compact: true })}
                    width={54}
                  />
                  <Tooltip
                    formatter={(value, name) => [
                      formatCurrency(Number(value)),
                      name === 'revenue' ? t('Revenue') : t('Expenses'),
                    ]}
                    contentStyle={{
                      background: chart.tooltipBg,
                      border: `1px solid ${chart.tooltipBorder}`,
                      borderRadius: 12,
                      fontSize: 12,
                      boxShadow: '0 12px 30px rgba(15,23,42,0.14)',
                    }}
                    labelStyle={{ color: chart.axis, fontSize: 11, marginBottom: 4 }}
                  />
                  <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, color: chart.axis, paddingTop: 8 }} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke={chart.palette.brand}
                    strokeWidth={2}
                    fill="url(#revenueFill)"
                    name={t("Revenue")}
                    dot={false}
                    activeDot={{ r: 4 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="expenses"
                    stroke={chart.palette.slate}
                    strokeWidth={2}
                    fill="url(#expenseFill)"
                    name={t("Expenses")}
                    dot={false}
                    activeDot={{ r: 4 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <CardHeader
              title={t("Department budgets")}
              description={t("Annual envelope utilisation.")}
              icon={Wallet}
              action={
                <Button size="xs" variant="ghost" iconRight={ArrowRight} onClick={() => navigate('finance')}>
                  {t("Details")}
                </Button>
              }
            />
            <CardBody className="space-y-3.5">
              {budgets.map((department) => (
                <div key={department.id}>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: department.color }} aria-hidden="true" />
                      <span className="truncate text-xs font-medium text-ink">{department.name}</span>
                    </div>
                    <span className="bh-tabular shrink-0 text-2xs text-muted">
                      {formatCurrency(department.committed, { compact: true })} /{' '}
                      {formatCurrency(department.budget, { compact: true })}
                    </span>
                  </div>
                  <ProgressBar
                    value={department.utilization}
                    tone={department.utilization > 90 ? 'danger' : department.utilization > 85 ? 'warning' : 'brand'}
                  />
                </div>
              ))}
              <div className="rounded-lg border border-line bg-raised/60 p-3">
                <div className="flex items-center justify-between text-2xs text-muted">
                  <span>{t("Total utilisation")}</span>
                  <span className="font-semibold text-ink">{metrics.budgetUtilization}%</span>
                </div>
                <p className="mt-1 text-2xs text-muted">
                  {formatCurrency(metrics.totalBudget - metrics.totalSpent)} {t("remains across all departments.")}
                </p>
              </div>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {salesAccess ? (
        <div className="grid items-start gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader
              title={t("Pipeline by stage")}
              description={t("Open and won leads from the CRM records you can read.")}
              icon={Handshake}
              action={<Button size="xs" variant="ghost" iconRight={ArrowRight} onClick={() => navigate('sales')}>{t("Open CRM")}</Button>}
            />
            <div className="h-[260px] w-full px-2 pb-2 pt-4">
              {state.leads.length === 0 ? (
                <EmptyState icon={Handshake} title={t("No leads recorded")} description={t("Add a lead in Sales & CRM to start the pipeline.")} compact />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={pipeline} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="stage" tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 11 }} dy={6} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 11 }} width={34} allowDecimals={false} />
                    <Tooltip
                      cursor={{ fill: 'rgba(79,70,229,0.06)' }}
                      contentStyle={{ background: chart.tooltipBg, border: `1px solid ${chart.tooltipBorder}`, borderRadius: 12, fontSize: 12 }}
                      formatter={(value) => [String(value), t('Leads')]}
                    />
                    <Bar dataKey="count" fill={chart.palette.brand} radius={[4, 4, 0, 0]} barSize={34} name={t("Leads")} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title={t("Customer health")} description={t("Active accounts by recorded health.")} icon={ShieldCheck} />
            <CardBody className="space-y-3">
              {(['healthy', 'at-risk', 'churned'] as const).map((health) => {
                const count = state.customers.filter((customer) => customer.health === health).length;
                const total = Math.max(state.customers.length, 1);
                return (
                  <div key={health}>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <StatusBadge status={health} />
                      <span className="bh-tabular font-medium text-ink">{count}</span>
                    </div>
                    <ProgressBar
                      value={(count / total) * 100}
                      tone={health === 'healthy' ? 'success' : health === 'at-risk' ? 'warning' : 'danger'}
                    />
                  </div>
                );
              })}
              {state.customers.length === 0 ? (
                <p className="text-xs text-muted">{t("No customer records are visible to this role.")}</p>
              ) : null}
              <Button size="sm" variant="outline" fullWidth iconRight={ArrowRight} onClick={() => navigate('sales')}>
                {t("Review accounts")}
              </Button>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {hrAccess && !financeAccess ? (
        <div className="grid items-start gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader
              title={t("Headcount by department")}
              description={t("Active, onboarding and on-leave employees.")}
              icon={Users}
              action={<Button size="xs" variant="ghost" iconRight={ArrowRight} onClick={() => navigate('hr')}>{t("Open directory")}</Button>}
            />
            <div className="h-[260px] w-full px-2 pb-2 pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={state.departments.map((department) => ({
                    name: department.shortName,
                    people: state.employees.filter((employee) => employee.departmentId === department.id).length,
                  }))}
                  margin={{ top: 4, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 11 }} dy={6} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 11 }} width={30} allowDecimals={false} />
                  <Tooltip
                    cursor={{ fill: 'rgba(79,70,229,0.06)' }}
                    contentStyle={{ background: chart.tooltipBg, border: `1px solid ${chart.tooltipBorder}`, borderRadius: 12, fontSize: 12 }}
                    formatter={(value) => [String(value), t('People')]}
                  />
                  <Bar dataKey="people" fill={chart.palette.indigo} radius={[4, 4, 0, 0]} barSize={34} name={t("People")} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <CardHeader
              title={t("Leave decisions")}
              description={t("Pending requests visible to People & Culture.")}
              icon={CalendarClock}
              action={<Badge tone={pendingLeave.length > 0 ? 'warning' : 'success'}>{pendingLeave.length} {t("pending")}</Badge>}
            />
            <div className="divide-y divide-line">
              {pendingLeave.slice(0, 4).map((request) => {
                const employee = state.employees.find((item) => item.id === request.employeeId);
                return (
                  <div key={request.id} className="flex items-center gap-2.5 px-4 py-2.5">
                    <Avatar name={employee?.name ?? t('Employee')} size="xs" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-ink">{employee?.name ?? t('Employee')}</p>
                      <p className="text-2xs text-muted">
                        {tCount(request.days, '{count} day from {date}', '{count} days from {date}', { date: formatDate(request.startDate, 'short') })}
                      </p>
                    </div>
                    <StatusBadge status={request.type} />
                  </div>
                );
              })}
              {pendingLeave.length === 0 ? (
                <EmptyState icon={CheckCircle2} title={t("No leave waiting")} description={t("Requests appear here for a People team decision.")} compact />
              ) : null}
            </div>
            <div className="border-t border-line px-4 py-3">
              <Button size="sm" variant="outline" fullWidth iconRight={ArrowRight} onClick={() => navigate('hr')}>
                {t("Review in People & Culture")}
              </Button>
            </div>
          </Card>
        </div>
      ) : null}

      {marketingAccess && role !== 'admin' ? (
        <div className="grid items-start gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader
              title={t("Campaign budget vs spend")}
              description={t("Recorded campaign envelopes, largest first.")}
              icon={Megaphone}
              action={<Button size="xs" variant="ghost" iconRight={ArrowRight} onClick={() => navigate('marketing')}>{t("Open Marketing")}</Button>}
            />
            <div className="h-[260px] w-full px-2 pb-2 pt-4">
              {state.campaigns.length === 0 ? (
                <EmptyState icon={Megaphone} title={t("No campaigns yet")} description={t("Create a campaign to start a cross-department workflow.")} compact />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[...state.campaigns]
                      .sort((a, b) => b.budget - a.budget)
                      .slice(0, 6)
                      .map((campaign) => ({
                        name: campaign.code,
                        budget: campaign.budget,
                        spend: campaign.spend,
                      }))}
                    margin={{ top: 4, right: 12, left: 0, bottom: 0 }}
                    barGap={2}
                  >
                    <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 10 }} dy={6} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: chart.axis, fontSize: 10 }}
                      width={48}
                      tickFormatter={(value: number) => formatCurrency(value, { compact: true })}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(79,70,229,0.06)' }}
                      contentStyle={{ background: chart.tooltipBg, border: `1px solid ${chart.tooltipBorder}`, borderRadius: 12, fontSize: 12 }}
                      formatter={(value, name) => [formatCurrency(Number(value)), name === 'budget' ? t('Budget') : t('Spend')]}
                    />
                    <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, color: chart.axis, paddingTop: 8 }} />
                    <Bar dataKey="budget" fill={chart.palette.brand} radius={[3, 3, 0, 0]} barSize={14} name={t("Budget")} />
                    <Bar dataKey="spend" fill={chart.palette.sky} radius={[3, 3, 0, 0]} barSize={14} name={t("Spend")} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title={t("Workflow hand-offs")} description={t("Where your campaigns are waiting.")} icon={Workflow} />
            <CardBody className="space-y-3">
              {[
                { status: 'budget-review', label: t('Finance review'), tone: 'warning' as const, icon: Wallet },
                { status: 'hr-assignment', label: t('Team assignment'), tone: 'purple' as const, icon: Users },
                { status: 'ops-planning', label: t('Delivery planning'), tone: 'info' as const, icon: ClipboardList },
                { status: 'in-flight', label: t('In delivery'), tone: 'success' as const, icon: Target },
              ].map((item) => {
                const count = state.workflows.filter((workflow) => workflow.status === item.status).length;
                const Icon = item.icon;
                return (
                  <div key={item.status} className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-raised text-muted">
                      <Icon size={13} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs text-muted">{item.label}</span>
                    <Badge tone={item.tone}>{count}</Badge>
                  </div>
                );
              })}
              <Button size="sm" variant="outline" fullWidth iconRight={ArrowRight} onClick={() => navigate('workflows')}>
                {t("Open workflow board")}
              </Button>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {operationsAccess ? (
        <div className="grid items-start gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader
              title={t("Delivery board")}
              description={t("Task status across the projects your role can read.")}
              icon={ClipboardList}
              action={<Button size="xs" variant="ghost" iconRight={ArrowRight} onClick={() => navigate('operations')}>{t("Open Operations")}</Button>}
            />
            <div className="h-[260px] w-full px-2 pb-2 pt-4">
              {state.tasks.length === 0 ? (
                <EmptyState icon={ClipboardList} title={t("No tasks yet")} description={t("Tasks appear when a workflow reaches delivery planning.")} compact />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={(['backlog', 'todo', 'in-progress', 'review', 'done'] as const).map((status) => ({
                      status,
                      count: state.tasks.filter((task) => task.status === status).length,
                    }))}
                    margin={{ top: 4, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="status" tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 10 }} dy={6} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 11 }} width={30} allowDecimals={false} />
                    <Tooltip
                      cursor={{ fill: 'rgba(79,70,229,0.06)' }}
                      contentStyle={{ background: chart.tooltipBg, border: `1px solid ${chart.tooltipBorder}`, borderRadius: 12, fontSize: 12 }}
                      formatter={(value) => [String(value), t('Tasks')]}
                    />
                    <Bar dataKey="count" fill={chart.palette.brand} radius={[4, 4, 0, 0]} barSize={34} name={t("Tasks")} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title={t("Delivery risk")} description={t("Live blockers from project and task records.")} icon={AlertTriangle} />
            <CardBody className="space-y-3">
              <RiskRow label={t("Overdue tasks")} value={overdueTasks.length} tone={overdueTasks.length > 0 ? 'danger' : 'success'} />
              <RiskRow label={t("Blocked projects")} value={blockedProjects.length} tone={blockedProjects.length > 0 ? 'danger' : 'success'} />
              <RiskRow
                label={t("Jira awaiting result")}
                value={state.tasks.filter((task) => task.jiraState === 'pending').length}
                tone={state.tasks.some((task) => task.jiraState === 'pending') ? 'warning' : 'success'}
              />
              <div className="rounded-lg border border-line bg-raised/60 p-3">
                <p className="text-2xs text-muted">
                  {t('{connected} of {total} projects are connected to Jira. Issue creation uses your own Jira permissions.', {
                    connected: state.projects.filter((project) => project.jiraConnected).length,
                    total: state.projects.length,
                  })}
                </p>
              </div>
              <Button size="sm" variant="outline" fullWidth iconRight={ArrowRight} onClick={() => navigate('operations')}>
                {t("Review delivery")}
              </Button>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {/* Signature workflow */}
      {workflowAccess && workflowInFocus ? (
        <Card>
          <CardHeader
            title={t("Workflow in focus")}
            description={t("The live hand-off across Marketing, Finance, People and Operations.")}
            icon={Workflow}
            action={
              <div className="flex items-center gap-2">
                <StatusBadge status={workflowInFocus.status} />
                <Button size="xs" variant="ghost" iconRight={ArrowRight} onClick={() => navigate('workflows', { focus: workflowInFocus.id })}>
                  {t("Open")}
                </Button>
              </div>
            }
          />
          <CardBody className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{workflowInFocus.name}</p>
                <p className="mt-0.5 text-2xs text-muted">
                  {workflowInFocus.code}
                  {focusCampaign ? ` · ${focusCampaign.channel} · ${formatCurrency(focusCampaign.budget, { compact: true })}` : ''}
                  {' · updated '}
                  {relativeTime(workflowInFocus.updatedAt)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <AvatarStack
                  names={workflowInFocus.assigneeIds
                    .map((id) => state.employees.find((employee) => employee.id === id)?.name)
                    .filter((name): name is string => Boolean(name))}
                  max={4}
                  size="xs"
                  emptyLabel={t("No team yet")}
                />
                <span className="text-2xs font-medium text-muted">{workflowProgress(workflowInFocus)}%</span>
              </div>
            </div>
            <WorkflowTimeline workflow={workflowInFocus} state={state} compact />
            {nextAction ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                <p className="text-2xs text-muted">
                  {t("Next permitted step:")} <span className="font-medium text-ink">{nextAction.label}</span>
                </p>
                <Button size="sm" variant="outline" iconRight={ArrowRight} onClick={() => navigate(nextAction.route as Parameters<Navigate>[0])}>
                  {t("Continue")}
                </Button>
              </div>
            ) : null}
          </CardBody>
        </Card>
      ) : null}

      {/* Personal experience for employee / viewer */}
      {personal ? (
        <div className="grid items-start gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader title={t("Your access")} description={t("BusinessHub derives this from your verified Jira account.")} icon={ShieldCheck} />
            <CardBody className="space-y-4">
              <div className="flex items-center gap-3">
                <Avatar name={viewer.displayName ?? state.settings.profile.name} size="lg" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{viewer.displayName ?? state.settings.profile.name}</p>
                  <p className="text-2xs text-muted">{state.settings.profile.email || t('Signed in through Jira')}</p>
                </div>
                <Badge tone="brand" dot className="ml-auto">{ROLE_LABELS[role]}</Badge>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <AccessRow label={t("Workspace overview")} granted />
                <AccessRow label={t("BusinessHub AI")} granted />
                <AccessRow label={t("Personal settings")} granted />
                <AccessRow label={t("Department records")} granted={false} />
              </div>
              <p className="rounded-lg border border-line bg-raised/60 p-3 text-2xs leading-4 text-muted">
                {t("Employee records are not linked to Atlassian accounts, so personal tasks and private HR or finance data are not disclosed. Ask a BusinessHub administrator if you need a department role.")}
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t("Workspace preferences")} description={t("Applies to this Jira session.")} icon={Megaphone} />
            <CardBody className="space-y-2">
              {([
                { id: 'light', label: t('Light'), icon: UserRound },
                { id: 'dark', label: t('Dark'), icon: Gauge },
                { id: 'system', label: t('System'), icon: Database },
              ] as const).map((option) => {
                const active = themeMode === option.id;
                const Icon = option.icon;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setThemeMode(option.id)}
                    aria-pressed={active}
                    className={
                      active
                        ? 'flex w-full items-center gap-2.5 rounded-lg border border-brand/35 bg-brand-soft/50 px-3 py-2 text-left'
                        : 'flex w-full items-center gap-2.5 rounded-lg border border-line px-3 py-2 text-left transition-colors hover:bg-raised'
                    }
                  >
                    <Icon size={14} className={active ? 'text-brand' : 'text-muted'} aria-hidden="true" />
                    <span className="flex-1 text-xs font-medium text-ink">{option.label}</span>
                    {active ? <CheckCircle2 size={14} className="text-brand" aria-hidden="true" /> : null}
                  </button>
                );
              })}
              <Button size="sm" variant="outline" fullWidth iconRight={ArrowRight} onClick={() => navigate('ai')}>
                {t("Open BusinessHub AI")}
              </Button>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {/* Activity, deadlines, signals */}
      {!personal ? (
        <div className="grid items-start gap-4 xl:grid-cols-3">
          <Card>
            <CardHeader
              title={t("Recent activity")}
              description={t("Every department, one audit trail.")}
              action={
                <Button size="xs" variant="ghost" iconRight={ArrowRight} onClick={() => navigate('operations')}>
                  {t("Feed")}
                </Button>
              }
            />
            <ActivityFeed activities={state.activities} limit={5} navigate={navigate} compact />
          </Card>

          <Card>
            <CardHeader title={t("Upcoming deadlines")} description={t("Next three weeks.")} icon={Clock} />
            <DeadlineList deadlines={deadlines} navigate={navigate} />
          </Card>

          <Card>
            <CardHeader
              title={t("Business signals")}
              description={t("Deterministic checks on records you can read.")}
              action={<Button size="xs" variant="ghost" iconRight={ArrowUpRight} onClick={() => navigate('ai')}>{t("Open AI")}</Button>}
            />
            <CardBody className="space-y-2.5">
              {insights.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title={t("No signals fired")}
                  description={t("Rule-based checks found nothing that needs attention in your visible records.")}
                  compact
                />
              ) : (
                insights.slice(0, 3).map((insight) => (
                  <InsightCard key={insight.id} insight={insight} navigate={navigate} compact />
                ))
              )}
              {insights.length > 0 ? (
                <Button variant="outline" size="sm" fullWidth iconRight={Sparkles} onClick={() => navigate('ai')}>
                  {t("Ask BusinessHub AI")}
                </Button>
              ) : null}
            </CardBody>
          </Card>
        </div>
      ) : null}

      <p className="pt-1 text-center text-2xs text-muted">
        {state.meta.dataSource === 'demo' ? t("Fictional demo data") : t("BusinessHub workspace")} {t("· Records shown depend on your role · App ID preserved")}
      </p>

      <CreateCampaignModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        navigate={navigate}
      />
    </div>
  );
}

function RiskRow({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'success' | 'warning' | 'danger';
}) {
  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-line bg-surface px-3 py-2">
      <span
        className={
          tone === 'danger'
            ? 'h-2 w-2 rounded-full bg-danger'
            : tone === 'warning'
              ? 'h-2 w-2 rounded-full bg-warning'
              : 'h-2 w-2 rounded-full bg-success'
        }
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 truncate text-xs text-muted">{label}</span>
      <span className="bh-tabular text-xs font-semibold text-ink">{value}</span>
    </div>
  );
}

function AccessRow({ label, granted }: { label: string; granted: boolean }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-2">
      {granted ? (
        <CheckCircle2 size={13} className="shrink-0 text-success" aria-hidden="true" />
      ) : (
        <CircleAlert size={13} className="shrink-0 text-muted" aria-hidden="true" />
      )}
      <span className={granted ? 'text-xs font-medium text-ink' : 'text-xs text-muted'}>{label}</span>
      <span className="ml-auto text-[10px] text-muted">{granted ? t("Allowed") : t("Restricted")}</span>
    </div>
  );
}
