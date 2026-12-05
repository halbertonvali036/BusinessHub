import { age, date, DAY } from './context.js';
import { translateMessage } from '../../../static/hello-world/src/i18n/messages.tr.js';

const impacts = {
  budget: 'Could limit funds available for other commitments.',
  campaign: 'Continued spending could increase the recorded overrun.',
  'campaign-start': 'The launch and dependent delivery milestones may need rescheduling.',
  deadline: 'Dependent work may slip if this task remains open.',
  workload: 'Concentrated assignments may delay other work assigned to the same person.',
  approval: 'Pending approval can delay downstream staffing and delivery planning.',
  sales: 'Pipeline timing may be stale; recorded pipeline is not realized revenue.',
  project: 'Blocked or late delivery may delay work that depends on this project.',
  workflow: 'A delayed hand-off can postpone the next stage.',
};

/** Transparent prioritization rules, not probabilities or a trained model.
 * All joins use visible records; a missing join is unknown, never proof that
 * an upstream record does not exist in another permission boundary.
 */
export function detect(context, evidence) {
  const { workspace: w, role, now } = context;
  const t = (source, params) => translateMessage(context.locale, source, params);
  const amount = (value) => context.locale === 'tr'
    ? value.toLocaleString('tr-TR', { maximumFractionDigits: 2 }) : value;
  const today = date(now);
  const risks = [];
  function add(kind, item, department, score, factors, mitigation, success, refs) {
    risks.push({
      id: `${kind}:${item.id}`, kind, department, score,
      scoreMeaning: 'Heuristic priority on a 0–100 scale; not a probability.',
      severity: score >= 75 ? 'critical' : score >= 50 ? 'warning' : 'info',
      urgency: score >= 75 ? 'Review today' : 'Review this week',
      factors, mitigation, success, evidence: refs,
      impact: impacts[kind],
      effort: 'Not estimated: task durations and available working hours are not recorded.',
    });
  }
  if (['admin', 'finance'].includes(role)) {
    for (const d of w.departments) {
      if (d.spent <= 0 || (d.budget > 0 && d.spent / d.budget < 0.9)) continue;
      add('budget', d, 'finance', d.spent > d.budget ? 90 : 60,
        [t('Recorded spend {spent} USD; envelope {budget} USD.', { spent: amount(d.spent), budget: amount(d.budget) })],
        'Review commitments before approving further discretionary spending.',
        'Recorded spend and commitments fit an explicitly approved envelope.',
        [evidence.add('department', d, ['name', 'budget', 'spent'])]);
    }
  }
  for (const task of w.tasks) {
    if (task.status === 'done' || !task.dueDate) continue;
    const days = Math.floor((Date.parse(task.dueDate) - Date.parse(today)) / DAY);
    if (!Number.isFinite(days) || days > 7) continue;
    add('deadline', task, 'operations', days < 0 ? 80 : 40,
      [t('{deadline}; current status {status}.', {
        deadline: t(days < 0 ? '{days} day(s) overdue' : 'Due in {days} day(s)', { days: Math.abs(days) }),
        status: t(task.status),
      })],
      'Review the task with its owner and agree a feasible delivery plan.',
      'Task completed, or a reviewed deadline and owner recorded.',
      [evidence.add('task', task, ['key', 'title', 'status', 'dueDate', 'projectId', 'assigneeId'])]);
  }
  const assignments = new Map();
  for (const task of w.tasks) {
    if (!task.assigneeId || task.status === 'done') continue;
    if (!assignments.has(task.assigneeId)) assignments.set(task.assigneeId, []);
    assignments.get(task.assigneeId).push(task);
  }
  for (const employee of w.employees) {
    const assigned = assignments.get(employee.id) ?? [];
    if (assigned.length < 5) continue;
    add('workload', employee, 'hr', Math.min(85, 50 + 5 * (assigned.length - 5)),
      [t('{count} visible open tasks. Five tasks is a review threshold, not measured capacity.', { count: assigned.length }),
        ...(assigned.length > 10 ? ['Supporting task evidence is limited to the first 10 visible records.'] : [])],
      'Review work estimates and availability with Operations before reassigning work.',
      'An owner and feasible work estimate are agreed for each task.',
      [evidence.add('employee', employee, ['name', 'departmentId']),
        ...assigned.slice(0, 10).map((t) => evidence.add('task', t, ['key', 'status', 'assigneeId']))]);
  }
  for (const request of w.budgetRequests) {
    const days = age(request.submittedAt, now);
    if (request.status !== 'pending' || days === null || days < 7) continue;
    add('approval', request, 'finance', days >= 14 ? 75 : 55,
      [t('Pending for {days} day(s) since submission; not a measured SLA breach.', { days })],
      'Ask an authorized Finance reviewer to assess the pending request.',
      'A human decision and rationale are recorded; requester cannot self-approve.',
      [evidence.add('budgetRequest', request, ['title', 'status', 'submittedAt', 'campaignId'])]);
  }
  for (const deal of w.deals) {
    if (['won', 'lost'].includes(deal.stage) || deal.closeDate >= today) continue;
    add('sales', deal, 'sales', 60, [t('Open deal passed its recorded close date {date}.', { date: deal.closeDate })],
      'Confirm the next customer milestone and review the close date.',
      'A reviewed close date and next customer action are agreed.',
      [evidence.add('deal', deal, ['name', 'stage', 'value', 'closeDate'])]);
  }
  for (const project of w.projects) {
    if (project.status === 'completed' || (project.status !== 'blocked' && project.dueDate >= today)) continue;
    add('project', project, 'operations', project.status === 'blocked' ? 85 : 70,
      [t('Project status {status}; recorded deadline {date}.', { status: t(project.status), date: project.dueDate })],
      'Review blockers with the project owner before committing dependent work.',
      'Blocking dependency resolved and remaining delivery plan reviewed.',
      [evidence.add('project', project, ['key', 'status', 'dueDate', 'workflowId'])]);
  }
  for (const workflow of w.workflows) {
    if (['completed', 'rejected'].includes(workflow.status)) continue;
    const days = age(workflow.updatedAt, now);
    if (days === null || days < 7) continue;
    const owner = { 'budget-review': 'finance', 'hr-assignment': 'hr', 'campaign-created': 'marketing' }[workflow.currentStage] ?? 'operations';
    add('workflow', workflow, owner, days >= 14 ? 75 : 50,
      [t('No recorded update for {days} day(s); current stage {stage}.', { days, stage: t(workflow.currentStage) }),
        'Elapsed time since update is not necessarily time since stage entry.'],
      'Review the current hand-off with the owning department.',
      'The next hand-off and accountable owner are agreed.',
      [evidence.add('workflow', workflow, ['code', 'currentStage', 'updatedAt', 'campaignId', 'projectId'])]);
  }
  for (const campaign of w.campaigns) {
    if (campaign.startDate < today && ['pending-approval', 'approved'].includes(campaign.status)) {
      add('campaign-start', campaign, 'marketing', 70,
        [t('Planned start {date} has passed; recorded status is {status}.', { date: campaign.startDate, status: t(campaign.status) })],
        'Check the recorded workflow gate before rescheduling the launch.',
        'Launch plan reflects reviewed approval, staffing and delivery dependencies.',
        [evidence.add('campaign', campaign, ['code', 'name', 'startDate', 'status', 'workflowId'])]);
    }
    if (['admin', 'marketing', 'finance'].includes(role) &&
        ['active', 'paused'].includes(campaign.status) && campaign.spend > campaign.budget) {
      add('campaign', campaign, 'marketing', 80,
        [t('Spend {spend} USD exceeds campaign budget {budget} USD.', { spend: amount(campaign.spend), budget: amount(campaign.budget) })],
        'Review campaign attribution and remaining commitments before further investment.',
        'Campaign commitments fit the approved budget or are explicitly reapproved.',
        [evidence.add('campaign', campaign, ['name', 'budget', 'spend', 'revenue', 'status'])]);
    }
  }
  return risks.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

export function dependencies(context, evidence) {
  const w = context.workspace;
  const campaigns = new Map(w.campaigns.map((campaign) => [campaign.id, campaign]));
  const eligible = w.workflows.filter((flow) => !context.query.workflowCode ||
    flow.code.toLowerCase() === context.query.workflowCode.toLowerCase());
  const priority = (flow) => {
    if (['completed', 'rejected'].includes(flow.status)) return 2;
    const campaign = campaigns.get(flow.campaignId);
    return campaign?.startDate < date(context.now) && ['pending-approval', 'approved'].includes(campaign.status) ? 0 : 1;
  };
  const latest = eligible.sort((a, b) => priority(a) - priority(b) ||
    (a.updatedAt ?? '').localeCompare(b.updatedAt ?? '') || a.id.localeCompare(b.id));
  const links = latest.slice(0, 20).map((flow) => {
    const campaign = campaigns.get(flow.campaignId);
    const request = w.budgetRequests.find((x) => x.id === flow.budgetRequestId);
    const projects = w.projects.filter((x) => x.workflowId === flow.id);
    const projectIds = new Set(projects.map((p) => p.id));
    const tasks = w.tasks.filter((x) => x.workflowId === flow.id || projectIds.has(x.projectId));
    const refs = [evidence.add('workflow', {
      ...flow, recordedStaffing: (flow.assigneeIds ?? []).length,
    }, ['code', 'currentStage', 'updatedAt', 'recordedStaffing'])];
    if (campaign) refs.push(evidence.add('campaign', campaign, ['code', 'name', 'status', 'startDate', 'endDate']));
    if (request) refs.push(evidence.add('budgetRequest', request, ['status', 'submittedAt']));
    refs.push(...projects.slice(0, 4).map((p) => evidence.add('project', p, ['key', 'status', 'dueDate'])));
    refs.push(...tasks.slice(0, 5).map((t) => evidence.add('task', t, ['key', 'status', 'workflowId', 'projectId', 'jiraState'])));
    return {
      id: flow.id, code: flow.code, stage: flow.currentStage,
      campaign: campaign?.name ?? 'Not visible or not recorded',
      plannedStart: campaign?.startDate ?? null,
      approval: request?.status ?? 'Not visible or not recorded',
      visibleProjects: projects.length, visibleOpenTasks: tasks.filter((t) => t.status !== 'done').length,
      recordedStaffing: (flow.assigneeIds ?? []).length,
      visibleLinkedTasks: tasks.filter((t) => t.jiraState === 'linked').length,
      interpretation: flow.currentStage === 'budget-review'
        ? 'Recorded gate: Finance review precedes staffing and delivery planning.'
        : flow.currentStage === 'hr-assignment'
          ? 'Recorded gate: HR team assignment precedes delivery planning.'
          : 'Inspect recorded project and task dependencies; causality is not established by co-occurrence.',
      evidence: refs,
      evidenceTruncated: tasks.length > 5 || projects.length > 4,
      limitations: 'Only explicit workflow relationships are joined. No sales-to-campaign attribution relationship is inferred.',
    };
  });
  return { links, truncated: latest.length > links.length };
}
