import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createAgentService } from '../src/backend/agent/service.js';
import { actionAccount, actionInputs } from '../src/backend/agent/context.js';
import { buildAnalysis } from '../src/backend/agent/analytics.js';
import { createJiraService } from '../src/backend/jira/service.js';
import { storage } from './support/sqlite.js';

const admin = 'ai-admin';
const finance = 'ai-finance';
const marketing = 'ai-marketing';
const hr = 'ai-hr';
const operations = 'ai-operations';
const secondOperations = 'ai-operations-two';
const sales = 'ai-sales';
const viewer = 'ai-viewer';
const employeeRole = 'ai-employee';
const outsider = 'ai-outsider';

const send = async (service, who, command) => service.mutate(who, {
  requestId: randomUUID(), revision: (await service.load(who)).revision, command,
});
const date = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

const employee = (name, departmentId, email) => ({
  name, role: 'Specialist', departmentId, email, location: 'Remote',
  status: 'active', startDate: date(-40), skills: [], utilization: 20,
});

/** A minimal Jira adapter so the agent can create a real issue link in tests. */
function jiraFixture() {
  const clock = Date.now();
  const project = { id: '9001', key: 'JDL', name: 'Jira delivery' };
  return {
    permissions: async () => true,
    projects: async () => ({ projects: [project], next: null }),
    project: async () => project,
    issueTypes: async () => ({ types: [{ id: '9002', name: 'Task' }], next: null }),
    createFields: async () => ({
      summary: { required: true }, labels: {}, description: {}, duedate: {},
      priority: { allowedValues: [] }, assignee: {},
    }),
    assignees: async () => [],
    createIssue: async () => ({ id: '70001', key: 'JDL-1' }),
    issue: async () => ({
      id: '70001', key: 'JDL-1',
      fields: { project, status: { id: '1', name: 'To Do', statusCategory: { key: 'new' } },
        updated: new Date(clock + 1000).toISOString() },
    }),
    transitions: async () => [],
    transition: async () => {},
  };
}

