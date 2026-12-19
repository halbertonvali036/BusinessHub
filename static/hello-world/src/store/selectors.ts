import type {
  Campaign,
  Department,
  DepartmentId,
  Employee,
  Insight,
  Project,
  Task,
  WorkspaceState,
  Workflow,
  WorkflowStage,
} from '../types';
import { isOverdue, percent, sum } from '../utils/cn';

/** Pure selectors shared by pages. No React and no side effects. */

export const WORKFLOW_STAGES: Array<{
  id: WorkflowStage;
  label: string;
  owner: string;
  description: string;
}> = [
  {
    id: 'campaign-created',
    label: 'Campaign created',
    owner: 'Marketing',
    description: 'Brief, goal and budget envelope captured.',
  },
  {
    id: 'budget-review',
    label: 'Budget review',
    owner: 'Finance',
    description: 'Finance validates the request against the department envelope.',
  },
  {
    id: 'hr-assignment',
    label: 'Team assignment',
    owner: 'HR',
    description: 'People team assigns the delivery team and allocation.',
  },
  {
    id: 'ops-planning',
    label: 'Delivery planning',
    owner: 'Operations',
    description: 'Operations turns the plan into a project and Jira tasks.',
  },
  {
    id: 'in-flight',
    label: 'In flight',
    owner: 'Operations',
    description: 'Track tasks on the board and sync status for linked Jira issues.',
  },
  {
    id: 'completed',
    label: 'Completed',
    owner: 'All teams',
    description: 'Every task is done and the campaign is closed.',
  },
];

export function workflowStageIndex(stage: WorkflowStage): number {
  if (stage === 'rejected') return 1;
  const index = WORKFLOW_STAGES.findIndex((item) => item.id === stage);
  return index === -1 ? 0 : index;
}

export function workflowProgress(workflow: Workflow): number {
  if (workflow.status === 'rejected') return 100;
  return Math.round((workflowStageIndex(workflow.currentStage) / (WORKFLOW_STAGES.length - 1)) * 100);
}

export function getDepartment(state: WorkspaceState, id: DepartmentId): Department | undefined {
  return state.departments.find((department) => department.id === id);
}

export function getEmployee(state: WorkspaceState, id?: string): Employee | undefined {
  if (!id) return undefined;
  return state.employees.find((employee) => employee.id === id);
}

export function getWorkflow(state: WorkspaceState, id: string): Workflow | undefined {
  return state.workflows.find((workflow) => workflow.id === id);
}

export function getCampaign(state: WorkspaceState, id?: string): Campaign | undefined {
  if (!id) return undefined;
  return state.campaigns.find((campaign) => campaign.id === id);
}

export function getProject(state: WorkspaceState, id?: string): Project | undefined {
  if (!id) return undefined;
  return state.projects.find((project) => project.id === id);
}

export function tasksForProject(state: WorkspaceState, projectId: string): Task[] {
  return state.tasks.filter((task) => task.projectId === projectId);
}

export function activeCampaigns(state: WorkspaceState): Campaign[] {
  return state.campaigns.filter(
    (campaign) => campaign.status === 'active' || campaign.status === 'approved',
  );
}

export function openPipeline(state: WorkspaceState): number {
  return sum(
    state.leads
      .filter((lead) => lead.stage !== 'won' && lead.stage !== 'lost')
      .map((lead) => lead.value),
  );
}

function periods(count: number, locale: string) {
  const now = new Date();
  return Array.from({ length: count }, (_, index) => {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - count + 1 + index, 1));
    return { key: month.toISOString().slice(0, 7), label: month.toLocaleDateString(locale, { month: 'short', timeZone: 'UTC' }) };
  });
}

/** Report from visible, posted ledger entries only. Sum cents before converting for display. */
export function financialSeries(state: WorkspaceState, locale = 'en-US') {
  return periods(12, locale).map(({ key, label }) => {
    const rows = state.transactions.filter((row) => row.status === 'posted' && row.date.startsWith(key));
    return {
      month: label,
      revenue: sum(rows.filter((row) => row.type === 'revenue').map((row) => Math.round(row.amount * 100))) / 100,
      expenses: sum(rows.filter((row) => row.type === 'expense').map((row) => Math.round(row.amount * 100))) / 100,
    };
  });
}

