import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createAgentService } from '../src/backend/agent/service.js';
import { applyBusinessCommand, initialWorkspace } from '../src/backend/domain.js';
import { createSeedState } from '../static/hello-world/src/data/mockData.ts';
import { daysUntil, isOverdue } from '../static/hello-world/src/utils/cn.ts';
import {
  committedBudget,
  eligibleCampaignOwners,
  overviewMetrics,
} from '../static/hello-world/src/store/selectors.ts';
import { storage } from './support/sqlite.js';

const admin = 'phase11-admin';
const d = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const send = async (service, account, command) => {
  const context = await service.load(account);
  return service.mutate(account, { requestId: randomUUID(), revision: context.revision, command });
};
const employee = (overrides = {}) => ({
  name: 'Campaign Owner',
  role: 'Marketing Specialist',
  departmentId: 'marketing',
  email: `owner.${randomUUID()}@inception.example`,
  location: 'London, UK',
  status: 'active',
  startDate: d(-400),
  skills: ['Campaigns'],
  utilization: 70,
  managerId: null,
  phone: null,
  ...overrides,
});
const campaign = (ownerId, overrides = {}) => ({
  name: 'Phase 11 validation campaign',
  channel: 'Email',
  budget: 2_000,
  startDate: d(5),
  endDate: d(40),
  ownerId,
  goal: 'Validate the Phase 11 campaign rules end to end.',
  ...overrides,
});

test('deadlines stay current through the UTC due date and completed tasks never count as overdue', () => {
  const atMidnight = Date.parse('2026-12-18T00:00:00Z');
  assert.equal(daysUntil('2026-12-17', atMidnight - 1), 0);
  assert.equal(daysUntil('2026-12-17', atMidnight), -1);
  assert.equal(daysUntil('2026-12-18', atMidnight - 1), 1);
  assert.equal(isOverdue(d()), false);
  const state = createSeedState();
  state.tasks = [
    { status: 'todo', dueDate: d(-1) }, { status: 'done', dueDate: d(-1) },
    { status: 'in-progress', dueDate: d() }, { status: 'review', dueDate: d(1) },
  ];
  assert.equal(overviewMetrics(state).overdueTasks, 1);
});

test('Inception Technologies seed has the exact required counts, budgets and fictional identity', () => {
  const state = createSeedState();
  assert.equal(state.employees.length, 35);
  for (const department of state.departments) {
    assert.equal(state.employees.filter((person) => person.departmentId === department.id).length, 7, department.id);
  }
  assert.deepEqual(
    Object.fromEntries(state.departments.map(({ id, budget }) => [id, budget])),
    { hr: 80_000, marketing: 120_000, sales: 100_000, finance: 50_000, operations: 150_000 },
  );
  assert.equal(state.departments.reduce((sum, { budget }) => sum + budget, 0), 500_000);
  assert.equal(state.campaigns.length, 10);
  assert.equal(state.budgetRequests.length, 12);
  assert.equal(state.workflows.length, 8);
  assert.equal(state.customers.length, 25);
  assert.equal(state.deals.length, 20);
  assert.equal(state.transactions.length >= 120, true);
  assert.equal(state.transactions.filter(({ id }) => id.startsWith('TRX-DEMO-')).length, 132);
  assert.equal(state.projects.length, 10);
  assert.equal(state.tasks.length, 50);
  assert.equal(state.leaveRequests.length, 15);

  assert.equal(new Set(state.employees.map(({ id }) => id)).size, 35);
  assert.equal(new Set(state.employees.map(({ email }) => email)).size, 35);
  assert.ok(state.employees.every(({ email }) => email.endsWith('@inception.example')));
  assert.ok(state.employees.every(({ phone }) => /^\+1 202-555-01\d{2}$/.test(phone)));
  assert.ok(state.leaveRequests.every(({ employeeId }) =>
    state.employees.some(({ id }) => id === employeeId)));

  // The required roster is present verbatim, including both Azerbaijani and
  // Turkish characters, so the demo does not silently lose diacritics.
  const required = [
    'Aysel Məmmədova', 'Elif Yılmaz', 'Olivia Bennett', 'Emma Wilson', 'Noah Anderson',
    'Sophia Miller', 'Lucas Martin', 'Nihad Həsənov', 'Ece Demir', 'Daniel Morgan',
    'Isabella Brown', 'Liam Taylor', 'Amelia Clark', 'Ethan Walker', 'Tural Quliyev',
    'Burak Kaya', 'James Robinson', 'Charlotte Lewis', 'Oliver Hall', 'Mia Young',
    'Alexander King', 'Murad Əliyev', 'Mert Çelik', 'William Scott', 'Ava Green',
    'Benjamin Adams', 'Grace Baker', 'Henry Nelson', 'Leyla Rzayeva', 'Deniz Aydın',
    'Michael Carter', 'Samuel Mitchell', 'Victoria Roberts', 'David Thompson', 'Natalie Evans',
  ];
  assert.deepEqual(state.employees.map(({ name }) => name).sort(), [...required].sort());
  // Demo work is unlinked until a real Jira issue is created through the
  // authorised workflow; the seed must never invent Jira IDs or links.
  assert.ok(state.tasks.every(({ jiraSynced, jiraState }) => jiraSynced === false && jiraState === 'unlinked'));
});