async function setup({ withJira = false } = {}) {
  const store = storage();
  const { repo, service, confirmations, db } = store;
  await service.bootstrap(admin, async () => true);
  for (const [account, role] of [
    [finance, 'finance'], [marketing, 'marketing'], [hr, 'hr'], [operations, 'operations'],
    [secondOperations, 'operations'], [sales, 'sales'], [viewer, 'viewer'], [employeeRole, 'employee'],
  ]) {
    await send(service, admin, { type: 'SET_ROLE', account, role });
  }

  // A deliberately distinctive amount so a leak into another role's analysis
  // is unmistakable in the assertions below.
  await send(service, finance, { type: 'SET_DEPARTMENT_BUDGET', departmentId: 'marketing', amount: 1_234_567 });

  for (const [name, department, email] of [
    ['Mara Lind', 'marketing', 'mara@example.test'],
    ['Otto Vega', 'operations', 'otto@example.test'],
    ['Nia Patel', 'operations', 'nia@example.test'],
    ['Sam Cole', 'sales', 'sam@example.test'],
  ]) {
    await send(service, hr, { type: 'CREATE_EMPLOYEE', input: employee(name, department, email) });
  }
  const staff = (await service.load(admin)).workspace.employees;
  const byName = (name) => staff.find((item) => item.name === name);

  const created = await send(service, marketing, { type: 'CREATE_CAMPAIGN', input: {
    name: 'Enterprise ABM', channel: 'ABM', budget: 400000, startDate: date(0), endDate: date(20),
    ownerId: byName('Mara Lind').id, goal: 'Record pipeline from named accounts.',
  } });
  const workflow = created.workspace.workflows[0];
  await send(service, finance, { type: 'DECIDE_BUDGET', requestId: workflow.budgetRequestId, decision: 'approved', note: '' });
  await send(service, hr, { type: 'ASSIGN_WORKFLOW_TEAM', workflowId: workflow.id,
    employeeIds: [byName('Otto Vega').id, byName('Nia Patel').id] });
  const plan = await send(service, operations, { type: 'CREATE_OPS_PLAN', workflowId: workflow.id,
    taskTitles: ['Ship the launch', 'Write the brief', 'Review the results'], projectName: 'Launch delivery',
    dueDate: date(10) });
  const project = plan.workspace.projects[0];
  const overdue = plan.workspace.tasks[0];
  // Backdate one task so the analysis has a genuine overdue record.
  await send(service, operations, { type: 'UPDATE_TASK', taskId: overdue.id, patch: { dueDate: date(-6) } });

  // A standalone project is easier to create tasks in from the assistant.
  const standalone = await send(service, operations, { type: 'CREATE_PROJECT', input: {
    key: 'OPSX', name: 'Operations backlog', departmentId: 'operations', status: 'active',
    budget: 50000, startDate: date(0), dueDate: date(30), ownerId: byName('Otto Vega').id,
    description: 'Standalone operational work.',
  } });
  const standaloneProject = standalone.workspace.projects.find((item) => item.key === 'OPSX');

  await send(service, finance, { type: 'CREATE_TRANSACTION', input: {
    date: date(-2), description: 'ABM platform licence', amount: 12000, type: 'expense',
    departmentId: 'marketing', category: 'Software', status: 'posted', reference: 'TX-1',
  } });

  const customer = await send(service, sales, { type: 'CREATE_CUSTOMER', input: {
    name: 'Cobalt Freight', industry: 'Logistics', contactName: 'Dana Rey',
    email: 'dana@example.test', health: 'at-risk', arr: 240000, ownerId: byName('Sam Cole').id,
    location: 'Rotterdam',
  } });
  const customerId = customer.workspace.customers[0].id;
  await send(service, sales, { type: 'CREATE_DEAL', input: {
    name: 'Cobalt renewal', customerId, value: 90000, stage: 'proposal', probability: 60,
    closeDate: date(-3), ownerId: byName('Sam Cole').id,
  } });

  let jira = { create: async () => ({ key: 'JDL-1', statusName: 'To Do' }) };
  if (withJira) {
    const integration = createJiraService(repo, jiraFixture());
    await integration.connect(operations, {
      projectId: standaloneProject.id, jiraProjectId: '9001', issueTypeId: '9002',
    });
    jira = integration;
  }

  return {
    ...store, jira, service, confirmations,
    agent: createAgentService({ service, jira, confirmations }),
    ids: {
      projectId: project.id, overdueTaskId: overdue.id, standaloneProjectId: standaloneProject.id,
      workflowId: workflow.id, employeeIds: staff.map((item) => item.id),
    },
  };
}

test('analysis quotes recorded values only and never invents records', async () => {
  const { agent, service, db } = await setup();
  try {
    const session = await service.load(admin);
    const analysis = await agent.insights(admin, { focus: 'overview' });

    assert.equal(analysis.revision, session.revision);
    assert.equal(analysis.role, 'admin');
    assert.equal(analysis.facts.organisation.employees, session.workspace.employees.length);
    assert.equal(analysis.facts.finance.totals.budget,
      session.workspace.departments.reduce((total, item) => total + item.budget, 0));
    assert.equal(analysis.facts.finance.totals.spent,
      session.workspace.departments.reduce((total, item) => total + item.spent, 0));
    assert.equal(analysis.facts.finance.approvals.pending,
      session.workspace.budgetRequests.filter((item) => item.status === 'pending').length);

    // Every overdue task in the analysis is a real record with a real due date.
    assert.equal(analysis.facts.delivery.tasks.overdue, 1);
    const reported = analysis.facts.delivery.overdueTasks[0];
    const record = session.workspace.tasks.find((task) => task.id === reported.id);
    assert.ok(record, 'reported task must exist in the database');
    assert.equal(record.dueDate, reported.dueDate);
    assert.equal(record.key, reported.key);

    // A campaign below break-even produces a risk that names the real record.
    assert.ok(analysis.risks.some((risk) => risk.id === 'overdue-tasks'));
    assert.ok(analysis.recommendations.some((item) => item.id === 'recover-overdue'));
    assert.ok(analysis.recommendations.every((item) => item.rationale.length > 0));

    // Executive focus is the same facts with report sections and counts.
    const report = await agent.insights(admin, { focus: 'executive' });
    assert.ok(report.sections.length >= 4);
    assert.equal(report.summary.risks, report.risks.length);
    assert.equal(report.summary.criticalRisks, report.risks.filter((risk) => risk.severity === 'critical').length);

    // Pure engine: identical input produces identical output (no randomness).
    const pure = buildAnalysis({ workspace: session.workspace, role: 'admin', revision: session.revision, now: Date.now() });
    assert.deepEqual(pure.risks.map((risk) => risk.id), analysis.risks.map((risk) => risk.id));
  } finally { db.close(); }
});

