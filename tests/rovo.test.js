import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createAgentService } from '../src/backend/agent/service.js';
import { createRovoActions, normalizeActionInputs } from '../src/backend/agent/rovo.js';
import { createConfirmationStore } from '../src/backend/agent/confirmation.js';
import { createIntelligenceService } from '../src/backend/intelligence/service.js';
import { actionInputs, ROVO_RUNTIME_KEYS } from '../src/backend/agent/context.js';
import { storage } from './support/sqlite.js';

/**
 * Hosted Rovo regression suite.
 *
 * These tests reproduce the production failure of BusinessHub 4.14.0: Rovo
 * invoked an action with the platform envelope (`contextToken`, `orgId` and a
 * `context` object) and the strict input schema rejected the undeclared token.
 * Every action answered INVALID, so Rovo shown a generic "invalid request"
 * message instead of business data.
 *
 * The payloads below copy the shape documented and observed for hosted Rovo
 * action invocations, including a spoofed `context.accountId` so the identity
 * boundary is exercised as well.
 */

const admin = 'rovo-admin';
const sales = 'rovo-sales';
const marketing = 'rovo-marketing';
const operations = 'rovo-operations';
const outsider = 'rovo-outsider';

const send = async (service, who, command) => service.mutate(who, {
  requestId: randomUUID(), revision: (await service.load(who)).revision, command,
});

/**
 * The payload Rovo sends to a Forge action function.
 *
 * `context.accountId` is deliberately another account: the action must resolve
 * identity from the trusted Forge function context, never from the payload.
 */
const hosted = (extra = {}, spoofedAccount = admin) => ({
  ...extra,
  context: {
    cloudId: 'cloud-development',
    moduleKey: 'businesshub-business-overview',
    agentId: 'agent-businesshub-ai',
    accountId: spoofedAccount,
    userAccess: { enabled: false, hasAccess: true },
    jira: { projectKey: 'DLV', issueKey: 'DLV-1' },
  },
  contextToken: 'a'.repeat(64),
  orgId: 'org-development',
});

/** Trusted Forge function context for the signed-in caller. */
const forgeContext = (accountId = admin) => ({
  principal: { accountId, accountType: 'atlassian' },
  installContext: 'ari:cloud:ecosystem::installation/development',
});

function logger() {
  const lines = [];
  return {
    lines,
    info: (line) => lines.push(line),
    warn: (line) => lines.push(line),
    error: (line) => lines.push(line),
  };
}

async function setup() {
  const store = storage();
  const { service, db, sql } = store;
  await service.bootstrap(admin, async () => true);
  await send(service, admin, { type: 'SEED_DEMO' });
  for (const [account, role] of [
    [sales, 'sales'], [marketing, 'marketing'], [operations, 'operations'],
  ]) {
    await send(service, admin, { type: 'SET_ROLE', account, role });
  }

  const confirmations = createConfirmationStore(sql);
  const agent = createAgentService({ service, jira: {}, confirmations });
  const intelligence = createIntelligenceService({ service });
  const log = logger();
  const actions = createRovoActions({ agent, intelligence, logger: log });

  return { ...store, agent, intelligence, actions, log };
}

test('the runtime envelope Rovo adds is stripped before strict validation', () => {
  const payload = hosted({ department: 'finance' });
  assert.deepEqual(actionInputs(payload), { department: 'finance' });
  assert.deepEqual(ROVO_RUNTIME_KEYS, ['context', 'contextToken', 'orgId']);
  // Model-supplied identity is not part of the envelope and is still rejected.
  assert.deepEqual(actionInputs({ accountId: admin }), { accountId: admin });
  assert.deepEqual(actionInputs(null), {});
  assert.deepEqual(actionInputs('not-an-object'), {});
});