export function salesSeries(state: WorkspaceState, locale = 'en-US') {
  return periods(6, locale).map(({ key, label }) => ({
    week: label,
    pipeline: sum(state.leads.filter((lead) => lead.createdAt.startsWith(key))
      .map((lead) => Math.round(lead.value * 100))) / 100,
    won: sum(state.deals.filter((deal) => deal.stage === 'won' && deal.closeDate.startsWith(key))
      .map((deal) => Math.round(deal.value * 100))) / 100,
  }));
}

export function overviewMetrics(state: WorkspaceState) {
  const finance = financialSeries(state);
  const revenueTtm = sum(finance.map((point) => point.revenue));
  const previousSix = sum(finance.slice(0, 6).map((point) => point.revenue));
  const latestSix = sum(finance.slice(6).map((point) => point.revenue));
  const revenueGrowth = previousSix > 0 ? ((latestSix - previousSix) / previousSix) * 100 : 0;

  const totalBudget = sum(state.departments.map((department) => department.budget));
  const totalSpent = sum(state.departments.map((department) => Math.round(committedBudget(state, department.id) * 100))) / 100;
  const pending = state.budgetRequests.filter((request) => request.status === 'pending');
  const activeProjects = state.projects.filter((project) => project.status === 'active');

  return {
    employees: state.employees.length,
    onboarding: state.employees.filter((employee) => employee.status === 'onboarding').length,
    activeCampaigns: state.campaigns.filter((campaign) => campaign.status === 'active').length,
    revenueTtm,
    revenueGrowth,
    totalBudget,
    totalSpent,
    budgetUtilization: percent(totalSpent, totalBudget),
    pendingApprovals: pending.length,
    pendingAmount: sum(pending.map((request) => request.amount)),
    activeProjects: activeProjects.length,
    blockedProjects: state.projects.filter((project) => project.status === 'blocked').length,
    openPipeline: openPipeline(state),
    openLeads: state.leads.filter((lead) => lead.stage !== 'won' && lead.stage !== 'lost').length,
    overdueTasks: state.tasks.filter(
      (task) => task.status !== 'done' && isOverdue(task.dueDate),
    ).length,
  };
}

export type Deadline = {
  id: string;
  title: string;
  subtitle: string;
  date: string;
  route: string;
  kind: 'task' | 'project' | 'campaign';
  priority: 'low' | 'medium' | 'high' | 'urgent';
};

export function upcomingDeadlines(state: WorkspaceState, limit = 6): Deadline[] {
  const now = Date.now();
  const horizon = now + 21 * 86_400_000;
  const deadlines: Deadline[] = [];

  state.tasks
    .filter((task) => task.status !== 'done')
    .forEach((task) => {
      const due = new Date(task.dueDate).getTime();
      if (Number.isNaN(due) || due > horizon) return;
      const project = getProject(state, task.projectId);
      deadlines.push({
        id: task.id,
        title: task.title,
        subtitle: `${task.key} · ${project?.name ?? 'Operations'}`,
        date: task.dueDate,
        route: '#/operations',
        kind: 'task',
        priority: task.priority,
      });
    });

  state.projects
    .filter((project) => project.status !== 'completed')
    .forEach((project) => {
      const due = new Date(project.dueDate).getTime();
      if (Number.isNaN(due) || due > horizon) return;
      deadlines.push({
        id: project.id,
        title: project.name,
        subtitle: `Project ${project.id} · ${project.progress}% complete`,
        date: project.dueDate,
        route: '#/operations',
        kind: 'project',
        priority: project.status === 'blocked' ? 'urgent' : 'medium',
      });
    });

  state.campaigns
    .filter((campaign) => campaign.status === 'active')
    .forEach((campaign) => {
      const due = new Date(campaign.endDate).getTime();
      if (Number.isNaN(due) || due > horizon) return;
      deadlines.push({
        id: campaign.id,
        title: campaign.name,
        subtitle: `Campaign ends · ${campaign.channel}`,
        date: campaign.endDate,
        route: '#/marketing',
        kind: 'campaign',
        priority: 'low',
      });
    });

  return deadlines.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()).slice(0, limit);
}

