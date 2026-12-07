import { randomUUID } from 'node:crypto';
import { businessHubReducer } from '../../static/hello-world/src/store/reducer.ts';
import { createSeedState } from '../../static/hello-world/src/data/mockData.ts';
import { cents, dollars } from './repository.js';
import { requireThat } from './errors.js';

/** Collections that make up the fictional demo workspace. */
const DEMO_COLLECTIONS = [
  'employees', 'campaigns', 'budgetRequests', 'workflows', 'customers', 'leads',
  'deals', 'projects', 'tasks', 'transactions', 'leaveRequests', 'vacancies',
  'candidates', 'activities', 'notifications',
];

export function initialWorkspace(demo = false) {
  const state = createSeedState();
  state.settings = {
    ...state.settings,
    orgName: demo ? 'Inception Technologies · fictional demo' : 'BusinessHub',
    profile: { name: 'Jira user', email: '', role: 'Team member', departmentId: 'operations' },
  };
  state.meta.dataSource = demo ? 'demo' : 'workspace';
  if (!demo) {
    for (const key of Object.keys(state)) {
      if (Array.isArray(state[key]) && key !== 'departments') state[key] = [];
    }
    state.departments = state.departments.map((item) => ({
      ...item, budget: 0, spent: 0, headId: '', headcount: 0,
    }));
  }
  return state;
}

const record = (items, id) => {
  const match = items.find((item) => item.id === id);
  requireThat(match, 'That record is no longer available.', 'NOT_FOUND');
  return match;
};
const today = () => new Date().toISOString().slice(0, 10);
const dates = (start, end) => requireThat(start <= end, 'The end date must not precede the start date.');
const update = (collection, id, patch) => collection.map((item) => item.id === id ? { ...item, ...patch } : item);
const omit = (collection, id) => collection.filter((item) => item.id !== id);
const changeCount = (vacancies, id, delta) => vacancies.map((item) =>
  item.id === id ? { ...item, applicants: Math.max(0, item.applicants + delta) } : item);
const sumMoney = (records, amount) => records.reduce((total, item) => total + cents(amount(item)), 0);
const activeLeave = (w, id, start, end) => w.leaveRequests.some((request) =>
  request.employeeId === id && request.status === 'approved' &&
  request.startDate <= end && request.endDate >= start);

/**
 * A workspace is empty when no collection other than departments has records
 * and Finance has not recorded a budget. This is the only state in which demo
 * seeding may replace the five department envelopes.
 */
export function isEmptyWorkspace(w) {
  return w.meta.dataSource !== 'demo' &&
    !Object.values(w).some((items) => Array.isArray(items) &&
      items !== w.departments && items.length) &&
    w.departments.every((department) => !department.budget && !department.spent);
}

/**
 * Build the complete fictional workspace while keeping the administrator's
 * settings and any renamed department labels. Used by SEED_DEMO and by
 * MERGE_DEMO when the installation is still empty, so the authorised merge
 * button also installs the $500,000 demo envelopes on a fresh workspace.
 */
function seedDemoWorkspace(w) {
  const sample = initialWorkspace(true);
  return {
    ...sample,
    settings: {
      ...w.settings,
      // Keep a deliberately chosen organisation name, but label a default
      // workspace as fictional so demo records are never mistaken for real ones.
      orgName: w.settings.orgName === 'BusinessHub'
        ? 'Inception Technologies · fictional demo'
        : w.settings.orgName,
    },
    departments: sample.departments.map((item) => ({
      ...item, name: record(w.departments, item.id).name,
    })),
  };
}

function eligible(w, id, start = today(), end = start) {
  const employee = record(w.employees, id);
  requireThat(employee.status === 'active' && employee.startDate <= start &&
    !activeLeave(w, id, start, end), 'Choose an active employee who is available on those dates.');
  return employee;
}

function checkBudget(w, id, additional = 0, envelope) {
  const dept = record(w.departments, id);
  // Approved campaigns reserve the Marketing envelope. Expense approvals
  // commit the selected department envelope and are not posted a second time.
  const reservations = sumMoney(w.budgetRequests.filter((item) =>
    item.departmentId === id && item.kind === 'campaign' && item.status === 'approved'), (item) => item.amount);
  const outstanding = sumMoney(w.transactions.filter((item) =>
    item.departmentId === id && item.type === 'expense' && item.status === 'pending' &&
    !w.budgetRequests.some((request) => request.id === item.reference && request.kind === 'expense')),
  (item) => item.amount);
  requireThat(cents(dept.spent) + reservations + outstanding + cents(additional) <= cents(envelope ?? dept.budget),
    'The department does not have enough uncommitted budget.', 'BUDGET_LIMIT');
}