test('every read action accepts a real hosted Rovo payload and reads demo data', async () => {
  const { actions, service, db, log } = await setup();
  try {
    const workspace = (await service.load(admin)).workspace;
    const expected = {
      'business-overview': (data) => data.facts.organisation.employees,
      'financial-analysis': (data) => data.facts.finance.totals.budget,
      'delivery-risks': (data) => data.facts.delivery.tasks.total,
      'workload-analysis': (data) => data.facts.people.total,
      'campaign-analysis': (data) => data.facts.marketing.campaigns.length,
      'sales-analysis': (data) => data.facts.sales.pipeline,
      'workflow-analysis': (data) => data.facts.workflows.active,
      'executive-report': (data) => data.sections.length,
    };

    for (const [key, read] of Object.entries(expected)) {
      const response = await actions[key](hosted(), forgeContext());
      assert.equal(response.ok, true, `${key} must succeed: ${JSON.stringify(response)}`);
      assert.equal(response.action, key);
      assert.equal(response.code, undefined);
      assert.ok(response.data.revision > 0, `${key} must report the revision it read`);
      assert.doesNotThrow(() => JSON.stringify(response), `${key} must be JSON serialisable`);
      const value = read(response.data);
      assert.ok(value !== undefined && value !== null, `${key} must return its business section`);
    }

    // The demo dataset is really the source: headcount comes from the seeded
    // workspace rather than a hard-coded fixture.
    const overview = await actions['business-overview'](hosted(), forgeContext());
    assert.equal(overview.data.facts.organisation.employees, workspace.employees.length);
    assert.equal(overview.data.facts.organisation.employees, 35);
    assert.equal(overview.data.facts.finance.totals.budget,
      workspace.departments.reduce((total, item) => total + item.budget, 0));

    // Success is logged with the action key so `forge logs` can prove that a
    // hosted invocation reached the function.
    assert.ok(log.lines.some((line) => line.includes('"action":"business-overview"')
      && line.includes('"outcome":"ok"')));
  } finally { db.close(); }
});

test('enterprise report accepts hosted payloads, filters and blank optional inputs', async () => {
  const { actions, db } = await setup();
  try {
    const response = await actions['enterprise-report'](hosted({
      // Capitalised enum values and blank optional strings are what Rovo's model
      // commonly produces for optional inputs.
      department: 'Finance', period: 'Monthly', workflowCode: '', from: '', to: '',
    }), forgeContext());

    assert.equal(response.ok, true, JSON.stringify(response));
    assert.equal(response.data.department, 'finance');
    assert.equal(response.data.period.from <= response.data.period.to, true);
    assert.ok(Array.isArray(response.data.risks));
    assert.ok(Array.isArray(response.data.recommendations));
    assert.ok(response.data.evidence.length > 0, 'evidence must be returned for the demo dataset');
    assert.equal(response.data.financial.postedExpenseUSD > 0, true);
  } finally { db.close(); }
});

test('scenario simulation accepts a hosted payload and numeric strings', async () => {
  const { actions, service, db } = await setup();
  try {
    const workspace = (await service.load(admin)).workspace;
    const department = workspace.departments.find((item) => item.id === 'finance');
    const response = await actions['simulate-scenario'](hosted({
      kind: 'Budget', entityId: department.id, value: '50000',
    }), forgeContext());

    assert.equal(response.ok, true, JSON.stringify(response));
    assert.equal(response.data.kind, 'simulation');
    assert.equal(response.data.input.kind, 'budget');
    assert.equal(response.data.input.value, 50000);
    assert.equal(response.data.comparison.baseline, department.budget);
    assert.equal(response.data.comparison.proposed, department.budget + 50000);
  } finally { db.close(); }
});

test('prepare action returns a preview only, even with the hosted token in the payload', async () => {
  const { actions, service, db } = await setup();
  try {
    const workspace = (await service.load(operations)).workspace;
    const project = workspace.projects[0];
    const before = workspace.tasks.length;

    const response = await actions['prepare-jira-task'](hosted({
      title: 'Follow up the hosted Rovo regression',
      project: project.key,
      priority: 'High',
      dueDate: '',
      assignee: '',
      details: '',
    }), forgeContext(operations));

    assert.equal(response.ok, true, JSON.stringify(response));
    assert.equal(response.data.preview.title, 'Follow up the hosted Rovo regression');
    assert.equal(response.data.preview.project.key, project.key);
    assert.equal(response.data.preview.priority, 'high');
    // A preview never issues confirmation credentials to chat.
    assert.equal(response.data.confirmationToken, undefined);
    assert.equal(response.data.confirmationCode, undefined);
    assert.equal(response.data.preview.dueDateDefaulted, true);
    assert.equal((await service.load(operations)).workspace.tasks.length, before);
  } finally { db.close(); }
});

