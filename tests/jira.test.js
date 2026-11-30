import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createJiraApi, LINK_PROPERTY } from '../src/backend/jira/api.js';
import { createJiraService } from '../src/backend/jira/service.js';
import { storage } from './support/sqlite.js';

const admin = 'jira-test-admin';
const finance = 'jira-test-finance';
const operations = 'jira-test-operations';
const send = async (service, who, command) => service.mutate(who, {
  requestId: randomUUID(), revision: (await service.load(who)).revision, command,
});
const date = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const project = { id: '10001', key: 'DLV', name: 'Delivery' };
const issueType = { id: '10002', name: 'Task', subtask: false };
const typeMeta = [
  { fieldId: 'summary', required: true }, { fieldId: 'labels' }, { fieldId: 'description' },
  { fieldId: 'priority', allowedValues: [{ id: '2', name: 'High' }] },
  { fieldId: 'assignee' }, { fieldId: 'duedate' },
];

function jiraFixture() {
  const c = {
    denied: new Set(), hideIssue: false, createOutcome: 'success', indexVisible: true,
    issues: new Map(), calls: [], clock: Date.now(), createCount: 0,
  };
  const snapshot = (category, name, id) => ({ id, name, statusCategory: { key: category } });
  const todo = snapshot('new', 'To Do', '1');
  const done = snapshot('done', 'Done', '3');
  const json = (value, status = 200) => Response.json(value, { status });
  function setStatus(issue, status) {
    issue.fields.status = status;
    issue.fields.updated = new Date(++c.clock).toISOString();
  }
  c.reopen = (id) => setStatus(c.issues.get(id), todo);
  c.api = createJiraApi(async (safeRoute, options) => {
    const { pathname, searchParams } = new URL(safeRoute.value, 'https://fake-jira.invalid');
    const body = options.body ? JSON.parse(options.body) : undefined;
    c.calls.push({ pathname, params: Object.fromEntries(searchParams), method: options.method, body });
    if (pathname.endsWith('/mypermissions')) {
      assert.equal(searchParams.get('projectId'), project.id);
      return json({ permissions: Object.fromEntries(searchParams.get('permissions').split(',').map(
        (key) => [key, { havePermission: !c.denied.has(key) }],
      )) });
    }
    if (pathname.endsWith('/project/search')) {
      return json({ values: [project], maxResults: 25, total: 1, isLast: true, startAt: 0 });
    }
    if (pathname.endsWith(`/project/${project.id}`)) return json(project);
    if (pathname.endsWith(`/createmeta/${project.id}/issuetypes`)) {
      return json({ issueTypes: [issueType, { id: '10003', subtask: true }], startAt: 0, maxResults: 50, total: 2 });
    }
    if (pathname.endsWith(`/createmeta/${project.id}/issuetypes/${issueType.id}`)) {
      if (searchParams.get('startAt') === '0') return json({ fields: typeMeta.slice(0, 3), maxResults: 3, startAt: 0, total: 6 });
      return json({ fields: typeMeta.slice(3), maxResults: 3, startAt: 3, total: 6 });
    }
    if (pathname.endsWith('/user/assignable/search')) {
      assert.equal(searchParams.get('project'), project.id);
      return json([
        { accountId: 'eligible-jira-user', displayName: 'Eligible User', active: true, emailAddress: 'not-returned@example.test' },
        { accountId: 'inactive-jira-user', displayName: 'Inactive User', active: false },
      ]);
    }
    if (pathname.endsWith('/issue') && options.method === 'POST') {
      c.createCount++;
      if (c.createOutcome === 'reject') return json({ errorMessages: ['Sensitive Jira details'] }, 400);
      const id = String(20000 + c.issues.size + 1);
      const key = `DLV-${c.issues.size + 1}`;
      const issue = {
        id, key, fields: { project, status: todo, updated: new Date(++c.clock).toISOString(), labels: body.fields.labels },
        properties: Object.fromEntries(body.properties.map(({ key: k, value }) => [k, value])),
      };
      c.issues.set(id, issue);
      if (c.createOutcome === 'timeout') throw new Error('Simulated network failure after Jira accepted the issue');
      return json({ id, key }, 201);
    }
    if (pathname.endsWith('/search/jql')) {
      assert.match(body.jql, /^project = 10001 AND labels = "bh-[a-f0-9]{32}"$/);
      const marker = body.jql.match(/"(.*)"/)[1];
      return json({ issues: c.indexVisible ? Array.from(c.issues.values())
        .filter((issue) => issue.fields.labels.includes(marker)).map(({ id }) => ({ id })) : [], isLast: true });
    }
    const match = pathname.match(/^\/rest\/api\/3\/issue\/(\d+)(\/transitions)?$/);
    if (match) {
      const issue = c.issues.get(match[1]);
      if (!issue || c.hideIssue) return json({}, 404);
      if (match[2] && options.method === 'GET') {
        return json({ transitions: [
          { id: '31', name: 'Complete work', to: done },
          { id: '11', name: 'Reopen work', to: todo },
          { id: '43', name: 'Requires a reason', to: done, hasScreen: true, fields: { reason: { required: true } } },
        ] });
      }
      if (match[2] && options.method === 'POST') {
        setStatus(issue, body.transition.id === '31' ? done : todo);
        return new Response(null, { status: 204 });
      }
      return json(issue);
    }
    throw new Error(`Unexpected Jira fixture route: ${pathname}`);
  });
  return c;
}