test('demo records are referentially consistent across campaigns, workflows, projects and finance', () => {
  const state = createSeedState();
  const employeeIds = new Set(state.employees.map(({ id }) => id));
  const campaignIds = new Set(state.campaigns.map(({ id }) => id));
  const requestIds = new Set(state.budgetRequests.map(({ id }) => id));
  const workflowIds = new Set(state.workflows.map(({ id }) => id));
  const projectIds = new Set(state.projects.map(({ id }) => id));
  const customerIds = new Set(state.customers.map(({ id }) => id));
  const taskIds = new Set(state.tasks.map(({ id }) => id));
  const allIds = new Set();
  const problems = [];
  for (const collection of [state.employees, state.campaigns, state.budgetRequests, state.workflows,
    state.customers, state.leads, state.deals, state.projects, state.tasks, state.transactions,
    state.leaveRequests, state.vacancies, state.candidates]) {
    for (const record of collection) {
      if (allIds.has(record.id)) problems.push(`duplicate id ${record.id}`);
      allIds.add(record.id);
    }
  }
  for (const item of state.campaigns) {
    if (!employeeIds.has(item.ownerId)) problems.push(`campaign owner ${item.id}`);
    if (state.employees.find(({ id }) => id === item.ownerId)?.departmentId !== 'marketing') {
      problems.push(`campaign owner department ${item.id}`);
    }
    if (item.budgetRequestId && !requestIds.has(item.budgetRequestId)) problems.push(`campaign request ${item.id}`);
    if (item.workflowId && !workflowIds.has(item.workflowId)) problems.push(`campaign workflow ${item.id}`);
  }
  for (const item of state.budgetRequests) {
    if (!employeeIds.has(item.requestedById)) problems.push(`request requester ${item.id}`);
    if (item.campaignId && !campaignIds.has(item.campaignId)) problems.push(`request campaign ${item.id}`);
    if (item.projectId && !projectIds.has(item.projectId)) problems.push(`request project ${item.id}`);
  }
  for (const item of state.workflows) {
    if (!campaignIds.has(item.campaignId)) problems.push(`workflow campaign ${item.id}`);
    if (!requestIds.has(item.budgetRequestId)) problems.push(`workflow request ${item.id}`);
    if (item.projectId && !projectIds.has(item.projectId)) problems.push(`workflow project ${item.id}`);
    for (const taskId of item.taskIds) if (!taskIds.has(taskId)) problems.push(`workflow task ${item.id}`);
    if (item.status === 'in-flight' && !item.projectId) problems.push(`in-flight without project ${item.id}`);
  }
  for (const item of state.projects) {
    if (!employeeIds.has(item.ownerId)) problems.push(`project owner ${item.id}`);
    if (item.workflowId && !workflowIds.has(item.workflowId)) problems.push(`project workflow ${item.id}`);
    if (item.campaignId && !campaignIds.has(item.campaignId)) problems.push(`project campaign ${item.id}`);
  }
  for (const item of state.tasks) {
    if (!projectIds.has(item.projectId)) problems.push(`task project ${item.id}`);
    if (item.assigneeId && !employeeIds.has(item.assigneeId)) problems.push(`task assignee ${item.id}`);
  }
  for (const item of state.deals) {
    if (!customerIds.has(item.customerId)) problems.push(`deal customer ${item.id}`);
    if (!employeeIds.has(item.ownerId)) problems.push(`deal owner ${item.id}`);
  }
  for (const item of state.leads) if (!employeeIds.has(item.ownerId)) problems.push(`lead owner ${item.id}`);
  for (const item of state.customers) if (!employeeIds.has(item.ownerId)) problems.push(`customer owner ${item.id}`);
  for (const item of state.vacancies) if (!employeeIds.has(item.hiringManagerId)) problems.push(`vacancy manager ${item.id}`);
  for (const item of state.candidates) {
    if (!state.vacancies.some(({ id }) => id === item.vacancyId)) problems.push(`candidate vacancy ${item.id}`);
  }
  assert.deepEqual(problems, []);
});

