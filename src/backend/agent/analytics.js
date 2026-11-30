/**
 * BusinessHub analytics engine.
 *
 * This module is deliberately deterministic and dependency-free. It turns the
 * workspace records that the caller is already allowed to see into a compact
 * "facts" document, a list of detected risks and a list of rule-based
 * recommendations.
 *
 * Why this exists:
 *  - A language model must never invent business figures. The Rovo agent
 *    receives these numbers from the database and is instructed to quote them
 *    verbatim instead of calculating anything itself.
 *  - The same document powers the in-app AI page, so the page can show real
 *    analysis even when Rovo chat is unavailable.
 *
 * Input is always the *projected* workspace produced by `present()` in
 * ../access.js. That projection already removes records the caller's role may
 * not read and zeroes monetary fields for roles without financial access.
 * Because of those zeroes this module never sums money fields unless the role
 * genuinely has access, otherwise it would report "0 budget" as a fact.
 */

const DAY = 86_400_000;

/**
 * Human-readable names for the workflow stages stored in the database. The
 * analysis and the Rovo agent quote these labels so a stage id such as
 * `hr-assignment` is never presented as a raw database value.
 */
const STAGE_LABELS = {
  'campaign-created': 'Campaign created',
  'budget-review': 'Budget review',
  'hr-assignment': 'HR assignment',
  'ops-planning': 'Operations planning',
  'in-flight': 'In flight',
  completed: 'Completed',
  rejected: 'Rejected',
};

/** Roles that may read each domain, mirroring the projections in access.js. */
export function capabilities(role) {
  return {
    finance: ['admin', 'finance'].includes(role),
    marketing: ['admin', 'marketing'].includes(role),
    sales: ['admin', 'sales'].includes(role),
    operations: ['admin', 'operations'].includes(role),
    people: ['admin', 'hr'].includes(role),
    workflow: ['admin', 'hr', 'finance', 'marketing', 'operations'].includes(role),
    // Operations and Marketing see full task detail; the other workflow roles
    // see workflow-linked tasks with the description removed.
    delivery: ['admin', 'operations', 'marketing'].includes(role),
  };
}

const round = (value) => Math.round(value * 100) / 100;
const percent = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
const day = (value) => new Date(value).toISOString().slice(0, 10);
const daysBetween = (later, earlier) => Math.floor((later - earlier) / DAY);
const money = (value) => `$${round(value).toLocaleString('en-US')}`;
const countBy = (items, pick) => items.reduce((result, item) => {
  const key = pick(item);
  result[key] = (result[key] ?? 0) + 1;
  return result;
}, {});

/**
 * Build the analysis document.
 *
 * @param {object} input
 * @param {object} input.workspace projected workspace (already role-filtered)
 * @param {string} input.role      caller's BusinessHub role
 * @param {number} input.revision  revision the facts were read at
 * @param {number} [input.now]     epoch milliseconds, injectable for tests
 */