test('role projections keep financial and customer data away from other roles', async () => {
  const { agent, db } = await setup();
  try {
    const salesView = await agent.insights(sales, { focus: 'overview' });
    assert.equal(salesView.facts.finance, undefined);
    assert.equal(salesView.facts.marketing, undefined);
    assert.ok(salesView.restricted.some((item) => /budget/i.test(item)));
    assert.equal(salesView.facts.sales.customers.total, 1);
    assert.equal(salesView.facts.sales.pipeline, 90000);
    // The distinctive marketing budget must not appear anywhere in the document.
    assert.ok(!JSON.stringify(salesView).includes('1234567'), 'financial value leaked to Sales');

    const marketingView = await agent.insights(marketing, { focus: 'marketing' });
    assert.equal(marketingView.facts.finance, undefined);
    assert.equal(marketingView.facts.marketing.liveCampaigns, 1);
    assert.equal(marketingView.facts.marketing.campaigns[0].name, 'Enterprise ABM');
    assert.ok(!JSON.stringify(marketingView).includes('1234567'), 'department envelope leaked to Marketing');

    const financeView = await agent.insights(finance, { focus: 'finance' });
    assert.ok(financeView.facts.finance.envelopes.some((item) => item.budget === 1_234_567));
    assert.equal(financeView.facts.sales, undefined, 'finance may read sales money only via the sales section');

    const employeeView = await agent.insights(employeeRole, { focus: 'overview' });
    assert.equal(employeeView.facts.people, undefined);
    assert.equal(employeeView.facts.delivery.tasks.total, 0);
    assert.ok(employeeView.restricted.length > 0);

    const viewerView = await agent.insights(viewer, { focus: 'overview' });
    assert.equal(viewerView.facts.finance, undefined);
    assert.equal(viewerView.facts.organisation.employees, 0);

    await assert.rejects(agent.insights(outsider, { focus: 'overview' }), { code: 'NO_ACCESS' });
    await assert.rejects(agent.insights(admin, { focus: 'everything' }), { code: 'INVALID' });
  } finally { db.close(); }
});

test('task creation needs a matching confirmation code, is account bound and is idempotent', async () => {
  const { agent, service, db } = await setup();
  try {
    const before = (await service.load(operations)).workspace.tasks.length;
    // A model may try to smuggle identity or extra fields into a proposal.
    // The runtime `context` object is stripped by the action wrapper, while an
    // invented field such as `accountId` is rejected outright by the strict
    // schema, so neither can influence who the action runs as.
    await assert.rejects(agent.action('prepare-jira-task', operations, {
      title: 'Smuggled identity', project: 'OPSX', priority: 'low', accountId: admin,
    }), { code: 'INVALID' });

    const prepared = await agent.action('prepare-jira-task', operations, {
      title: 'Escalate the late compliance review',
      project: 'Operations backlog',
      dueDate: date(5),
      priority: 'high',
      details: 'Raised by the assistant after the overdue task review.',
      // Supplied by the Atlassian runtime, not the model; it is stripped before
      // validation and never used for authorization.
      context: { cloudId: 'ignored', accountId: admin },
    });
    assert.equal(prepared.preview.project.key, 'OPSX');
    assert.equal(prepared.preview.assignee, null);
    assert.equal(prepared.note, 'Nothing has been created yet.');
    assert.equal((await service.load(operations)).workspace.tasks.length, before);

    await assert.rejects(agent.action('create-jira-task', operations, {
      confirmationToken: prepared.confirmationToken,
      confirmationCode: 'AAAAAA',
    }), { code: 'FORBIDDEN' });
    assert.equal((await service.load(operations)).workspace.tasks.length, before);

    // Another Operations account cannot use this proposal.
    await assert.rejects(agent.action('create-jira-task', secondOperations, {
      confirmationToken: prepared.confirmationToken,
      confirmationCode: prepared.confirmationCode,
    }), { code: 'FORBIDDEN' });

    const created = await agent.action('create-jira-task', operations, {
      confirmationToken: prepared.confirmationToken,
      confirmationCode: prepared.confirmationCode.toLowerCase(),
    });
    assert.equal(created.task.title, 'Escalate the late compliance review');
    assert.equal(created.jira.attempted, false);
    assert.equal(created.auditOperation, 'AI_CREATE_TASK');

    const afterCreate = (await service.load(operations)).workspace.tasks;
    assert.equal(afterCreate.length, before + 1);

    // A retried confirmation returns the same task instead of a second one.
    const replay = await agent.action('create-jira-task', operations, {
      confirmationToken: prepared.confirmationToken,
      confirmationCode: prepared.confirmationCode,
    });
    assert.equal(replay.task.id, created.task.id);
    assert.equal((await service.load(operations)).workspace.tasks.length, before + 1);

    // The audit trail names the AI operation, not a generic command.
    const audit = await service.audit(admin);
    assert.equal(audit.items[0].operation, 'AI_CREATE_TASK');
    assert.equal(audit.items[0].subject, created.task.projectId);
  } finally { db.close(); }
});