test('department spend reconciles to posted expenses and approved requests match campaign budgets', () => {
  const state = createSeedState();
  for (const department of state.departments) {
    const posted = state.transactions
      .filter(({ departmentId, type, status }) =>
        departmentId === department.id && type === 'expense' && status === 'posted')
      .reduce((sum, { amount }) => sum + amount, 0);
    assert.equal(department.spent, posted, department.id);
  }
  assert.equal(state.departments.reduce((sum, { spent }) => sum + spent, 0), 241_700);

  const approvedCampaigns = state.budgetRequests.filter(({ status, kind }) =>
    status === 'approved' && kind === 'campaign');
  assert.equal(approvedCampaigns.length, 6);
  assert.equal(approvedCampaigns.reduce((sum, { amount }) => sum + amount, 0), 55_500);
  for (const request of approvedCampaigns) {
    const campaign = state.campaigns.find(({ id }) => id === request.campaignId);
    assert.ok(campaign, request.id);
    assert.equal(campaign.budget, request.amount, request.id);
  }
});

test('campaign owner choices are active Marketing people and the resolver enforces the same rule', async () => {
  const state = createSeedState();
  const owners = eligibleCampaignOwners(state);
  assert.equal(owners.length, 7);
  assert.ok(owners.every(({ departmentId, status }) => departmentId === 'marketing' && status === 'active'));
  const noOwners = structuredClone(state);
  noOwners.employees = noOwners.employees.map((person) =>
    person.departmentId === 'marketing' ? { ...person, status: 'on-leave' } : person);
  assert.deepEqual(eligibleCampaignOwners(noOwners), []);

  const { db, service } = storage();
  try {
    await service.bootstrap(admin, async () => true);
    const marketingOwner = (await send(service, admin, { type: 'CREATE_EMPLOYEE', input: employee() })).workspace.employees[0];
    const onLeave = (await send(service, admin, {
      type: 'CREATE_EMPLOYEE', input: employee({ status: 'on-leave' }),
    })).workspace.employees[0];
    const hrOwner = (await send(service, admin, {
      type: 'CREATE_EMPLOYEE', input: employee({ departmentId: 'hr', role: 'HR Specialist' }),
    })).workspace.employees[0];

    const created = await send(service, admin, { type: 'CREATE_CAMPAIGN', input: campaign(marketingOwner.id) });
    assert.equal(created.workspace.campaigns[0].ownerId, marketingOwner.id);

    await assert.rejects(send(service, admin, { type: 'CREATE_CAMPAIGN', input: campaign(onLeave.id) }), {
      code: 'INVALID', message: 'Choose an active Marketing employee as the campaign owner.',
    });
    await assert.rejects(send(service, admin, { type: 'CREATE_CAMPAIGN', input: campaign(hrOwner.id) }), {
      code: 'INVALID', message: 'Choose a Marketing employee as the campaign owner.',
    });
  } finally {
    db.close();
  }
});

test('campaign dates reject past deadlines and reversed windows while preserving completed history', async () => {
  const { db, service } = storage();
  try {
    const boot = await service.bootstrap(admin, async () => true);
    const seeded = await service.mutate(admin, {
      requestId: randomUUID(), revision: boot.revision, command: { type: 'SEED_DEMO' },
    });
    const owner = seeded.workspace.employees.find(({ departmentId }) => departmentId === 'marketing');

    await assert.rejects(send(service, admin, {
      type: 'CREATE_CAMPAIGN', input: campaign(owner.id, { startDate: d(-20), endDate: d(-1) }),
    }), { code: 'INVALID', message: 'The campaign end date must be today or later.' });
    await assert.rejects(send(service, admin, {
      type: 'CREATE_CAMPAIGN', input: campaign(owner.id, { startDate: d(20), endDate: d(10) }),
    }), { code: 'INVALID', message: 'The end date must not precede the start date.' });

    // A completed campaign legitimately ended in the past. An unrelated edit
    // must still be accepted so historical records remain maintainable.
    const completed = seeded.workspace.campaigns.find(({ status }) => status === 'completed');
    assert.ok(completed.endDate < d());
    const updated = await send(service, admin, {
      type: 'UPDATE_CAMPAIGN', campaignId: completed.id, patch: { goal: completed.goal },
    });
    assert.equal(updated.workspace.campaigns.find(({ id }) => id === completed.id).goal, completed.goal);
  } finally {
    db.close();
  }
});

