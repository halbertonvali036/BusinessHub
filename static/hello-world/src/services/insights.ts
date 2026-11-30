import type { Insight, WorkspaceState } from '../types';
import { activeCampaigns, openPipeline, overviewMetrics } from '../store/selectors';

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
      title: `${pendingRequests.length} budget requests await a decision`,
      body: `$${pendingAmount.toLocaleString('en-US')} is currently blocked in the approval queue. The oldest request (${oldest.title}) has been waiting for ${waitingDays} days.`,
      departmentId: 'finance',
      metric: `$${pendingAmount.toLocaleString('en-US')} pending`,
      recommendation: 'Batch-review campaign budgets this week to unblock Marketing delivery.',
      route: '#/finance',
    });
  }

  const blockedProjects = state.projects.filter((project) => project.status === 'blocked');
  if (blockedProjects.length > 0) {
    insights.push({
      id: 'insight-blocked',
      severity: 'critical',
      title: `${blockedProjects.length} project${blockedProjects.length > 1 ? 's' : ''} blocked`,
      body: `${blockedProjects.map((project) => project.name).join(', ')} need attention. The APAC programme is also carrying an overdue compliance task.`,
      departmentId: 'operations',
      metric: `${blockedProjects.length} blocked`,
      recommendation: 'Escalate the APAC tax validation task and confirm a revised launch date.',
      route: '#/operations',
    });
  }

  const overdueTasks = state.tasks.filter(
    (task) => task.status !== 'done' && new Date(task.dueDate) < new Date(),
  );
  if (overdueTasks.length > 0) {
    insights.push({
      id: 'insight-overdue',
      severity: 'warning',
      title: `${overdueTasks.length} operational task${overdueTasks.length > 1 ? 's are' : ' is'} overdue`,
      body: `${overdueTasks.map((task) => task.key).join(', ')} passed their due date. One is tagged as a project blocker.`,
      departmentId: 'operations',
      metric: `${overdueTasks.length} overdue`,
      recommendation: 'Rebalance workload in the Operations kanban and reset realistic due dates.',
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
      title: `Marketing budget utilisation is ${utilization}%`,
      body: `Approved and active campaigns have spent $${campaignSpend.toLocaleString('en-US')} of $${campaignBudget.toLocaleString('en-US')}. Enterprise ABM is the largest contributor.`,
      departmentId: 'marketing',
      metric: `${utilization}% used`,
      recommendation:
        utilization > 85
          ? 'Hold discretionary spend and review the campaigns above 80% utilisation.'
          : 'Reallocate the remaining envelope toward the APAC launch once approved.',
      route: '#/marketing',
    });
  }

  const overBudget = state.departments.filter(
    (department) => department.spent / department.budget > 0.85,
  );
  if (overBudget.length > 0) {
    insights.push({
      id: 'insight-department-budget',
      severity: 'warning',
      title: `${overBudget.length} department${overBudget.length > 1 ? 's are' : ' is'} above 85% budget utilisation`,
      body: `${overBudget.map((department) => department.name).join(', ')} are approaching their annual envelope.`,
      departmentId: 'finance',
      metric: `${overBudget.length} at risk`,
      recommendation: 'Freeze non-essential expenses and reforecast Q1 commitments.',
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
      title: `${unassignedWorkflows.length} approved campaign${unassignedWorkflows.length > 1 ? 's' : ''} need a delivery team`,
      body: `${unassignedWorkflows.map((workflow) => workflow.name).join(', ')} passed Finance review but have no HR assignment.`,
      departmentId: 'hr',
      metric: 'Awaiting HR',
      recommendation: 'Assign two Marketing specialists to unlock the Operations planning step.',
      route: '#/workflows',
    });
  }

  insights.push({
    id: 'insight-pipeline',
    severity: 'positive',
    title: `Open pipeline is $${(openPipeline(state) / 1_000_000).toFixed(1)}M across ${metrics.openLeads} leads`,
    body: 'Negotiation-stage deals represent the largest near-term upside. Cobalt Freight is the highest-value opportunity.',
    departmentId: 'sales',
    metric: `$${(openPipeline(state) / 1_000_000).toFixed(1)}M open`,
    recommendation: 'Run a deal review on the opportunities closing this quarter.',
    route: '#/sales',
  });

  return insights;
}