function verifyEmployee(w, item, id) {
  record(w.departments, item.departmentId);
  requireThat(!w.employees.some((employee) => employee.id !== id &&
    employee.email.toLowerCase() === item.email.toLowerCase()), 'This employee email is already in use.');
  const visited = new Set([id]);
  let managerId = item.managerId;
  while (managerId) {
    requireThat(!visited.has(managerId), 'A reporting relationship cannot form a cycle.');
    visited.add(managerId);
    managerId = record(w.employees, managerId).managerId;
  }
}

export function applyBusinessCommand(w, action, actor) {
  const { type, input, patch } = action;
  const now = new Date().toISOString();
  let prepared = { ...action, actor };
  switch (type) {
    case 'SEED_DEMO': {
      requireThat(isEmptyWorkspace(w),
        'Fictional data can only be loaded into an empty workspace.', 'CONFLICT');
      return seedDemoWorkspace(w);
    }
    case 'MERGE_DEMO': {
      // On a still-empty installation there is nothing to preserve, so seed the
      // complete demo including the department budgets. This check runs before
      // the idempotency marker so an installation that was reset to empty can
      // still be populated with the same authorised button.
      if (isEmptyWorkspace(w)) return seedDemoWorkspace(w);
      // A pure demo or an earlier completed merge needs no new records.
      if (w.meta.dataSource === 'demo' || w.meta.demoMergedAt) return w;
      // On a populated installation add only the records that are missing.
      // Existing user records are never edited, replaced or deleted, so this is
      // safe to run on a populated development installation. The meta marker
      // makes a repeated run a no-op instead of a duplicate audit revision.
      const sample = createSeedState();
      const next = { ...w, meta: { ...w.meta, demoMergedAt: now } };
      for (const key of DEMO_COLLECTIONS) {
        const existing = w[key] ?? [];
        const ids = new Set(existing.map((item) => item.id));
        // Emails are unique in a workspace. Skip a demo person whose email is
        // already used by a real record rather than creating a duplicate.
        const emails = key === 'employees'
          ? new Set(existing.map((item) => item.email.toLowerCase()))
          : null;
        const additions = (sample[key] ?? []).filter((item) =>
          !ids.has(item.id) && !(emails && emails.has(item.email.toLowerCase())));
        next[key] = additions.length > 0 ? [...existing, ...additions] : existing;
      }
      // A department that has never recorded a budget, spend or expense request
      // is still virgin configuration. Install its demo envelope so the merged
      // records reconcile. Any department with a budget, posted spend or an
      // expense request is left byte-for-byte unchanged.
      const untouched = new Set(w.departments.filter((department) => {
        if (department.budget || department.spent) return false;
        const spent = (w.transactions ?? []).some((item) =>
          item.departmentId === department.id && item.type === 'expense');
        const requested = (w.budgetRequests ?? []).some((item) =>
          item.departmentId === department.id && item.kind === 'expense');
        return !spent && !requested;
      }).map((department) => department.id));
      next.departments = w.departments.map((department) => {
        if (!untouched.has(department.id)) return department;
        const demo = sample.departments.find((item) => item.id === department.id);
        return demo ? { ...department, budget: demo.budget } : department;
      });
      return next;
    }
    case 'CREATE_CAMPAIGN':
    case 'UPDATE_CAMPAIGN': {
      const current = type === 'UPDATE_CAMPAIGN' ? record(w.campaigns, action.campaignId) : null;
      const next = current ? { ...current, ...patch } : input;
      dates(next.startDate, next.endDate);
      const owner = record(w.employees, next.ownerId);
      requireThat(owner.departmentId === 'marketing',
        'Choose a Marketing employee as the campaign owner.');
      // Only a new campaign, or a changed owner, has to resolve to an active
      // person. This keeps historical campaigns editable when an owner later
      // goes on leave.
      if (!current || (Object.hasOwn(patch, 'ownerId') && patch.ownerId !== current.ownerId)) {
        requireThat(owner.status === 'active',
          'Choose an active Marketing employee as the campaign owner.');
      }
      // Active, planned and pending campaigns may not be moved to a deadline
      // that has already passed. Completed campaigns keep their history, and an
      // unchanged past deadline does not block editing other fields.
      if (!current) {
        requireThat(next.endDate >= today(),
          'The campaign end date must be today or later.', 'INVALID');
      } else if (Object.hasOwn(patch, 'endDate') && patch.endDate !== current.endDate &&
        current.status !== 'completed') {
        requireThat(next.endDate >= today(),
          'The campaign end date must be today or later.', 'INVALID');
      }
      if (current) {
        requireThat(!current.workflowId || current.status === 'pending-approval' ||
          (!Object.hasOwn(patch, 'startDate') && !Object.hasOwn(patch, 'endDate')),
        'Workflow campaign dates cannot change after a budget decision.');
        requireThat(!Object.hasOwn(patch, 'budget') || current.status === 'pending-approval',
          'Only pending budgets can be edited. Finance decisions are final.');
        requireThat(!patch.status || ['active', 'paused'].includes(current.status),
          'A campaign must clear Finance, HR and Operations before activation.');
        if (Object.hasOwn(patch, 'spend')) {
          requireThat(['active', 'paused', 'completed'].includes(current.status) &&
            cents(next.spend) <= cents(next.budget), 'Campaign spend must stay within its approved budget.');
        }
        requireThat(next.conversions <= next.leads, 'Conversions cannot exceed the number of leads.');
      }
      break;
    }
    case 'DELETE_CAMPAIGN': {
      const current = record(w.campaigns, action.campaignId);
      requireThat(['draft', 'pending-approval'].includes(current.status), 'A decided campaign cannot be deleted.');
      break;
    }
    case 'DECIDE_BUDGET': {
      const request = record(w.budgetRequests, action.requestId);
      requireThat(request.status === 'pending', 'This request was already decided.', 'CONFLICT');
      requireThat(request.requestedById !== actor.id,
        'A requester cannot decide their own budget request.');
      requireThat(action.decision !== 'rejected' || action.note.length >= 5, 'Enter a rejection reason.');
      if (request.kind === 'campaign') {
        const campaign = record(w.campaigns, request.campaignId);
        const workflow = record(w.workflows, campaign.workflowId);
        requireThat(workflow.budgetRequestId === request.id && workflow.status === 'budget-review',
          'This request is not at the Finance gate.');
        requireThat(cents(campaign.budget) === cents(request.amount),
          'The request does not match the campaign budget.');
      }
      if (action.decision === 'approved') {
        checkBudget(w, request.departmentId, request.amount);
        if (request.projectId) {
          const project = record(w.projects, request.projectId);
          requireThat(cents(project.spent) + cents(request.amount) <= cents(project.budget),
            'The linked project does not have enough remaining budget.', 'BUDGET_LIMIT');
        }
      }
      break;
    }
    case 'CREATE_EXPENSE_REQUEST':
      record(w.departments, input.departmentId);
      if (input.projectId) {
        requireThat(record(w.projects, input.projectId).departmentId === input.departmentId,
          'The expense and project must use the same department.');
      }
      prepared = { ...prepared, input: { ...input, kind: 'expense', requestedById: actor.id } };
      break;
    case 'SET_DEPARTMENT_BUDGET':
      checkBudget(w, action.departmentId, 0, action.amount);
      return { ...w, departments: update(w.departments, action.departmentId, { budget: action.amount }) };
    case 'CREATE_TRANSACTION':
      requireThat(!w.transactions.some((item) => item.reference === input.reference) &&
        !w.budgetRequests.some((item) => item.id === input.reference), 'This reference is already in use.');
      record(w.departments, input.departmentId);
      if (input.type === 'expense') checkBudget(w, input.departmentId, input.amount);
      break;
    case 'POST_TRANSACTION': {
      const trx = record(w.transactions, action.transactionId);
      requireThat(trx.status === 'pending', 'This transaction was already posted.', 'CONFLICT');
      const alreadyCommitted = w.budgetRequests.some((item) =>
        item.id === trx.reference && item.kind === 'expense' && item.status === 'approved');
      const dept = record(w.departments, trx.departmentId);
      return {
        ...w, transactions: update(w.transactions, trx.id, { status: 'posted' }),
        departments: trx.type === 'expense' && !alreadyCommitted
          ? update(w.departments, dept.id, { spent: dollars(cents(dept.spent) + cents(trx.amount)) })
          : w.departments,
      };
    }
    case 'ASSIGN_WORKFLOW_TEAM': {
      const workflow = record(w.workflows, action.workflowId);
      requireThat(['hr-assignment', 'ops-planning'].includes(workflow.status) && !workflow.projectId &&
        record(w.budgetRequests, workflow.budgetRequestId).status === 'approved',
      'Finance must approve this budget before staffing.');
      const campaign = record(w.campaigns, workflow.campaignId);
      dates(today(), campaign.endDate);
      action.employeeIds.forEach((id) => eligible(w, id, today(), campaign.endDate));
      break;
    }
    case 'CREATE_OPS_PLAN': {
      const workflow = record(w.workflows, action.workflowId);
      requireThat(workflow.status === 'ops-planning' && !workflow.projectId && workflow.assigneeIds.length > 0 &&
        record(w.budgetRequests, workflow.budgetRequestId).status === 'approved',
      'Finance approval and HR staffing are required before planning delivery.');
      dates(today(), action.dueDate);
      workflow.assigneeIds.forEach((id) => eligible(w, id, today(), action.dueDate));
      break;
    }
    case 'CREATE_PROJECT':
    case 'UPDATE_PROJECT': {
      const current = type === 'UPDATE_PROJECT' ? record(w.projects, action.projectId) : null;
      const next = current ? { ...current, ...patch } : input;
      dates(next.startDate, next.dueDate);
      record(w.departments, next.departmentId);
      record(w.employees, next.ownerId);
      if (!current) {
        requireThat(!w.projects.some((item) => item.key === input.key), 'A project with that key already exists.');
      } else if (current.workflowId) {
        requireThat((!Object.hasOwn(patch, 'budget') || next.budget === current.budget) &&
          next.departmentId === current.departmentId && (next.status === current.status ||
            (current.status === 'active' && next.status === 'blocked') ||
            (current.status === 'blocked' && next.status === 'active')),
        'Workflow-linked project funding, department and completion are controlled by the workflow.');
      }
      requireThat(next.budget >= (current?.spent ?? 0), 'The project budget cannot be below spend to date.');
      break;
    }
    case 'DELETE_PROJECT': {
      const project = record(w.projects, action.projectId);
      requireThat(!w.tasks.some((item) => item.projectId === project.id && (item.jiraIssue || item.jiraPending)),
        'Projects with linked or pending Jira issues cannot be deleted.');
      requireThat(!project.workflowId && !w.budgetRequests.some((item) => item.projectId === project.id),
        'Projects with linked workflows or finance records cannot be deleted.');
      break;
    }
    case 'CREATE_TASK':
    case 'UPDATE_TASK': {
      const prior = type === 'UPDATE_TASK' ? record(w.tasks, action.taskId) : null;
      requireThat(!(prior?.jiraIssue || prior?.jiraPending) || !patch.status || patch.status === prior.status,
        'Use the Jira controls to change the status of a linked or pending task.');
      const next = prior ? { ...prior, ...patch } : input;
      const project = record(w.projects, next.projectId);
      if (next.assigneeId && (!prior || Object.hasOwn(patch, 'assigneeId'))) {
        eligible(w, next.assigneeId, today(), next.dueDate > today() ? next.dueDate : today());
        if (project.workflowId) {
          requireThat(record(w.workflows, project.workflowId).assigneeIds.includes(next.assigneeId),
            'Choose an employee assigned to this workflow by HR.');
        }
      }
      break;
    }
    case 'MOVE_TASK':
    case 'DELETE_TASK': {
      const task = record(w.tasks, action.taskId);
      requireThat(!task.jiraIssue && !task.jiraPending,
        type === 'DELETE_TASK' ? 'Tasks with linked or pending Jira issues cannot be deleted.'
          : 'Use Jira transitions to change a linked or pending task’s status.');
      break;
    }
    case 'CREATE_EMPLOYEE':
      verifyEmployee(w, input);
      break;
    case 'UPDATE_EMPLOYEE':
      verifyEmployee(w, { ...record(w.employees, action.employeeId), ...patch }, action.employeeId);
      break;
    case 'DELETE_EMPLOYEE': {
      const id = record(w.employees, action.employeeId).id;
      requireThat(![...w.campaigns, ...w.projects, ...w.leads, ...w.deals, ...w.customers].some((item) => item.ownerId === id) &&
        !w.employees.some((item) => item.managerId === id) &&
        !w.vacancies.some((item) => item.hiringManagerId === id) &&
        !w.workflows.some((item) => item.status === 'ops-planning' && item.assigneeIds.includes(id)),
      'Reassign owned records and pending delivery plans before removing this employee.');
      break;
    }
    case 'CREATE_LEAVE_REQUEST': {
      record(w.employees, input.employeeId);
      dates(input.startDate, input.endDate);
      const days = (Date.parse(input.endDate) - Date.parse(input.startDate)) / 86_400_000 + 1;
      requireThat(days <= 366, 'A leave request cannot exceed one year.');
      prepared = { ...prepared, input: { ...input, days } };
      break;
    }
    case 'DECIDE_LEAVE': {
      const request = record(w.leaveRequests, action.requestId);
      requireThat(request.status === 'pending', 'This leave request was already decided.', 'CONFLICT');
      requireThat(action.decision !== 'approved' ||
        !activeLeave(w, request.employeeId, request.startDate, request.endDate),
      'This request overlaps an approved leave request.');
      break;
    }
    case 'CREATE_VACANCY':
    case 'UPDATE_VACANCY': {
      const next = input ?? { ...record(w.vacancies, action.vacancyId), ...patch };
      record(w.departments, next.departmentId);
      record(w.employees, next.hiringManagerId);
      break;
    }
    case 'DELETE_VACANCY':
      record(w.vacancies, action.vacancyId);
      requireThat(!w.candidates.some((item) => item.vacancyId === action.vacancyId),
        'Remove the linked applications before deleting this vacancy.');
      return { ...w, vacancies: omit(w.vacancies, action.vacancyId) };
    case 'CREATE_CANDIDATE': {
      requireThat(record(w.vacancies, input.vacancyId).status === 'open', 'This vacancy is not accepting applications.');
      requireThat(!w.candidates.some((item) => item.vacancyId === input.vacancyId &&
        item.email.toLowerCase() === input.email.toLowerCase()), 'This candidate already applied.');
      return { ...w, candidates: [
        { ...input, id: `APP-${randomUUID()}`, appliedAt: now }, ...w.candidates,
      ], vacancies: changeCount(w.vacancies, input.vacancyId, 1) };
    }
    case 'UPDATE_CANDIDATE': {
      const current = record(w.candidates, action.candidateId);
      const next = { ...current, ...patch };
      requireThat(!w.candidates.some((item) => item.id !== current.id && item.vacancyId === next.vacancyId &&
        item.email.toLowerCase() === next.email.toLowerCase()), 'This candidate already applied.');
      const moved = next.vacancyId !== current.vacancyId;
      if (moved) requireThat(record(w.vacancies, next.vacancyId).status === 'open',
        'The selected vacancy is not accepting applications.');
      return { ...w, candidates: update(w.candidates, action.candidateId, patch),
        vacancies: moved
          ? changeCount(changeCount(w.vacancies, current.vacancyId, -1), next.vacancyId, 1)
          : w.vacancies };
    }
    case 'DELETE_CANDIDATE': {
      const item = record(w.candidates, action.candidateId);
      return { ...w, candidates: omit(w.candidates, item.id),
        vacancies: changeCount(w.vacancies, item.vacancyId, -1) };
    }
    case 'MOVE_CANDIDATE':
      record(w.candidates, action.candidateId);
      break;
    case 'CREATE_CUSTOMER':
    case 'UPDATE_CUSTOMER':
      record(w.employees, (input ?? { ...record(w.customers, action.customerId), ...patch }).ownerId);
      break;
    case 'DELETE_CUSTOMER':
      record(w.customers, action.customerId);
      requireThat(!w.deals.some((item) => item.customerId === action.customerId),
        'Delete or reassign linked deals before removing this customer.');
      return { ...w, customers: omit(w.customers, action.customerId),
        leads: w.leads.map((item) => item.customerId === action.customerId ? { ...item, customerId: undefined } : item) };
    case 'CREATE_LEAD':
    case 'UPDATE_LEAD':
      record(w.employees, (input ?? { ...record(w.leads, action.leadId), ...patch }).ownerId);
      // Use the same conversion path as the board when a form saves a won lead.
      if ((input ?? patch).stage === 'won') {
        const intermediate = businessHubReducer(w, input
          ? { ...prepared, input: { ...input, stage: 'new' } }
          : { ...prepared, patch: { ...patch, stage: record(w.leads, action.leadId).stage } });
        return businessHubReducer(intermediate, {
          type: 'MOVE_LEAD', leadId: action.leadId ?? intermediate.leads[0].id, stage: 'won', actor,
        });
      }
      break;
    case 'MOVE_LEAD':
    case 'DELETE_LEAD':
      record(w.leads, action.leadId);
      break;
    case 'CREATE_DEAL':
    case 'UPDATE_DEAL': {
      const next = input ?? { ...record(w.deals, action.dealId), ...patch };
      record(w.customers, next.customerId);
      record(w.employees, next.ownerId);
      const probability = next.stage === 'won' ? 100 : next.stage === 'lost' ? 0 : next.probability;
      if (patch) return { ...w, deals: update(w.deals, action.dealId, { ...patch, probability }) };
      prepared = { ...prepared, input: { ...input, probability } };
      break;
    }
    case 'DELETE_DEAL':
      record(w.deals, action.dealId);
      return { ...w, deals: omit(w.deals, action.dealId) };
    case 'MOVE_DEAL':
      record(w.deals, action.dealId);
      break;
  }
  return businessHubReducer(w, prepared);
}