test('proposals validate inputs, roles, projects and Jira availability', async () => {
  const { agent, db } = await setup();
  try {
    const valid = {
      title: 'Prepare the quarterly delivery review',
      project: 'OPSX',
      dueDate: date(7),
      priority: 'medium',
    };
    await assert.rejects(agent.action('prepare-jira-task', marketing, valid), { code: 'FORBIDDEN' });
    await assert.rejects(agent.action('prepare-jira-task', operations, { ...valid, title: 'ab' }), { code: 'INVALID' });
    await assert.rejects(agent.action('prepare-jira-task', operations, { ...valid, priority: 'critical' }), { code: 'INVALID' });
    await assert.rejects(agent.action('prepare-jira-task', operations, { ...valid, dueDate: date(-1) }), { code: 'INVALID' });
    await assert.rejects(agent.action('prepare-jira-task', operations, { ...valid, project: 'NOPE' }), { code: 'NOT_FOUND' });
    await assert.rejects(agent.action('prepare-jira-task', operations, { ...valid, project: undefined }), { code: 'INVALID' });
    await assert.rejects(agent.action('prepare-jira-task', operations, { ...valid, assignee: 'Nobody' }), { code: 'NOT_FOUND' });
    // The project is not connected to Jira, so a Jira issue cannot be promised.
    await assert.rejects(agent.action('prepare-jira-task', operations, {
      ...valid, createJiraIssue: true,
    }), { code: 'INVALID' });

    const prepared = await agent.action('prepare-jira-task', operations, {
      ...valid, assignee: 'Otto Vega', createJiraIssue: false,
    });
    assert.equal(prepared.preview.assignee.name, 'Otto Vega');

    // Expired proposals are refused even with the correct code.
    const expired = await agent.action('prepare-jira-task', operations, valid);
    db.prepare('UPDATE bh_agent_confirmation SET expires_at = ? WHERE token = ?').run(1, expired.confirmationToken);
    await assert.rejects(agent.action('create-jira-task', operations, {
      confirmationToken: expired.confirmationToken,
      confirmationCode: expired.confirmationCode,
    }), { code: 'CONFLICT' });

    // Unknown action keys cannot be reached from the manifest.
    await assert.rejects(agent.action('approve-budget', operations, {}), { code: 'INVALID' });
    await assert.rejects(agent.action('delete-task', operations, {}), { code: 'INVALID' });
  } finally { db.close(); }
});