test('campaign replay keeps linked amounts and names without rewriting unchanged collections', async () => {
  const { db, service } = storage();
  try {
    await service.bootstrap(admin, async () => true);
    const seeded = await send(service, admin, { type: 'SEED_DEMO' });
    const pending = seeded.workspace.campaigns.find((item) => item.status === 'pending-approval' && item.workflowId);
    const edit = (patch) => send(service, admin, { type: 'UPDATE_CAMPAIGN', campaignId: pending.id, patch });
    await edit({ name: 'Revised campaign', budget: 1234.56 });
    await edit({ goal: 'Check persistence' });
    const row = db.prepare('SELECT changes FROM bh_revision ORDER BY revision DESC LIMIT 1').get();
    const delta = JSON.parse(row.changes).workspace;
    assert.ok(delta.campaigns);
    assert.equal(delta.workflows, undefined);
    assert.equal(delta.budgetRequests, undefined);
    const { workspace } = await service.load(admin);
    const request = workspace.budgetRequests.find((item) => item.campaignId === pending.id && item.status === 'pending');
    assert.equal(request.title, 'Revised campaign budget');
    assert.equal(request.amount, 1234.56);
    assert.equal(workspace.workflows.find((item) => item.id === pending.workflowId).name, 'Revised campaign');
    assert.equal(workspace.campaigns.find((item) => item.id === pending.id).budget, 1234.56);
  } finally {
    db.close();
  }
});

test('campaign budget preview matches Finance reservations and still blocks an over-committed approval', async () => {
  const state = createSeedState();
  const marketing = state.departments.find(({ id }) => id === 'marketing');
  const committed = committedBudget(state, 'marketing');
  assert.equal(committed, 104_800);
  assert.equal(marketing.budget - committed, 15_200);
  assert.ok(committed > marketing.spent, 'approved campaign reservations must be included');

  const { db, service } = storage();
  try {
    const boot = await service.bootstrap(admin, async () => true);
    await service.mutate(admin, {
      requestId: randomUUID(), revision: boot.revision, command: { type: 'SEED_DEMO' },
    });
    // BR-302 is a $12,000 pending campaign request inside the remaining
    // $15,200. Approving it must reserve the amount and leave $3,200.
    const approved = await send(service, admin, { type: 'DECIDE_BUDGET', requestId: 'BR-302', decision: 'approved', note: '' });
    assert.equal(committedBudget(approved.workspace, 'marketing'), 116_800);
    assert.equal(120_000 - committedBudget(approved.workspace, 'marketing'), 3_200);

    // The next $11,000 request no longer fits. The backend must reject it
    // rather than bypassing the committed-budget control.
    await assert.rejects(send(service, admin, {
      type: 'DECIDE_BUDGET', requestId: 'BR-307', decision: 'approved', note: '',
    }), { code: 'BUDGET_LIMIT', message: 'The department does not have enough uncommitted budget.' });
  } finally {
    db.close();
  }
});

test('merge on an empty installation seeds the complete demo and remains idempotent', async () => {
  const { db, service } = storage();
  try {
    const boot = await service.bootstrap(admin, async () => true);
    assert.equal(boot.workspace.employees.length, 0);
    const merged = await send(service, admin, { type: 'MERGE_DEMO' });
    assert.equal(merged.workspace.meta.dataSource, 'demo');
    assert.equal(merged.workspace.employees.length, 35);
    assert.equal(merged.workspace.campaigns.length, 10);
    assert.equal(merged.workspace.departments.reduce((sum, { budget }) => sum + budget, 0), 500_000);
    assert.equal(merged.workspace.employees.filter(({ departmentId }) => departmentId === 'marketing').length, 7);
    // A fresh empty workspace has nothing to preserve, so the merge must also
    // install the five department envelopes instead of leaving them at zero.
    assert.ok(merged.workspace.departments.every(({ budget }) => budget > 0));
    const replay = await send(service, admin, { type: 'MERGE_DEMO' });
    assert.equal(replay.revision, merged.revision);
  } finally {
    db.close();
  }
});