export function buildAnalysis({ workspace, role, revision, now = Date.now() }) {
  const can = capabilities(role);
  const today = day(now);
  const facts = {};
  const risks = [];
  const recommendations = [];
  const restricted = [];

  const employees = workspace.employees ?? [];
  const campaigns = workspace.campaigns ?? [];
  const workflows = workspace.workflows ?? [];
  const projects = workspace.projects ?? [];
  const tasks = workspace.tasks ?? [];
  const departments = workspace.departments ?? [];
  const budgetRequests = workspace.budgetRequests ?? [];
  const transactions = workspace.transactions ?? [];
  const leads = workspace.leads ?? [];
  const deals = workspace.deals ?? [];
  const customers = workspace.customers ?? [];
  const vacancies = workspace.vacancies ?? [];
  const leaveRequests = workspace.leaveRequests ?? [];

  /* ---------------------------------------------------------------------- *
   * Organisation: names and structure are visible to every member.
   * ---------------------------------------------------------------------- */
  facts.organisation = {
    departments: departments.map(({ id, name }) => ({ id, name })),
    employees: employees.length,
    records: {
      campaigns: campaigns.length,
      workflows: workflows.length,
      projects: projects.length,
      tasks: tasks.length,
    },
  };

  /* ---------------------------------------------------------------------- *
   * Finance: department envelopes, approvals, transactions.
   * Only admin and finance receive real monetary values.
   * ---------------------------------------------------------------------- */
  if (can.finance) {
    const envelopes = departments.map((department) => ({
      id: department.id,
      name: department.name,
      budget: round(department.budget),
      spent: round(department.spent),
      remaining: round(department.budget - department.spent),
      utilisationPct: percent(department.spent, department.budget),
      overBudget: department.spent > department.budget,
    })).sort((a, b) => b.utilisationPct - a.utilisationPct);

    const pending = budgetRequests.filter((request) => request.status === 'pending');
    const pendingCampaigns = pending.filter((request) => request.kind === 'campaign');
    const posted = transactions.filter((item) => item.status === 'posted');
    const expenses = posted.filter((item) => item.type === 'expense');
    const revenue = posted.filter((item) => item.type === 'revenue');

    facts.finance = {
      envelopes,
      totals: {
        budget: round(departments.reduce((total, item) => total + item.budget, 0)),
        spent: round(departments.reduce((total, item) => total + item.spent, 0)),
        pendingApprovalValue: round(pending.reduce((total, item) => total + item.amount, 0)),
        postedExpenses: round(expenses.reduce((total, item) => total + item.amount, 0)),
        postedRevenue: round(revenue.reduce((total, item) => total + item.amount, 0)),
      },
      approvals: {
        pending: pending.length,
        campaignRequests: pendingCampaigns.length,
        expenseRequests: pending.length - pendingCampaigns.length,
        oldestPendingDays: pending.length === 0 ? 0 : Math.max(...pending.map((request) =>
          Math.max(0, daysBetween(now, Date.parse(request.submittedAt))))),
      },
      transactions: {
        posted: posted.length,
        pending: transactions.length - posted.length,
        pendingValue: round(transactions.filter((item) => item.status === 'pending')
          .reduce((total, item) => total + item.amount, 0)),
      },
    };

    const over = envelopes.filter((item) => item.overBudget);
    if (over.length > 0) {
      risks.push({
        id: 'budget-overrun',
        severity: 'critical',
        title: `${over.length} department${over.length === 1 ? '' : 's'} over budget`,
        detail: over.map((item) => `${item.name} has spent ${money(item.spent)} of ${money(item.budget)}`).join('; '),
        source: 'Department budgets',
      });
      recommendations.push({
        id: 'freeze-overspend',
        priority: 'high',
        action: 'Freeze discretionary spend in the departments that exceeded their envelope and reforecast the quarter.',
        rationale: `Recorded overspend: ${over.map((item) => item.name).join(', ')}.`,
        owner: 'finance',
      });
    }

    const nearLimit = envelopes.filter((item) => !item.overBudget && item.utilisationPct >= 90);
    if (nearLimit.length > 0) {
      risks.push({
        id: 'budget-near-limit',
        severity: 'warning',
        title: `${nearLimit.length} department${nearLimit.length === 1 ? ' is' : 's are'} at 90% or more of budget`,
        detail: nearLimit.map((item) => `${item.name} at ${item.utilisationPct}%`).join('; '),
        source: 'Department budgets',
      });
    }

    if (facts.finance.approvals.pending > 0) {
      risks.push({
        id: 'approval-backlog',
        severity: facts.finance.approvals.pending > 2 ? 'critical' : 'warning',
        title: `${facts.finance.approvals.pending} budget request${facts.finance.approvals.pending === 1 ? '' : 's'} awaiting a decision`,
        detail: `${money(facts.finance.totals.pendingApprovalValue)} is blocked; the oldest request has waited ${facts.finance.approvals.oldestPendingDays} day(s).`,
        source: 'Budget requests',
      });
      recommendations.push({
        id: 'clear-approvals',
        priority: 'high',
        action: 'Review the pending budget queue this week so approved work can start.',
        rationale: `${facts.finance.approvals.pending} request(s) worth ${money(facts.finance.totals.pendingApprovalValue)} are undecided.`,
        owner: 'finance',
      });
    }
  } else {
    restricted.push('Department budgets, approvals and expense transactions');
  }

  /* ---------------------------------------------------------------------- *
   * Marketing: campaign delivery and return on spend.
   * ---------------------------------------------------------------------- */
  if (can.marketing || can.finance) {
    const measured = campaigns
      .filter((campaign) => ['active', 'paused', 'completed'].includes(campaign.status))
      .map((campaign) => ({
        id: campaign.id,
        name: campaign.name,
        channel: campaign.channel,
        status: campaign.status,
        budget: round(campaign.budget),
        spend: round(campaign.spend),
        revenue: round(campaign.revenue),
        roiPct: campaign.spend > 0 ? Math.round(((campaign.revenue - campaign.spend) / campaign.spend) * 100) : null,
        budgetUsedPct: percent(campaign.spend, campaign.budget),
      }));

    facts.marketing = {
      byStatus: countBy(campaigns, (campaign) => campaign.status),
      byChannel: countBy(campaigns, (campaign) => campaign.channel),
      liveCampaigns: measured.length,
      spend: round(measured.reduce((total, item) => total + item.spend, 0)),
      revenue: round(measured.reduce((total, item) => total + item.revenue, 0)),
      campaigns: measured.sort((a, b) => (b.roiPct ?? -1e9) - (a.roiPct ?? -1e9)),
    };

    const exhausted = measured.filter((item) => item.budgetUsedPct >= 90);
    if (exhausted.length > 0) {
      risks.push({
        id: 'campaign-budget-exhausted',
        severity: 'warning',
        title: `${exhausted.length} live campaign${exhausted.length === 1 ? ' has' : 's have'} used 90% or more of budget`,
        detail: exhausted.map((item) => `${item.name} at ${item.budgetUsedPct}%`).join('; '),
        source: 'Campaign budgets',
      });
    }

    const negative = measured.filter((item) => item.roiPct !== null && item.roiPct < 0);
    if (negative.length > 0) {
      risks.push({
        id: 'campaign-negative-roi',
        severity: 'warning',
        title: `${negative.length} campaign${negative.length === 1 ? '' : 's'} below break-even`,
        detail: negative.map((item) => `${item.name} at ${item.roiPct}% ROI`).join('; '),
        source: 'Campaign performance',
      });
      recommendations.push({
        id: 'rebalance-campaign-spend',
        priority: 'medium',
        action: 'Move budget from the campaigns below break-even into the strongest measured channel.',
        rationale: `Negative recorded ROI: ${negative.map((item) => item.name).join(', ')}.`,
        owner: 'marketing',
      });
    }
  } else {
    restricted.push('Campaign budgets and performance');
  }

  /* ---------------------------------------------------------------------- *
   * Sales: pipeline, forecast and customer health.
   * ---------------------------------------------------------------------- */
  if (can.sales) {
    const openDeals = deals.filter((deal) => !['won', 'lost'].includes(deal.stage));
    const overdueDeals = openDeals.filter((deal) => deal.closeDate < today);
    const pipeline = round(openDeals.reduce((total, deal) => total + deal.value, 0));
    facts.sales = {
      leads: { total: leads.length, byStage: countBy(leads, (lead) => lead.stage) },
      openDeals: openDeals.length,
      pipeline,
      weightedPipeline: round(openDeals.reduce((total, deal) => total + (deal.value * deal.probability) / 100, 0)),
      dealsByStage: countBy(openDeals, (deal) => deal.stage),
      overdueDeals: overdueDeals.length,
      customers: {
        total: customers.length,
        byHealth: countBy(customers, (customer) => customer.health),
        arr: round(customers.reduce((total, customer) => total + customer.arr, 0)),
      },
    };

    if (overdueDeals.length > 0) {
      risks.push({
        id: 'stale-deals',
        severity: 'warning',
        title: `${overdueDeals.length} open deal${overdueDeals.length === 1 ? '' : 's'} passed the forecast close date`,
        detail: overdueDeals.map((deal) => `${deal.name} (${money(deal.value)}, ${deal.stage})`).join('; '),
        source: 'Deals',
      });
      recommendations.push({
        id: 'deal-review',
        priority: 'medium',
        action: 'Run a deal review on the opportunities that missed their forecast close date.',
        rationale: `${overdueDeals.length} open deal(s) are past the recorded close date.`,
        owner: 'sales',
      });
    }

    const atRisk = customers.filter((customer) => customer.health === 'at-risk');
    if (atRisk.length > 0) {
      risks.push({
        id: 'customer-risk',
        severity: 'warning',
        title: `${atRisk.length} customer account${atRisk.length === 1 ? '' : 's'} flagged at risk`,
        detail: `${atRisk.map((customer) => customer.name).join(', ')} (${money(atRisk.reduce((total, customer) => total + customer.arr, 0))} ARR).`,
        source: 'Customers',
      });
    }
  } else {
    restricted.push('Sales pipeline and customer records');
  }

  /* ---------------------------------------------------------------------- *
   * Delivery: projects, tasks and Jira linkage.
   * ---------------------------------------------------------------------- */
  const openTasks = tasks.filter((task) => task.status !== 'done');
  const overdueTasks = openTasks.filter((task) => task.dueDate < today)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const dueSoon = openTasks.filter((task) => task.dueDate >= today &&
    Date.parse(task.dueDate) - Date.parse(today) <= 7 * DAY);
  const blockedProjects = projects.filter((project) => project.status === 'blocked');
  const delayedProjects = projects.filter((project) =>
    project.status !== 'completed' && project.dueDate < today);
  if (delayedProjects.length) {
    risks.push({
      id: 'delayed-projects', severity: 'warning',
      title: `${delayedProjects.length} project(s) past their due date`,
      detail: delayedProjects.map((project) => `${project.key} due ${project.dueDate}`).join('; '),
      source: 'Projects',
    });
  }
  const unassignedTasks = openTasks.filter((task) => !task.assigneeId);
  const linkedTasks = tasks.filter((task) => task.jiraState === 'linked');
  const pendingJira = tasks.filter((task) => task.jiraState === 'pending');

  facts.delivery = {
    projects: {
      total: projects.length,
      byStatus: countBy(projects, (project) => project.status),
      blocked: blockedProjects.map((project) => ({
        id: project.id, key: project.key, name: project.name, dueDate: project.dueDate,
      })),
    },
    tasks: {
      total: tasks.length,
      open: openTasks.length,
      byStatus: countBy(tasks, (task) => task.status),
      overdue: overdueTasks.length,
      dueWithin7Days: dueSoon.length,
      unassigned: unassignedTasks.length,
      jiraLinked: linkedTasks.length,
      jiraPending: pendingJira.length,
    },
    overdueTasks: overdueTasks.slice(0, 20).map((task) => ({
      id: task.id,
      key: task.key,
      title: task.title,
      dueDate: task.dueDate,
      daysOverdue: Math.max(1, daysBetween(now, Date.parse(task.dueDate))),
      assigneeId: task.assigneeId ?? null,
      projectId: task.projectId,
    })),
  };

  if (overdueTasks.length > 0) {
    risks.push({
      id: 'overdue-tasks',
      severity: overdueTasks.length > 3 ? 'critical' : 'warning',
      title: `${overdueTasks.length} task${overdueTasks.length === 1 ? ' is' : 's are'} overdue`,
      detail: overdueTasks.slice(0, 8).map((task) => `${task.key} (${task.title}) due ${task.dueDate}`).join('; '),
      source: 'Tasks',
    });
    recommendations.push({
      id: 'recover-overdue',
      priority: 'high',
      action: 'Re-plan or reassign the overdue tasks and reset realistic due dates with the delivery team.',
      rationale: `${overdueTasks.length} open task(s) are past their recorded due date.`,
      owner: 'operations',
    });
  }

  if (blockedProjects.length > 0) {
    risks.push({
      id: 'blocked-projects',
      severity: 'critical',
      title: `${blockedProjects.length} project${blockedProjects.length === 1 ? ' is' : 's are'} blocked`,
      detail: blockedProjects.map((project) => `${project.key} ${project.name}`).join('; '),
      source: 'Projects',
    });
  }

  if (pendingJira.length > 0) {
    risks.push({
      id: 'jira-unconfirmed',
      severity: 'warning',
      title: `${pendingJira.length} Jira issue creation${pendingJira.length === 1 ? ' has' : 's have'} no confirmed result`,
      detail: 'These tasks need "Find created issue" in Operations before another create is attempted.',
      source: 'Jira integration',
    });
  }

  /* ---------------------------------------------------------------------- *
   * Cross-department workflows: stage distribution, stalls and consistency.
   * ---------------------------------------------------------------------- */
  if (can.workflow) {
    const active = workflows.filter((workflow) => !['completed', 'rejected'].includes(workflow.status));
    const stalled = active.filter((workflow) => daysBetween(now, Date.parse(workflow.updatedAt)) >= 14);
    const stageDays = active.map((workflow) => ({
      id: workflow.id,
      code: workflow.code,
      name: workflow.name,
      status: workflow.status,
      currentStage: workflow.currentStage,
      daysInStage: Math.max(0, daysBetween(now, Date.parse(workflow.updatedAt))),
    })).sort((a, b) => b.daysInStage - a.daysInStage);

    // Group the same active workflows by their current stage. This answers
    // "where is work waiting?" without any estimate: every number below is the
    // recorded `updatedAt` of a workflow the caller is allowed to read.
    const stageGroups = stageDays.reduce((groups, item) => {
      (groups[item.currentStage] ??= []).push(item);
      return groups;
    }, {});
    const bottlenecks = Object.entries(stageGroups).map(([stage, items]) => ({
      stage,
      stageLabel: STAGE_LABELS[stage] ?? stage,
      active: items.length,
      averageDaysInStage: round(items.reduce((sum, item) => sum + item.daysInStage, 0) / items.length),
      longestDaysInStage: Math.max(...items.map((item) => item.daysInStage)),
      workflows: items.slice(0, 3).map((item) => item.code),
    })).sort((a, b) => b.averageDaysInStage - a.averageDaysInStage
      || a.stage.localeCompare(b.stage));

    // Consistency checks between the campaign, workflow and delivery project.
    const inconsistencies = [];
    for (const workflow of workflows) {
      const campaign = campaigns.find((item) => item.id === workflow.campaignId);
      const project = projects.find((item) => item.workflowId === workflow.id);
      if (workflow.status === 'in-flight' && !project) {
        inconsistencies.push(`${workflow.code} is in flight without a delivery project`);
      }
      if (workflow.status === 'completed' && project && project.status !== 'completed') {
        inconsistencies.push(`${workflow.code} is complete but project ${project.key} is ${project.status}`);
      }
      if (campaign && workflow.status === 'in-flight' && !['active', 'paused'].includes(campaign.status)) {
        inconsistencies.push(`${workflow.code} is in flight but campaign ${campaign.name} is ${campaign.status}`);
      }
    }

    facts.workflows = {
      total: workflows.length,
      byStatus: countBy(workflows, (workflow) => workflow.status),
      byStage: countBy(workflows, (workflow) => workflow.currentStage),
      active: active.length,
      stalled: stalled.length,
      longestInStage: stageDays.slice(0, 5),
      bottlenecks,
      inconsistencies,
    };

    const worstStage = bottlenecks[0];
    if (worstStage && worstStage.averageDaysInStage >= 7) {
      recommendations.push({
        id: 'relieve-bottleneck',
        priority: worstStage.averageDaysInStage >= 14 ? 'high' : 'medium',
        action: `Review the ${worstStage.stageLabel} stage, where active workflows wait the longest on average, and agree the next hand-off date with the owning department.`,
        rationale: `${worstStage.active} active workflow(s) average ${worstStage.averageDaysInStage} day(s) in ${worstStage.stageLabel}; the longest is ${worstStage.workflows[0]}.`,
        owner: 'operations',
      });
    }

    if (stalled.length > 0) {
      risks.push({
        id: 'stalled-workflows',
        severity: 'warning',
        title: `${stalled.length} active workflow${stalled.length === 1 ? ' has' : 's have'} not moved for 14 days`,
        detail: stalled.map((workflow) => `${workflow.code} at ${workflow.currentStage}`).join('; '),
        source: 'Workflows',
      });
      recommendations.push({
        id: 'unstall-workflows',
        priority: 'medium',
        action: 'Contact the department that owns each stalled stage and agree the next hand-off date.',
        rationale: `${stalled.length} workflow(s) have had no recorded stage change for 14 days or more.`,
        owner: 'operations',
      });
    }

    const awaitingHr = workflows.filter((workflow) => workflow.status === 'hr-assignment');
    if (awaitingHr.length > 0) {
      risks.push({
        id: 'awaiting-hr',
        severity: 'warning',
        title: `${awaitingHr.length} approved campaign${awaitingHr.length === 1 ? ' needs' : 's need'} a delivery team`,
        detail: awaitingHr.map((workflow) => workflow.name).join('; '),
        source: 'Workflows',
      });
      recommendations.push({
        id: 'staff-workflows',
        priority: 'high',
        action: 'Assign an eligible delivery team so Operations can start planning.',
        rationale: `${awaitingHr.length} workflow(s) are waiting at the HR assignment stage.`,
        owner: 'hr',
      });
    }

    if (inconsistencies.length > 0) {
      risks.push({
        id: 'workflow-inconsistency',
        severity: 'warning',
        title: `${inconsistencies.length} cross-department record mismatch${inconsistencies.length === 1 ? '' : 'es'}`,
        detail: inconsistencies.slice(0, 5).join('; '),
        source: 'Workflows',
      });
    }
  } else {
    restricted.push('Cross-department workflows');
  }

  /* ---------------------------------------------------------------------- *
   * People and workload.
   * ---------------------------------------------------------------------- */
  if (employees.length > 0) {
    const load = employees.map((employee) => {
      const assigned = openTasks.filter((task) => task.assigneeId === employee.id);
      return {
        id: employee.id,
        name: employee.name,
        departmentId: employee.departmentId,
        status: employee.status,
        openTasks: assigned.length,
        overdueTasks: assigned.filter((task) => task.dueDate < today).length,
        // Utilisation is only meaningful for HR/admin: other roles receive 0.
        utilisation: can.people ? employee.utilization : null,
      };
    }).sort((a, b) => b.openTasks - a.openTasks);

    const overloaded = load.filter((item) => item.openTasks >= 5);
    facts.people = {
      total: employees.length,
      byDepartment: countBy(employees, (employee) => employee.departmentId),
      workload: load.slice(0, 12),
      overloaded: overloaded.map((item) => ({ id: item.id, name: item.name, openTasks: item.openTasks })),
      unassignedTasks: unassignedTasks.length,
      departments: departments.map((department) => {
        const members = load.filter((person) => person.departmentId === department.id);
        const openTasks = members.reduce((sum, person) => sum + person.openTasks, 0);
        return {
          id: department.id, name: department.name, employees: members.length,
          openTasks, overloaded: members.length > 0 && openTasks >= members.length * 5,
          threshold: 'At least five visible open tasks per employee; not a capacity forecast',
        };
      }),
    };

    if (can.people) {
      facts.people.vacancies = {
        open: vacancies.filter((vacancy) => vacancy.status === 'open').length,
        total: vacancies.length,
      };
      facts.people.leave = {
        pending: leaveRequests.filter((request) => request.status === 'pending').length,
      };
    }

    if (overloaded.length > 0) {
      risks.push({
        id: 'workload-concentration',
        severity: 'warning',
        title: `${overloaded.length} person${overloaded.length === 1 ? ' is' : 's are'} carrying 5 or more open tasks`,
        detail: overloaded.map((item) => `${item.name} (${item.openTasks})`).join('; '),
        source: 'Tasks and employees',
      });
      recommendations.push({
        id: 'rebalance-workload',
        priority: 'medium',
        action: 'Rebalance open tasks away from the most loaded people before the next due date.',
        rationale: `Recorded open task counts: ${overloaded.map((item) => `${item.name} ${item.openTasks}`).join(', ')}.`,
        owner: 'operations',
      });
    }
  } else if (!can.people) {
    restricted.push('Employee workload and utilisation');
  }

  if (unassignedTasks.length > 0) {
    recommendations.push({
      id: 'assign-owners',
      priority: 'low',
      action: 'Give every open task a named owner so accountability is explicit.',
      rationale: `${unassignedTasks.length} open task(s) have no assignee.`,
      owner: 'operations',
    });
  }

  // Deterministic ordering keeps the report stable between identical reads.
  const severityRank = { critical: 0, warning: 1, info: 2 };
  risks.sort((a, b) => severityRank[a.severity] - severityRank[b.severity] || a.id.localeCompare(b.id));
  const priorityRank = { high: 0, medium: 1, low: 2 };
  recommendations.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || a.id.localeCompare(b.id));

  // A stable top-three list for "what should we do first?" questions. The
  // ranking is the same deterministic sort above; the model must quote it
  // rather than invent its own ordering.
  const nextActions = recommendations.slice(0, 3).map((item, index) => ({
    rank: index + 1,
    id: item.id,
    priority: item.priority,
    action: item.action,
    rationale: item.rationale,
    owner: item.owner,
  }));

  return {
    generatedAt: new Date(now).toISOString(),
    revision,
    role,
    currency: 'USD',
    asOfDate: today,
    facts,
    risks,
    recommendations,
    nextActions,
    restricted,
    notes: [
      'All counts cover only records visible to this role, not necessarily the entire company.',
      `Workspace source: ${workspace.meta?.dataSource ?? 'workspace'}; persisted demo records remain fictional.`,
      'Facts are read directly from the BusinessHub database at the stated revision.',
      'Recommendations are deterministic rules applied to those facts, not model output.',
      'No business record, figure or statistic in this document is generated by a language model.',
    ],
  };
}

