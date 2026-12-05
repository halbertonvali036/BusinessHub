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

import { translateMessage } from '../../../static/hello-world/src/i18n/messages.tr.js';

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
const moneyFor = (locale) => {
  if (locale !== 'tr') return (value) => `$${round(value).toLocaleString('en-US')}`;
  const format = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 });
  return (value) => format.format(round(value));
};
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
export function buildAnalysis({ workspace, role, revision, now = Date.now(), locale = 'en' }) {
  const t = (source, params) => translateMessage(locale, source, params);
  const money = moneyFor(locale);
  const count = (number, one, many) => t(locale === 'tr' || number === 1 ? one : many, { count: number });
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
        title: count(over.length, '{count} department over budget', '{count} departments over budget'),
        detail: over.map((item) => t('{name} has spent {spent} of {budget}', { name: item.name, spent: money(item.spent), budget: money(item.budget) })).join('; '),
        source: 'Department budgets',
      });
      recommendations.push({
        id: 'freeze-overspend',
        priority: 'high',
        action: 'Freeze discretionary spend in the departments that exceeded their envelope and reforecast the quarter.',
        rationale: t('Recorded overspend: {names}.', { names: over.map((item) => item.name).join(', ') }),
        owner: 'finance',
      });
    }

    const nearLimit = envelopes.filter((item) => !item.overBudget && item.utilisationPct >= 90);
    if (nearLimit.length > 0) {
      risks.push({
        id: 'budget-near-limit',
        severity: 'warning',
        title: count(nearLimit.length, '{count} department is at 90% or more of budget', '{count} departments are at 90% or more of budget'),
        detail: nearLimit.map((item) => t('{name} at {percent}%', { name: item.name, percent: item.utilisationPct })).join('; '),
        source: 'Department budgets',
      });
    }

    if (facts.finance.approvals.pending > 0) {
      risks.push({
        id: 'approval-backlog',
        severity: facts.finance.approvals.pending > 2 ? 'critical' : 'warning',
        title: count(facts.finance.approvals.pending, '{count} budget request awaiting a decision', '{count} budget requests awaiting a decision'),
        detail: t('{amount} is blocked; the oldest request has waited {days} day(s).', {
          amount: money(facts.finance.totals.pendingApprovalValue), days: facts.finance.approvals.oldestPendingDays,
        }),
        source: 'Budget requests',
      });
      recommendations.push({
        id: 'clear-approvals',
        priority: 'high',
        action: 'Review the pending budget queue this week so approved work can start.',
        rationale: t('{count} request(s) worth {amount} are undecided.', {
          count: facts.finance.approvals.pending, amount: money(facts.finance.totals.pendingApprovalValue),
        }),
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
        title: count(exhausted.length, '{count} live campaign has used 90% or more of budget', '{count} live campaigns have used 90% or more of budget'),
        detail: exhausted.map((item) => t('{name} at {percent}%', { name: item.name, percent: item.budgetUsedPct })).join('; '),
        source: 'Campaign budgets',
      });
    }

    const negative = measured.filter((item) => item.roiPct !== null && item.roiPct < 0);
    if (negative.length > 0) {
      risks.push({
        id: 'campaign-negative-roi',
        severity: 'warning',
        title: count(negative.length, '{count} campaign below break-even', '{count} campaigns below break-even'),
        detail: negative.map((item) => t('{name} at {percent}% ROI', { name: item.name, percent: item.roiPct })).join('; '),
        source: 'Campaign performance',
      });
      recommendations.push({
        id: 'rebalance-campaign-spend',
        priority: 'medium',
        action: 'Move budget from the campaigns below break-even into the strongest measured channel.',
        rationale: t('Negative recorded ROI: {names}.', { names: negative.map((item) => item.name).join(', ') }),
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
        title: count(overdueDeals.length, '{count} open deal passed the forecast close date', '{count} open deals passed the forecast close date'),
        detail: overdueDeals.map((deal) => `${deal.name} (${money(deal.value)}, ${t(deal.stage)})`).join('; '),
        source: 'Deals',
      });
      recommendations.push({
        id: 'deal-review',
        priority: 'medium',
        action: 'Run a deal review on the opportunities that missed their forecast close date.',
        rationale: t('{count} open deal(s) are past the recorded close date.', { count: overdueDeals.length }),
        owner: 'sales',
      });
    }

    const atRisk = customers.filter((customer) => customer.health === 'at-risk');
    if (atRisk.length > 0) {
      risks.push({
        id: 'customer-risk',
        severity: 'warning',
        title: count(atRisk.length, '{count} customer account flagged at risk', '{count} customer accounts flagged at risk'),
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
      title: t('{count} project(s) past their due date', { count: delayedProjects.length }),
      detail: delayedProjects.map((project) => t('{key} due {date}', { key: project.key, date: project.dueDate })).join('; '),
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
      title: count(overdueTasks.length, '{count} task is overdue', '{count} tasks are overdue'),
      detail: overdueTasks.slice(0, 8).map((task) => t('{key} ({title}) due {date}', {
        key: task.key, title: task.title, date: task.dueDate,
      })).join('; '),
      source: 'Tasks',
    });
    recommendations.push({
      id: 'recover-overdue',
      priority: 'high',
      action: 'Re-plan or reassign the overdue tasks and reset realistic due dates with the delivery team.',
      rationale: t('{count} open task(s) are past their recorded due date.', { count: overdueTasks.length }),
      owner: 'operations',
    });
  }

  if (blockedProjects.length > 0) {
    risks.push({
      id: 'blocked-projects',
      severity: 'critical',
      title: count(blockedProjects.length, '{count} project is blocked', '{count} projects are blocked'),
      detail: blockedProjects.map((project) => `${project.key} ${project.name}`).join('; '),
      source: 'Projects',
    });
  }

  if (pendingJira.length > 0) {
    risks.push({
      id: 'jira-unconfirmed',
      severity: 'warning',
      title: count(pendingJira.length, '{count} Jira issue creation has no confirmed result', '{count} Jira issue creations have no confirmed result'),
      detail: t('These tasks need "Find created issue" in Operations before another create is attempted.'),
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
      stageLabel: t(STAGE_LABELS[stage] ?? stage),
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
        inconsistencies.push(t('{code} is in flight without a delivery project', { code: workflow.code }));
      }
      if (workflow.status === 'completed' && project && project.status !== 'completed') {
        inconsistencies.push(t('{code} is complete but project {key} is {status}', {
          code: workflow.code, key: project.key, status: t(project.status),
        }));
      }
      if (campaign && workflow.status === 'in-flight' && !['active', 'paused'].includes(campaign.status)) {
        inconsistencies.push(t('{code} is in flight but campaign {name} is {status}', {
          code: workflow.code, name: campaign.name, status: t(campaign.status),
        }));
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
        action: t('Review the {stage} stage, where active workflows wait the longest on average, and agree the next hand-off date with the owning department.', { stage: worstStage.stageLabel }),
        rationale: t('{count} active workflow(s) average {days} day(s) in {stage}; the longest is {record}.', {
          count: worstStage.active, days: worstStage.averageDaysInStage, stage: worstStage.stageLabel, record: worstStage.workflows[0],
        }),
        owner: 'operations',
      });
    }

    if (stalled.length > 0) {
      risks.push({
        id: 'stalled-workflows',
        severity: 'warning',
        title: count(stalled.length, '{count} active workflow has not moved for 14 days', '{count} active workflows have not moved for 14 days'),
        detail: stalled.map((workflow) => t('{code} at {stage}', { code: workflow.code, stage: t(workflow.currentStage) })).join('; '),
        source: 'Workflows',
      });
      recommendations.push({
        id: 'unstall-workflows',
        priority: 'medium',
        action: 'Contact the department that owns each stalled stage and agree the next hand-off date.',
        rationale: t('{count} workflow(s) have had no recorded stage change for 14 days or more.', { count: stalled.length }),
        owner: 'operations',
      });
    }

    const awaitingHr = workflows.filter((workflow) => workflow.status === 'hr-assignment');
    if (awaitingHr.length > 0) {
      risks.push({
        id: 'awaiting-hr',
        severity: 'warning',
        title: count(awaitingHr.length, '{count} approved campaign needs a delivery team', '{count} approved campaigns need a delivery team'),
        detail: awaitingHr.map((workflow) => workflow.name).join('; '),
        source: 'Workflows',
      });
      recommendations.push({
        id: 'staff-workflows',
        priority: 'high',
        action: 'Assign an eligible delivery team so Operations can start planning.',
        rationale: t('{count} workflow(s) are waiting at the HR assignment stage.', { count: awaitingHr.length }),
        owner: 'hr',
      });
    }

    if (inconsistencies.length > 0) {
      risks.push({
        id: 'workflow-inconsistency',
        severity: 'warning',
        title: count(inconsistencies.length, '{count} cross-department record mismatch', '{count} cross-department record mismatches'),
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
        title: count(overloaded.length, '{count} person is carrying 5 or more open tasks', '{count} people are carrying 5 or more open tasks'),
        detail: overloaded.map((item) => `${item.name} (${item.openTasks})`).join('; '),
        source: 'Tasks and employees',
      });
      recommendations.push({
        id: 'rebalance-workload',
        priority: 'medium',
        action: 'Rebalance open tasks away from the most loaded people before the next due date.',
        rationale: t('Recorded open task counts: {people}.', { people: overloaded.map((item) => `${item.name} ${item.openTasks}`).join(', ') }),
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
      rationale: t('{count} open task(s) have no assignee.', { count: unassignedTasks.length }),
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
    action: t(item.action),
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
    risks: risks.map((item) => ({ ...item, source: t(item.source) })),
    recommendations: recommendations.map((item) => ({ ...item, action: t(item.action) })),
    nextActions,
    restricted,
    notes: [
      'All counts cover only records visible to this role, not necessarily the entire company.',
      t('Workspace source: {source}; persisted demo records remain fictional.', { source: t(workspace.meta?.dataSource ?? 'workspace') }),
      'Facts are read directly from the BusinessHub database at the stated revision.',
      'Recommendations are deterministic rules applied to those facts, not model output.',
      'No business record, figure or statistic in this document is generated by a language model.',
    ].map((note) => t(note)),
  };
}

/**
 * Executive report: a stable, printable subset of the analysis. Sections are
 * omitted when the caller's role cannot read them.
 */
export function buildReport(analysis, locale = 'en') {
  const t = (source, params) => translateMessage(locale, source, params);
  const money = moneyFor(locale);
  const { facts, risks, recommendations } = analysis;
  const sections = [];
  if (facts.finance) {
    sections.push({
      id: 'financial',
      title: 'Financial position',
      facts: [
        t('Budget {budget}; spent {spent}.', { budget: money(facts.finance.totals.budget), spent: money(facts.finance.totals.spent) }),
        t('{count} budget request(s) pending worth {amount}.', { count: facts.finance.approvals.pending, amount: money(facts.finance.totals.pendingApprovalValue) }),
        t('Posted revenue {revenue}; posted expenses {expenses}.', { revenue: money(facts.finance.totals.postedRevenue), expenses: money(facts.finance.totals.postedExpenses) }),
      ],
    });
  }
  if (facts.marketing) {
    sections.push({
      id: 'marketing',
      title: 'Marketing',
      facts: [
        t('{count} live campaign(s); spend {spend}; attributed revenue {revenue}.', {
          count: facts.marketing.liveCampaigns, spend: money(facts.marketing.spend), revenue: money(facts.marketing.revenue),
        }),
      ],
    });
  }
  if (facts.sales) {
    sections.push({
      id: 'sales',
      title: 'Sales',
      facts: [
        t('Open pipeline {amount} across {count} deal(s); weighted forecast {forecast}.', {
          amount: money(facts.sales.pipeline), count: facts.sales.openDeals, forecast: money(facts.sales.weightedPipeline),
        }),
        t('Customer ARR {amount}; {count} account(s) at risk.', {
          amount: money(facts.sales.customers.arr), count: facts.sales.customers.byHealth['at-risk'] ?? 0,
        }),
      ],
    });
  }
  if (facts.delivery) {
    sections.push({
      id: 'delivery',
      title: 'Delivery',
      facts: [
        t('{total} project(s), {blocked} blocked.', { total: facts.delivery.projects.total, blocked: facts.delivery.projects.byStatus.blocked ?? 0 }),
        t('{open} open task(s), {overdue} overdue, {jiraLinked} linked to Jira.', facts.delivery.tasks),
      ],
    });
  }
  if (facts.workflows) {
    sections.push({
      id: 'workflows',
      title: 'Cross-department workflows',
      facts: [
        t('{active} active workflow(s); {stalled} stalled for 14 days or more.', facts.workflows),
        t('{count} record mismatch(es) between campaign, workflow and project.', { count: facts.workflows.inconsistencies.length }),
      ],
    });
  }
  if (facts.people) {
    sections.push({
      id: 'people',
      title: 'People and workload',
      facts: [
        t('{count} employee(s); {overloaded} carrying 5 or more open tasks.', { count: facts.people.total, overloaded: facts.people.overloaded.length }),
        t('{count} open task(s) without an owner.', { count: facts.people.unassignedTasks }),
      ],
    });
  }
  return {
    ...analysis,
    sections: sections.map((section) => ({ ...section, title: t(section.title) })),
    summary: {
      risks: risks.length,
      criticalRisks: risks.filter((risk) => risk.severity === 'critical').length,
      recommendations: recommendations.length,
    },
  };
}