test('a confirmed task can also create its Jira issue, and Jira failures stay recoverable', async () => {
  const { agent, service, db } = await setup({ withJira: true });
  try {
    const prepared = await agent.action('prepare-jira-task', operations, {
      title: 'Publish the delivery runbook',
      project: 'Operations backlog',
      dueDate: date(9),
      priority: 'medium',
      createJiraIssue: true,
    });
    assert.equal(prepared.preview.createJiraIssue, true);
    assert.equal(prepared.preview.jiraProjectConnected, true);

    const created = await agent.action('create-jira-task', operations, {
      confirmationToken: prepared.confirmationToken,
      confirmationCode: prepared.confirmationCode,
    });
    assert.equal(created.jira.ok, true);
    assert.equal(created.jira.key, 'JDL-1');
    assert.match(created.message, /Jira issue JDL-1/);

    const task = (await service.load(operations)).workspace.tasks
      .find((item) => item.id === created.task.id);
    assert.equal(task.jiraState, 'linked');
    assert.equal(task.jiraIssue, undefined, 'cached Jira IDs stay out of ordinary snapshots');
  } finally { db.close(); }
});

test('Rovo function context is the only identity source and runtime context is stripped', () => {
  // Trusted Forge context wins over anything the model supplies.
  assert.equal(actionAccount({ principal: { accountId: 'trusted-user' } }, { accountId: 'attacker' }), 'trusted-user');
  assert.equal(actionAccount({ accountId: 'legacy-user' }, {}), 'legacy-user');
  assert.throws(() => actionAccount({}, { accountId: admin }), { code: 'FORBIDDEN' });
  assert.throws(() => actionAccount({}, { context: { accountId: admin } }), { code: 'FORBIDDEN' });
  assert.throws(() => actionAccount({ principal: { accountId: 'anonymous', accountType: 'anonymous' } }, {}),
    { code: 'FORBIDDEN' });
  // The same wrapper is used by `rovo:mcp`; an app/system identity must never
  // stand in for the human who invoked an MCP tool.
  assert.throws(() => actionAccount({ principal: { accountId: 'app-identity', accountType: 'app' } }, {}),
    { code: 'FORBIDDEN' });
  assert.equal(actionAccount({ principal: { accountId: 'licensed-user', accountType: 'atlassian' } }, {}),
    'licensed-user');
  assert.deepEqual(actionInputs({ title: 'x', context: { cloudId: 'c' } }), { title: 'x' });
  assert.deepEqual(actionInputs(null), {});
});

test('workflow bottlenecks and next actions are deterministic and grounded', async () => {
  const { agent, db } = await setup();
  try {
    const workflows = await agent.insights(admin, { focus: 'workflows' });
    const facts = workflows.facts.workflows;
    assert.ok(Array.isArray(facts.bottlenecks));
    assert.equal(facts.bottlenecks.reduce((total, item) => total + item.active, 0), facts.active);
    for (let index = 1; index < facts.bottlenecks.length; index += 1) {
      assert.ok(facts.bottlenecks[index - 1].averageDaysInStage
        >= facts.bottlenecks[index].averageDaysInStage, 'bottlenecks are sorted slowest first');
    }
    for (const item of facts.bottlenecks) {
      assert.equal(typeof item.stageLabel, 'string');
      assert.ok(item.averageDaysInStage >= 0 && item.longestDaysInStage >= item.averageDaysInStage);
      assert.ok(item.workflows.length <= 3);
    }

    const overview = await agent.insights(admin, { focus: 'overview' });
    assert.equal(overview.nextActions.length, Math.min(3, overview.recommendations.length));
    assert.deepEqual(overview.nextActions.map((item) => item.id),
      overview.recommendations.slice(0, 3).map((item) => item.id));
    overview.nextActions.forEach((item, index) => assert.equal(item.rank, index + 1));
  } finally { db.close(); }
});

test('confirmations are scoped to one installation database', async () => {
  const first = await setup();
  const second = await setup();
  try {
    const prepared = await first.agent.action('prepare-jira-task', operations, {
      title: 'Installation isolation check', project: 'OPSX', dueDate: date(4), priority: 'low',
    });
    // The same account exists in the second installation, but its token does not.
    await assert.rejects(second.agent.action('create-jira-task', operations, {
      confirmationToken: prepared.confirmationToken,
      confirmationCode: prepared.confirmationCode,
    }), { code: 'NOT_FOUND' });
    assert.equal((await second.service.load(operations)).workspace.tasks.some(
      (task) => task.title === 'Installation isolation check'), false);
  } finally {
    first.db.close();
    second.db.close();
  }
});