async function setup(service) {
  await service.bootstrap(admin, async () => true);
  await send(service, admin, { type: 'SET_ROLE', account: finance, role: 'finance' });
  await send(service, admin, { type: 'SET_ROLE', account: operations, role: 'operations' });
  await send(service, finance, { type: 'SET_DEPARTMENT_BUDGET', departmentId: 'marketing', amount: 2500 });
  const { workspace } = await send(service, admin, { type: 'CREATE_EMPLOYEE', input: {
    name: 'Fictional Staff', role: 'Planner', departmentId: 'marketing', email: 'staff@example.test',
    location: 'Remote', status: 'active', startDate: date(-5), skills: [], utilization: 10,
  } });
  const ownerId = workspace.employees[0].id;
  const campaign = await send(service, admin, { type: 'CREATE_CAMPAIGN', input: {
    name: 'Campaign demo', channel: 'Email', budget: 100, startDate: date(0), endDate: date(15),
    ownerId, goal: 'Validate Jira workflow synchronization',
  } });
  const workflow = campaign.workspace.workflows[0];
  await send(service, finance, { type: 'DECIDE_BUDGET', requestId: workflow.budgetRequestId, decision: 'approved', note: '' });
  await send(service, admin, { type: 'ASSIGN_WORKFLOW_TEAM', workflowId: workflow.id, employeeIds: [ownerId] });
  const delivery = await send(service, operations, { type: 'CREATE_OPS_PLAN', workflowId: workflow.id,
    taskTitles: ['Publish the story'], projectName: 'Launch', dueDate: date(10) });
  const { id: taskId, projectId, dueDate } = delivery.workspace.tasks[0];
  await send(service, operations, { type: 'UPDATE_TASK', taskId, patch: { description: 'Plain text\nSecond line' } });
  return { taskId, projectId, dueDate };
}

test('Jira project selection, eligible assignees, issue creation and transitions persist the cross-department workflow', async () => {
  const { repo, service, db } = storage();
  const remote = jiraFixture();
  const integration = createJiraService(repo, remote.api);
  try {
    const { taskId, projectId, dueDate } = await setup(service);
    await assert.rejects(integration.projects(finance, {}), { code: 'FORBIDDEN' });
    assert.equal(remote.calls.length, 0);
    assert.equal((await integration.projects(operations, { query: 'Delivery' })).projects[0].key, 'DLV');
    assert.deepEqual((await integration.types(operations, { jiraProjectId: project.id })).types.map((item) => item.id), [issueType.id]);
    remote.denied.add('CREATE_ISSUES');
    await assert.rejects(integration.connect(operations, { projectId, jiraProjectId: project.id, issueTypeId: issueType.id }), { code: 'FORBIDDEN' });
    remote.denied.clear();
    await integration.connect(operations, { projectId, jiraProjectId: project.id, issueTypeId: issueType.id });
    const options = await integration.options(operations, { taskId });
    assert.deepEqual(options.priorities, [{ id: '2', name: 'High' }]);
    assert.equal(options.dueDate, true);
    assert.deepEqual(await integration.assignees(operations, { taskId, query: 'Eligible' }),
      [{ accountId: 'eligible-jira-user', name: 'Eligible User' }]);
    await assert.rejects(integration.create(operations, { taskId, assignee: 'inactive-jira-user' }), { code: 'INVALID' });
    assert.equal(remote.createCount, 0);
    const payload = { taskId, priorityId: '2', assignee: 'eligible-jira-user' };
    const concurrent = await Promise.allSettled([integration.create(operations, payload), integration.create(operations, payload)]);
    assert.ok(concurrent.some(({ status }) => status === 'fulfilled'));
    const link = await integration.create(operations, payload);
    assert.equal(link.key, 'DLV-1');
    assert.equal(remote.createCount, 1);
    const posted = remote.calls.find((call) => call.pathname.endsWith('/issue') && call.method === 'POST').body;
    assert.equal(posted.fields.summary, 'Publish the story');
    assert.equal(posted.fields.duedate, dueDate);
    assert.deepEqual(posted.fields.assignee, { accountId: 'eligible-jira-user' });
    assert.deepEqual(posted.fields.priority, { id: '2' });
    assert.deepEqual(posted.fields.description.content.map(({ content }) => content[0].text), ['Plain text', 'Second line']);
    assert.equal(posted.properties[0].value.marker, posted.fields.labels[0]);
    assert.equal((await repo.load()).state.workspace.tasks[0].jiraIssue.id, link.id);
    const projection = (await service.load(operations)).workspace.tasks[0];
    assert.equal(projection.jiraState, 'linked');
    assert.equal(projection.jiraIssue, undefined);
    await assert.rejects(send(service, operations, { type: 'MOVE_TASK', taskId, status: 'done' }), { code: 'INVALID' });
    await assert.rejects(send(service, operations, { type: 'DELETE_TASK', taskId }), { code: 'INVALID' });
    remote.hideIssue = true;
    await assert.rejects(integration.inspect(operations, { taskId }), { code: 'JIRA_ERROR' });
    remote.hideIssue = false;
    const inspection = await integration.inspect(operations, { taskId });
    assert.equal(inspection.link.statusName, 'To Do');
    assert.deepEqual(inspection.transitions.map(({ id }) => id), ['31']);
    const transition = { taskId, transitionId: '31', fromStatusId: link.statusId, fromUpdatedAt: link.updatedAt };
    remote.denied.add('TRANSITION_ISSUES');
    await assert.rejects(integration.transition(operations, transition), { code: 'FORBIDDEN' });
    remote.denied.clear();
    await integration.transition(operations, transition);
    const completed = (await service.load(operations)).workspace;
    assert.equal(completed.projects[0].progress, 100);
    assert.equal(completed.workflows[0].status, 'completed');
    assert.equal(completed.campaigns[0].status, 'completed');
    await assert.rejects(integration.transition(operations, transition), { code: 'CONFLICT' });
    remote.reopen(link.id);
    assert.equal((await integration.inspect(operations, { taskId })).inSync, false);
    await integration.sync(operations, { taskId });
    const reopened = (await service.load(operations)).workspace;
    assert.equal(reopened.tasks[0].status, 'todo');
    assert.equal(reopened.projects[0].progress, 0);
    assert.equal(reopened.workflows[0].status, 'in-flight');
    assert.equal(reopened.campaigns[0].status, 'active');
    assert.equal((await service.audit(admin)).items[0].operation, 'JIRA_PULL_STATUS');
  } finally { db.close(); }
});