test('chat cannot reach the write action', async () => {
  const { actions, service, db } = await setup();
  try {
    const before = (await service.load(operations)).workspace.tasks.length;
    const response = await actions['create-jira-task'](hosted({
      confirmationToken: 'f'.repeat(64), confirmationCode: 'ABC234',
    }), forgeContext(operations));

    assert.equal(response.ok, false);
    assert.equal(response.code, 'FORBIDDEN');
    assert.match(response.message, /Confirm task creation in the BusinessHub AI page/);
    assert.equal((await service.load(operations)).workspace.tasks.length, before);
  } finally { db.close(); }
});

test('authorization still comes from the trusted function context, not the payload', async () => {
  const { actions, db } = await setup();
  try {
    // The payload claims the admin account, but the function context belongs to
    // a caller with no BusinessHub membership.
    const denied = await actions['business-overview'](hosted({}, admin), forgeContext(outsider));
    assert.equal(denied.ok, false);
    assert.equal(denied.code, 'NO_ACCESS');
    assert.match(denied.message, /Ask a BusinessHub administrator to grant your Jira account access/);

    // A missing trusted principal fails closed; the payload cannot stand in.
    const anonymous = await actions['business-overview']({ ...hosted(), accountId: admin }, {});
    assert.equal(anonymous.ok, false);
    assert.equal(anonymous.code, 'FORBIDDEN');

    // Role projection is unchanged: Sales cannot read the finance section.
    const salesView = await actions['business-overview'](hosted(), forgeContext(sales));
    assert.equal(salesView.ok, true);
    assert.equal(salesView.data.facts.finance, undefined);
    assert.ok(salesView.data.restricted.some((item) => /budget/i.test(item)));

    // Marketing can use the focused action but receives no finance figures.
    const marketingView = await actions['financial-analysis'](hosted(), forgeContext(marketing));
    assert.equal(marketingView.ok, true);
    assert.equal(marketingView.data.facts.finance, undefined);
    assert.ok(marketingView.data.restricted.length > 0);
  } finally { db.close(); }
});

test('invalid hosted requests return the failing action and field, not a generic error', async () => {
  const { actions, log, db } = await setup();
  try {
    const missing = await actions['simulate-scenario'](hosted({ kind: 'budget' }), forgeContext());
    assert.equal(missing.ok, false);
    assert.equal(missing.code, 'INVALID');
    assert.ok(missing.fields.includes('entityId'), `fields were ${missing.fields}`);
    assert.ok(missing.fields.includes('value'), `fields were ${missing.fields}`);
    assert.match(missing.message, /Compare a business scenario/);
    assert.match(missing.message, /Fields to check: .*entityId/);
    assert.doesNotMatch(missing.message, /^Invalid request$/i);

    // Model-invented fields are still rejected and named back to the model.
    const smuggled = await actions['business-overview'](hosted({ accountId: admin }), forgeContext());
    assert.equal(smuggled.ok, false);
    assert.equal(smuggled.code, 'INVALID');
    assert.ok(smuggled.fields.includes('accountId'), `fields were ${smuggled.fields}`);

    // Unknown keys are never accepted, only the documented runtime envelope is
    // removed.
    const unknown = await actions['business-overview'](hosted({ unexpected: true }), forgeContext());
    assert.equal(unknown.ok, false);
    assert.equal(unknown.code, 'INVALID');
    assert.ok(unknown.fields.includes('unexpected'));

    // Diagnostics are logged without payload values.
    const warnings = log.lines.filter((line) => line.includes('"outcome":"invalid-input"'));
    assert.ok(warnings.length >= 2);
    assert.ok(warnings.every((line) => line.includes('"action"') && line.includes('"fields"')));
    assert.ok(!warnings.some((line) => line.includes('ABC234')));
  } finally { db.close(); }
});