/**
 * Executive report: a stable, printable subset of the analysis. Sections are
 * omitted when the caller's role cannot read them.
 */
export function buildReport(analysis) {
  const { facts, risks, recommendations } = analysis;
  const sections = [];
  if (facts.finance) {
    sections.push({
      id: 'financial',
      title: 'Financial position',
      facts: [
        `Budget ${money(facts.finance.totals.budget)}; spent ${money(facts.finance.totals.spent)}.`,
        `${facts.finance.approvals.pending} budget request(s) pending worth ${money(facts.finance.totals.pendingApprovalValue)}.`,
        `Posted revenue ${money(facts.finance.totals.postedRevenue)}; posted expenses ${money(facts.finance.totals.postedExpenses)}.`,
      ],
    });
  }
  if (facts.marketing) {
    sections.push({
      id: 'marketing',
      title: 'Marketing',
      facts: [
        `${facts.marketing.liveCampaigns} live campaign(s); spend ${money(facts.marketing.spend)}; attributed revenue ${money(facts.marketing.revenue)}.`,
      ],
    });
  }
  if (facts.sales) {
    sections.push({
      id: 'sales',
      title: 'Sales',
      facts: [
        `Open pipeline ${money(facts.sales.pipeline)} across ${facts.sales.openDeals} deal(s); weighted forecast ${money(facts.sales.weightedPipeline)}.`,
        `Customer ARR ${money(facts.sales.customers.arr)}; ${facts.sales.customers.byHealth['at-risk'] ?? 0} account(s) at risk.`,
      ],
    });
  }
  if (facts.delivery) {
    sections.push({
      id: 'delivery',
      title: 'Delivery',
      facts: [
        `${facts.delivery.projects.total} project(s), ${facts.delivery.projects.byStatus.blocked ?? 0} blocked.`,
        `${facts.delivery.tasks.open} open task(s), ${facts.delivery.tasks.overdue} overdue, ${facts.delivery.tasks.jiraLinked} linked to Jira.`,
      ],
    });
  }
  if (facts.workflows) {
    sections.push({
      id: 'workflows',
      title: 'Cross-department workflows',
      facts: [
        `${facts.workflows.active} active workflow(s); ${facts.workflows.stalled} stalled for 14 days or more.`,
        `${facts.workflows.inconsistencies.length} record mismatch(es) between campaign, workflow and project.`,
      ],
    });
  }
  if (facts.people) {
    sections.push({
      id: 'people',
      title: 'People and workload',
      facts: [
        `${facts.people.total} employee(s); ${facts.people.overloaded.length} carrying 5 or more open tasks.`,
        `${facts.people.unassignedTasks} open task(s) without an owner.`,
      ],
    });
  }
  return {
    ...analysis,
    sections,
    summary: {
      risks: risks.length,
      criticalRisks: risks.filter((risk) => risk.severity === 'critical').length,
      recommendations: recommendations.length,
    },
  };
}
