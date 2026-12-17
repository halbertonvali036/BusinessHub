import type { Insight, WorkspaceState } from '../types';
import { activeCampaigns, openPipeline, overviewMetrics } from '../store/selectors';
import { t, tCount } from '../i18n';
import { formatCurrency, formatPercent } from '../utils/format';
import { isOverdue } from '../utils/cn';

/**
 * Rule-based insight engine for the Overview page.
 *
 * These are genuine calculations over the current role-filtered workspace state
 * (not random copy), but they are not AI. The AI page uses the server-side
 * analytics module, which applies the same deterministic rules to the caller's
 * own projection and is quoted by the Rovo agent.
 */
export function deriveInsights(state: WorkspaceState): Insight[] {
  const insights: Insight[] = [];
  const metrics = overviewMetrics(state);

  const pendingRequests = state.budgetRequests.filter((request) => request.status === 'pending');
  const pendingAmount = pendingRequests.reduce((total, request) => total + request.amount, 0);
  if (pendingRequests.length > 0) {
    const oldest = [...pendingRequests].sort(
      (a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime(),
    )[0];
    const waitingDays = Math.max(
      1,
      Math.round((Date.now() - new Date(oldest.submittedAt).getTime()) / 86_400_000),
    );
    insights.push({
      id: 'insight-approvals',
      severity: pendingRequests.length > 2 ? 'critical' : 'warning',
      title: tCount(pendingRequests.length, '{count} budget request awaits a decision', '{count} budget requests await a decision'),
      body: t('{amount} is held in the approval queue. Oldest request: {name} ({age}).', {
        amount: formatCurrency(pendingAmount), name: oldest.title, age: tCount(waitingDays, '{count} day', '{count} days'),
      }),
      departmentId: 'finance',
      metric: t('{amount} pending', { amount: formatCurrency(pendingAmount) }),
      recommendation: t('Review pending requests to unblock approved work.'),
      route: '#/finance',
    });
  }

  const blockedProjects = state.projects.filter((project) => project.status === 'blocked');
  if (blockedProjects.length > 0) {
    insights.push({
      id: 'insight-blocked',
      severity: 'critical',
      title: tCount(blockedProjects.length, '{count} project blocked', '{count} projects blocked'),
      body: t('Blocked records: {names}.', { names: blockedProjects.map((project) => project.name).join(', ') }),
      departmentId: 'operations',
      recommendation: t('Review project blockers with their owners.'),
      route: '#/operations',
    });
  }

  const overdueTasks = state.tasks.filter(
    (task) => task.status !== 'done' && task.dueDate && isOverdue(task.dueDate),
  );
  if (overdueTasks.length > 0) {
    insights.push({
      id: 'insight-overdue',
      severity: 'warning',
      title: tCount(overdueTasks.length, '{count} task overdue', '{count} tasks overdue'),
      body: t('Overdue records: {keys}.', { keys: overdueTasks.map((task) => task.key).join(', ') }),
      departmentId: 'operations',
      recommendation: t('Review workloads and confirm realistic due dates.'),
      route: '#/operations',
    });
  }

  const campaigns = activeCampaigns(state);
  const campaignSpend = campaigns.reduce((total, campaign) => total + campaign.spend, 0);
  const campaignBudget = campaigns.reduce((total, campaign) => total + campaign.budget, 0);
  if (campaignBudget > 0) {
    const utilization = Math.round((campaignSpend / campaignBudget) * 100);
    insights.push({
      id: 'insight-marketing',
      severity: utilization > 85 ? 'warning' : 'positive',
      title: t('Marketing budget utilisation: {percent}', { percent: formatPercent(utilization) }),
      body: t('Visible campaigns have spent {spent} of {budget}.', {
        spent: formatCurrency(campaignSpend), budget: formatCurrency(campaignBudget),
      }),
      departmentId: 'marketing',
      recommendation:
        utilization > 85
          ? t('Review campaigns with the highest budget utilisation.')
          : t('Monitor remaining budget against upcoming campaign costs.'),
      route: '#/marketing',
    });
  }

  const overBudget = state.departments.filter(
    (department) => department.budget > 0 && department.spent / department.budget > 0.85,
  );
  if (overBudget.length > 0) {
    insights.push({
      id: 'insight-department-budget',
      severity: 'warning',
      title: tCount(overBudget.length, '{count} department above 85% budget utilisation', '{count} departments above 85% budget utilisation'),
      body: t('Departments approaching their budget limits: {names}.', { names: overBudget.map((department) => department.name).join(', ') }),
      departmentId: 'finance',
      recommendation: t('Review discretionary expenses and outstanding commitments.'),
      route: '#/finance',
    });
  }

  const unassignedWorkflows = state.workflows.filter(
    (workflow) => workflow.status === 'hr-assignment',
  );
  if (unassignedWorkflows.length > 0) {
    insights.push({
      id: 'insight-hr',
      severity: 'neutral',
      title: tCount(unassignedWorkflows.length, '{count} approved campaign needs a delivery team', '{count} approved campaigns need a delivery team'),
      body: t('Approved workflows without a team: {names}.', { names: unassignedWorkflows.map((workflow) => workflow.name).join(', ') }),
      departmentId: 'hr',
      metric: 'Awaiting HR',
      recommendation: t('Assign available campaign staff to unlock delivery planning.'),
      route: '#/workflows',
    });
  }

  if (metrics.openLeads > 0) insights.push({
    id: 'insight-pipeline',
    severity: 'positive',
    title: t('Open pipeline value: {amount}', { amount: formatCurrency(openPipeline(state), { compact: true }) }),
    body: tCount(metrics.openLeads, '{count} open lead in the visible pipeline.', '{count} open leads in the visible pipeline.'),
    departmentId: 'sales',
    recommendation: t('Review upcoming close dates and next steps.'),
    route: '#/sales',
  });

  return insights;
}