test('unconfirmed creation never resends; delayed search verifies the marker before recovering', async () => {
  const { repo, service, db } = storage();
  const remote = jiraFixture();
  const integration = createJiraService(repo, remote.api);
  try {
    const { taskId, projectId } = await setup(service);
    await integration.connect(operations, { projectId, jiraProjectId: project.id, issueTypeId: issueType.id });
    remote.createOutcome = 'timeout';
    await assert.rejects(integration.create(operations, { taskId }), { code: 'JIRA_PENDING' });
    assert.equal((await service.load(operations)).workspace.tasks[0].jiraState, 'pending');
    assert.equal((await service.load(operations)).workspace.tasks[0].jiraPending, undefined);
    remote.indexVisible = false;
    await assert.rejects(integration.recover(operations, { taskId }), { code: 'JIRA_PENDING' });
    await assert.rejects(integration.create(operations, { taskId }), { code: 'JIRA_PENDING' });
    remote.indexVisible = true;
    const issue = remote.issues.values().next().value;
    const marker = issue.properties[LINK_PROPERTY];
    delete issue.properties[LINK_PROPERTY];
    await assert.rejects(integration.recover(operations, { taskId }), { code: 'JIRA_CONFLICT' });
    issue.properties[LINK_PROPERTY] = marker;
    assert.equal((await integration.recover(operations, { taskId })).id, issue.id);
    assert.equal(remote.createCount, 1);
    assert.equal((await repo.load()).state.workspace.tasks[0].jiraPending, undefined);
  } finally { db.close(); }
});

test('definitive Jira rejection allows correction; acknowledged issues recover without search', async () => {
  const { repo, service, db } = storage();
  const remote = jiraFixture();
  const integration = createJiraService(repo, remote.api);
  try {
    const { taskId, projectId } = await setup(service);
    await integration.connect(operations, { projectId, jiraProjectId: project.id, issueTypeId: issueType.id });
    remote.createOutcome = 'reject';
    await assert.rejects(integration.create(operations, { taskId }), /Jira rejected the request/);
    assert.equal((await service.load(operations)).workspace.tasks[0].jiraState, 'unlinked');
    remote.createOutcome = 'success';
    remote.hideIssue = true;
    await assert.rejects(integration.create(operations, { taskId }), { code: 'JIRA_ERROR' });
    assert.ok((await repo.load()).state.workspace.tasks[0].jiraPending.issueId);
    remote.hideIssue = false;
    remote.indexVisible = false;
    assert.equal((await integration.recover(operations, { taskId })).key, 'DLV-1');
    assert.equal(remote.createCount, 2);
    assert.equal(remote.issues.size, 1);
    assert.ok(!remote.calls.some((call) => call.pathname.endsWith('/search/jql')));
  } finally { db.close(); }
});