test('merge repopulates an emptied installation that carries an old merge marker', () => {
  // A reset development workspace still remembers that a merge ran before.
  // The empty-workspace branch must win so the administrator can restore the
  // demo with the same authorised button instead of being stuck on no-ops.
  const emptied = initialWorkspace(false);
  emptied.meta.demoMergedAt = new Date().toISOString();
  const seeded = applyBusinessCommand(emptied, { type: 'MERGE_DEMO' }, admin);
  assert.equal(seeded.meta.dataSource, 'demo');
  assert.equal(seeded.employees.length, 35);
  assert.equal(seeded.campaigns.length, 10);
  assert.equal(seeded.departments.reduce((sum, { budget }) => sum + budget, 0), 500_000);
});

test('demo initialization is empty-only, idempotent and merge never overwrites existing records', async () => {
  const { db, service } = storage();
  try {
    const boot = await service.bootstrap(admin, async () => true);
    assert.equal(boot.workspace.employees.length, 0);
    assert.equal(boot.workspace.meta.dataSource, 'workspace');

    const seeded = await send(service, admin, { type: 'SEED_DEMO' });
    assert.equal(seeded.workspace.employees.length, 35);
    assert.equal(seeded.workspace.meta.dataSource, 'demo');
    const replay = await send(service, admin, { type: 'SEED_DEMO' });
    assert.equal(replay.revision, seeded.revision);
    assert.equal(replay.workspace.employees.length, 35);
  } finally {
    db.close();
  }

  const merge = storage();
  try {
    const boot = await merge.service.bootstrap(admin, async () => true);
    // Simulate a populated development installation with one user-owned person.
    const owner = employee({ name: 'Existing Developer', email: 'existing@inception.example' });
    const withUser = await send(merge.service, admin, { type: 'CREATE_EMPLOYEE', input: owner });
    const userId = withUser.workspace.employees[0].id;

    const first = await send(merge.service, admin, { type: 'MERGE_DEMO' });
    assert.equal(first.workspace.meta.dataSource, 'workspace');
    assert.ok(first.workspace.meta.demoMergedAt);
    assert.equal(first.workspace.employees.length, 36);
    assert.ok(first.workspace.employees.some(({ id, name }) => id === userId && name === 'Existing Developer'));
    assert.equal(new Set(first.workspace.employees.map(({ email }) => email.toLowerCase())).size, 36);
    // The merge leaves the untouched department envelopes and names intact, and
    // installs the demo envelopes for departments that were never used.
    assert.equal(first.workspace.departments.reduce((sum, { budget }) => sum + budget, 0), 500_000);
    assert.equal(first.workspace.departments.find(({ id }) => id === 'marketing').name, 'Marketing');

    // Re-running adds nothing, keeps the revision and cannot duplicate records.
    const second = await send(merge.service, admin, { type: 'MERGE_DEMO' });
    assert.equal(second.revision, first.revision);
    assert.equal(second.workspace.employees.length, 36);
    assert.equal(second.workspace.transactions.length, first.workspace.transactions.length);
  } finally {
    merge.db.close();
  }
});

test('merge is administrator-only and demo AI output stays grounded and unlinked from Jira', async () => {
  const denied = storage();
  try {
    await denied.service.bootstrap(admin, async () => true);
    await send(denied.service, admin, { type: 'SET_ROLE', account: 'merge-viewer', role: 'viewer' });
    await assert.rejects(send(denied.service, 'merge-viewer', { type: 'MERGE_DEMO' }), {
      code: 'FORBIDDEN', message: 'Your BusinessHub role does not permit this action.',
    });
  } finally {
    denied.db.close();
  }

  const { db, service, confirmations } = storage();
  const agent = createAgentService({ service, confirmations });
  try {
    const boot = await service.bootstrap(admin, async () => true);
    await service.mutate(admin, {
      requestId: randomUUID(), revision: boot.revision, command: { type: 'SEED_DEMO' },
    });
    const report = await agent.insights(admin, { focus: 'executive' });
    assert.ok(report.sections.length > 0);
    assert.ok(report.sections.some(({ facts }) => facts.length > 0));
    const workspace = (await service.load(admin)).workspace;
    assert.ok(workspace.tasks.every(({ jiraSynced, jiraState }) => jiraSynced === false && jiraState === 'unlinked'));
    assert.ok(workspace.leaveRequests.every(({ employeeId }) => workspace.employees.some(({ id }) => id === employeeId)));
  } finally {
    db.close();
  }
});