test('an unexpected failure returns a traceable incident code instead of silence', async () => {
  const log = logger();
  const actions = createRovoActions({
    agent: { action: async () => { throw new TypeError('internal detail that must not leak'); } },
    intelligence: { report: async () => { throw new TypeError('internal detail that must not leak'); } },
    logger: log,
  });

  const response = await actions['business-overview'](hosted(), forgeContext());
  assert.equal(response.ok, false);
  assert.equal(response.code, 'UNAVAILABLE');
  assert.ok(typeof response.incident === 'string' && response.incident.length > 0);
  assert.match(response.message, new RegExp(`incident ${response.incident}`));
  assert.doesNotMatch(response.message, /internal detail/);
  assert.ok(log.lines.some((line) => line.includes('"outcome":"failed"')
    && line.includes(`"incident":"${response.incident}"`)));
});

test('Rovo MCP tool calls work without a chat context object', async () => {
  const { actions, db } = await setup();
  try {
    // An external MCP client sends the declared inputs only.
    const response = await actions['enterprise-report']({ department: 'sales', period: 'monthly' },
      forgeContext());
    assert.equal(response.ok, true, JSON.stringify(response));
    assert.equal(response.data.department, 'sales');
    assert.ok(Array.isArray(response.data.dependencies));
  } finally { db.close(); }
});

test('English and Turkish workspaces receive the same facts in their language', async () => {
  const { actions, service, db } = await setup();
  try {
    await send(service, admin, { type: 'UPDATE_SETTINGS', patch: { language: 'tr' } });

    const turkish = await actions['business-overview'](hosted(), forgeContext());
    assert.equal(turkish.ok, true, JSON.stringify(turkish));
    assert.match(turkish.data.notes[0], /kayıtları/);
    assert.match(turkish.data.nextActions[0].action, /onaylanan|inceleyin/i);

    const report = await actions['executive-report'](hosted(), forgeContext());
    assert.equal(report.ok, true, JSON.stringify(report));
    assert.ok(report.data.sections.length >= 4);

    // Switching back to English keeps the same recorded values.
    await send(service, admin, { type: 'UPDATE_SETTINGS', patch: { language: 'en' } });
    const english = await actions['business-overview'](hosted(), forgeContext());
    assert.match(english.data.notes[0], /All counts cover only records visible/);
    assert.deepEqual(
      english.data.facts.organisation,
      turkish.data.facts.organisation,
      'translation must never change recorded facts',
    );
  } finally { db.close(); }
});

test('normalisation only reshapes obvious model artefacts', () => {
  assert.deepEqual(normalizeActionInputs('business-overview', hosted()), {});
  assert.deepEqual(normalizeActionInputs('enterprise-report', {
    context: {}, contextToken: 'x', orgId: 'y', department: ' FINANCE ', period: 'Weekly',
    workflowCode: '  WF-1  ', from: '   ',
  }), { department: 'finance', period: 'weekly', workflowCode: 'WF-1' });
  assert.deepEqual(normalizeActionInputs('simulate-scenario', {
    kind: 'DEADLINE', entityId: 'task-1', value: '12',
  }), { kind: 'deadline', entityId: 'task-1', value: 12 });
  assert.deepEqual(normalizeActionInputs('prepare-jira-task', {
    title: '  A task  ', project: 'DLV', priority: 'URGENT', createJiraIssue: 'false',
    dueDate: '  ', assignee: '',
  }), { title: 'A task', project: 'DLV', priority: 'urgent', createJiraIssue: false });
  // Non-numeric text is left for the schema to reject rather than coerced to NaN.
  assert.deepEqual(normalizeActionInputs('simulate-scenario', {
    kind: 'budget', entityId: 'd', value: 'many',
  }), { kind: 'budget', entityId: 'd', value: 'many' });
});