export function pipelineStages(state: WorkspaceState) {
  const stages = ['new', 'qualified', 'proposal', 'negotiation', 'won'] as const;
  return stages.map((stage) => {
    const leads = state.leads.filter((lead) => lead.stage === stage);
    return {
      stage,
      leads,
      value: sum(leads.map((lead) => lead.value)),
      count: leads.length,
    };
  });
}

export function salesMetrics(state: WorkspaceState) {
  const openDeals = state.deals.filter((deal) => deal.stage !== 'won' && deal.stage !== 'lost');
  const weighted = sum(openDeals.map((deal) => (deal.value * deal.probability) / 100));
  const won = state.deals.filter((deal) => deal.stage === 'won');
  const wonValue = sum(won.map((deal) => deal.value));
  const customers = state.customers.filter((customer) => customer.health !== 'churned');
  const arr = sum(customers.map((customer) => customer.arr));
  const atRisk = state.customers.filter((customer) => customer.health === 'at-risk');

  return {
    openDeals: openDeals.length,
    weightedPipeline: weighted,
    wonValue,
    arr,
    atRisk: atRisk.length,
    averageDeal: openDeals.length > 0 ? weighted / openDeals.length : 0,
  };
}

export function financeMetrics(state: WorkspaceState) {
  const posted = state.transactions.filter((transaction) => transaction.status === 'posted');
  const revenueCents = sum(posted.filter((item) => item.type === 'revenue').map((item) => Math.round(item.amount * 100)));
  const expenseCents = sum(posted.filter((item) => item.type === 'expense').map((item) => Math.round(item.amount * 100)));
  const revenue = revenueCents / 100;
  const expenses = expenseCents / 100;
  const pendingTransactions = state.transactions.filter((item) => item.status === 'pending');
  const totalBudget = sum(state.departments.map((department) => department.budget));
  const totalSpent = sum(state.departments.map((department) => Math.round(committedBudget(state, department.id) * 100))) / 100;

  return {
    revenue,
    expenses,
    margin: (revenueCents - expenseCents) / 100,
    marginPercent: revenue > 0 ? ((revenue - expenses) / revenue) * 100 : 0,
    pendingTransactions: pendingTransactions.length,
    pendingTransactionValue: sum(pendingTransactions.map((item) => item.amount)),
    totalBudget,
    totalSpent,
    utilization: percent(totalSpent, totalBudget),
  };
}

/**
 * True when the caller's role projection withheld this campaign's money.
 *
 * HR, Operations, Employee and Viewer receive campaigns with `budget`, `spend`
 * and `revenue` replaced by zero, so screens must ask this question rather than
 * compare an amount against zero: an approved $18,000 budget would otherwise be
 * published to those roles as "$0 budget".
 */
export function campaignBudgetRestricted(campaign?: Campaign): boolean {
  return campaign?.budgetRestricted === true;
}

export function campaignRoi(campaign: Campaign): number {
  if (campaign.spend <= 0) return 0;
  return Math.round(((campaign.revenue - campaign.spend) / campaign.spend) * 100);
}

export function departmentUtilization(state: WorkspaceState) {
  return state.departments.map((department) => {
    const committed = committedBudget(state, department.id);
    return { ...department, committed, utilization: percent(committed, department.budget),
      remaining: (Math.round(department.budget * 100) - Math.round(committed * 100)) / 100 };
  });
}

/**
 * People who can own a new campaign: active members of Marketing. The resolver
 * applies the same rule, and keeping it in one selector means the form and the
 * server cannot drift apart.
 */
export function eligibleCampaignOwners(state: WorkspaceState) {
  return state.employees.filter(
    (employee) => employee.departmentId === 'marketing' && employee.status === 'active',
  );
}

export function committedBudget(state: WorkspaceState, id: DepartmentId) {
  const spent = Math.round((getDepartment(state, id)?.spent ?? 0) * 100);
  const reservations = state.budgetRequests.filter((request) =>
    request.departmentId === id && request.kind === 'campaign' && request.status === 'approved');
  const pending = state.transactions.filter((item) => item.type === 'expense' && item.status === 'pending' &&
    item.departmentId === id && !state.budgetRequests.some((request) => request.id === item.reference && request.kind === 'expense'));
  return (spent + sum([...reservations, ...pending].map((item) => Math.round(item.amount * 100)))) / 100;
}

/** Re-exported for convenience so pages can show AI insights without extra imports. */
export type { Insight };
