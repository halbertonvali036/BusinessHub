import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { identity } from '../src/backend/access.js';
import { createRevisionRepository } from '../src/backend/repository.js';
import { storage } from './support/sqlite.js';

const admin = 'trusted-admin';
const finance = 'trusted-finance';
const marketing = 'trusted-marketing';
const hr = 'trusted-hr';
const ops = 'trusted-ops';
const sales = 'trusted-sales';
const setup = (service) => service.bootstrap(admin, async () => true);
const envelope = (revision, command, requestId = randomUUID()) => ({ requestId, revision, command });
const send = async (service, account, command) => {
  const context = await service.load(account);
  return service.mutate(account, envelope(context.revision, command));
};
const d = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const employee = (status = 'active') => ({
  name: 'Fictional Person', role: 'Planner', departmentId: 'marketing',
  email: `${status}@example.test`, location: 'Remote', status, startDate: d(-10), skills: [], utilization: 42,
});
const campaign = (ownerId, budget = 50) => ({
  name: 'Fictional launch', channel: 'Email', budget, startDate: d(1), endDate: d(30),
  ownerId, goal: 'Demonstrate an authorized workflow',
});
async function staffedInstallation(service) {
  await setup(service);
  for (const [account, role] of [[marketing, 'marketing'], [finance, 'finance'], [hr, 'hr'],
    [ops, 'operations'], [sales, 'sales'], ['reader', 'viewer']]) {
    await send(service, admin, { type: 'SET_ROLE', account, role });
  }
  await send(service, finance, { type: 'SET_DEPARTMENT_BUDGET', departmentId: 'marketing', amount: 100 });
  const result = await send(service, hr, { type: 'CREATE_EMPLOYEE', input: employee() });
  return result.workspace.employees[0].id;
}

test('bootstrap requires verified Jira administration; installations stay isolated', async () => {
  const a = storage();
  const b = storage();
  try {
    assert.throws(() => identity({ accountType: 'anonymous', accountId: 'claimed' }), { code: 'FORBIDDEN' });
    assert.throws(() => identity({ payload: { accountId: 'claimed' } }), { code: 'FORBIDDEN' });
    await assert.rejects(a.service.bootstrap('not-admin', async () => false), { code: 'FORBIDDEN' });
    await setup(a.service);
    await assert.rejects(a.service.bootstrap('other-admin', async () => true), { code: 'NO_ACCESS' });
    await assert.rejects(b.service.load(admin), { code: 'NOT_INITIALIZED' });
    await b.service.bootstrap('independent-admin', async () => true);
    await assert.rejects(b.service.load(admin), { code: 'NO_ACCESS' });
    assert.equal((await a.service.load(admin)).workspace.employees.length, 0);
  } finally { a.db.close(); b.db.close(); }
});

test('persistence across reopened database, safe repeated migrations, checkpoints and audit pagination', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'businesshub-'));
  const file = join(folder, 'shared.db');
  let fixture = storage(file);
  try {
    await setup(fixture.service);
    for (let index = 0; index < 52; index++) {
      await send(fixture.service, admin, { type: 'RENAME_DEPARTMENT', departmentId: 'marketing', name: `Marketing ${index}` });
    }
    await fixture.repo.compact();
    fixture.db.close();
    fixture = storage(file);
    fixture.migrate();
    const reopened = await fixture.service.load(admin);
    assert.equal(reopened.revision, 53);
    assert.equal(reopened.workspace.departments.find((x) => x.id === 'marketing').name, 'Marketing 51');
    const page = await fixture.service.audit(admin);
    assert.equal(page.items.length, 50);
    assert.equal((await fixture.service.audit(admin, page.next)).items.length, 3);
    assert.equal(fixture.db.prepare('SELECT changes FROM bh_revision WHERE revision = 1').get().changes, '{}');
  } finally { fixture.db.close(); rmSync(folder, { recursive: true, force: true }); }
});

test('RBAC and projections deny forged actors, employee information, finance and privilege changes', async () => {
  const { service, db } = storage();
  try {
    const id = await staffedInstallation(service);
    const context = await service.load(marketing);
    assert.equal(context.workspace.employees[0].email, '');
    assert.equal(context.workspace.transactions.length, 0);
    assert.equal((await service.load(hr)).workspace.employees[0].email, 'active@example.test');
    assert.equal((await service.load('reader')).workspace.employees.length, 0);
    await assert.rejects(send(service, marketing, { type: 'DELETE_EMPLOYEE', employeeId: id }), { code: 'FORBIDDEN' });
    await assert.rejects(send(service, marketing, { type: 'SET_ROLE', account: marketing, role: 'admin' }), { code: 'FORBIDDEN' });
    await assert.rejects(send(service, marketing, {
      type: 'CREATE_CAMPAIGN', input: campaign(id), actor: { id: admin, name: 'Untrusted' },
    }), { code: 'INVALID' });
    await assert.rejects(send(service, marketing, {
      type: 'CREATE_CAMPAIGN', input: campaign(id, 1.001),
    }), { code: 'INVALID' });
    await assert.rejects(service.audit(marketing), { code: 'FORBIDDEN' });
    await send(service, admin, { type: 'SET_ROLE', account: marketing, role: null });
    await assert.rejects(service.load(marketing), { code: 'NO_ACCESS' });
  } finally { db.close(); }
});

test('one financial approval wins a concurrent race; stale and duplicate requests are safe', async () => {
  const { service, db } = storage();
  try {
    const id = await staffedInstallation(service);
    const mutation = envelope((await service.load(marketing)).revision, { type: 'CREATE_CAMPAIGN', input: campaign(id, 60.01) });
    const repeated = await Promise.all([service.mutate(marketing, mutation), service.mutate(marketing, mutation)]);
    assert.equal(repeated[0].workspace.campaigns.length, 1);
    assert.equal(repeated[1].workspace.campaigns.length, 1);
    await assert.rejects(service.mutate(marketing, { ...mutation, command: {
      ...mutation.command, input: campaign(id, 60.02),
    } }), { code: 'CONFLICT' });
    await send(service, marketing, { type: 'CREATE_CAMPAIGN', input: campaign(id, 60.01) });
    const current = await service.load(finance);
    const requests = current.workspace.budgetRequests;
    const results = await Promise.allSettled(requests.map(({ id: requestId }) => service.mutate(finance,
      envelope(current.revision, { type: 'DECIDE_BUDGET', requestId, decision: 'approved', note: '' }))));
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
    const pending = (await service.load(finance)).workspace.budgetRequests.find((item) => item.status === 'pending');
    await assert.rejects(send(service, finance, { type: 'DECIDE_BUDGET', requestId: pending.id,
      decision: 'approved', note: '' }), { code: 'BUDGET_LIMIT' });
    await assert.rejects(send(service, finance, { type: 'DECIDE_BUDGET', requestId: pending.id,
      decision: 'rejected', note: '' }), { code: 'INVALID' });
    await send(service, finance, { type: 'DECIDE_BUDGET', requestId: pending.id,
      decision: 'rejected', note: 'Insufficient uncommitted budget' });
    const end = await service.load(finance);
    assert.deepEqual(end.workspace.budgetRequests.map((item) => item.status).sort(), ['approved', 'rejected']);
    assert.equal(end.workspace.workflows.find((item) => item.budgetRequestId === pending.id).status, 'rejected');
    assert.match(db.prepare('SELECT changes FROM bh_revision WHERE operation = ? LIMIT 1').get('CREATE_CAMPAIGN').changes,
      /"budget":6001/);
  } finally { db.close(); }
});

test('Finance → HR → Operations transitions validate staffing and settle completed and reopened tasks', async () => {
  const { service, db } = storage();
  try {
    const id = await staffedInstallation(service);
    const inactive = (await send(service, hr, { type: 'CREATE_EMPLOYEE', input: employee('on-leave') })).workspace.employees[0];
    const created = await send(service, marketing, { type: 'CREATE_CAMPAIGN', input: campaign(id) });
    const [workflow] = created.workspace.workflows;
    const assignment = { type: 'ASSIGN_WORKFLOW_TEAM', workflowId: workflow.id, employeeIds: [id] };
    await assert.rejects(send(service, hr, assignment), { code: 'INVALID' });
    await send(service, finance, { type: 'DECIDE_BUDGET', requestId: workflow.budgetRequestId, decision: 'approved', note: 'Approved' });
    await assert.rejects(send(service, hr, { ...assignment, employeeIds: [inactive.id] }), { code: 'INVALID' });
    await send(service, hr, assignment);
    const delivered = await send(service, ops, { type: 'CREATE_OPS_PLAN', workflowId: workflow.id,
      projectName: 'Launch', dueDate: d(20), taskTitles: ['Publish and verify'] });
    const [task] = delivered.workspace.tasks;
    assert.equal(task.assigneeId, id);
    const completed = await send(service, ops, { type: 'MOVE_TASK', taskId: task.id, status: 'done' });
    assert.equal(completed.workspace.projects[0].progress, 100);
    assert.equal(completed.workspace.workflows[0].status, 'completed');
    assert.equal(completed.workspace.campaigns[0].status, 'completed');
    const reopened = await send(service, ops, { type: 'MOVE_TASK', taskId: task.id, status: 'todo' });
    assert.equal(reopened.workspace.projects[0].progress, 0);
    assert.equal(reopened.workspace.workflows[0].status, 'in-flight');
    assert.equal((await service.load(marketing)).workspace.campaigns[0].status, 'active');
    assert.equal((await service.audit(admin)).items[0].actor, ops);
  } finally { db.close(); }
});

test('authorized fictional seed is idempotent and preferences and CRUD persist per role', async () => {
  const { service, db } = storage();
  try {
    await setup(service);
    const seed = envelope(1, { type: 'SEED_DEMO' });
    await service.mutate(admin, seed);
    await service.mutate(admin, seed);
    assert.equal((await send(service, admin, { type: 'SEED_DEMO' })).revision, 2);
    await send(service, admin, { type: 'SET_ROLE', account: 'reader', role: 'viewer' });
    await send(service, 'reader', { type: 'UPDATE_SETTINGS', patch: { theme: 'dark' } });
    assert.equal((await service.load('reader')).workspace.settings.theme, 'dark');
    assert.equal((await service.load(admin)).workspace.settings.theme, 'light');
    const record = (await send(service, admin, { type: 'CREATE_EMPLOYEE', input: employee() })).workspace.employees[0];
    await send(service, admin, { type: 'UPDATE_EMPLOYEE', employeeId: record.id, patch: { name: 'Edited Fictional Person' } });
    assert.equal((await service.load(admin)).workspace.employees[0].name, 'Edited Fictional Person');
    await send(service, admin, { type: 'DELETE_EMPLOYEE', employeeId: record.id });
    assert.ok(!(await service.load(admin)).workspace.employees.some((item) => item.id === record.id));
  } finally { db.close(); }
});

test('expense commitments are exact, finance posting is one-time, and restricted records stay private', async () => {
  const { service, db } = storage();
  try {
    await staffedInstallation(service);
    await send(service, finance, { type: 'SET_DEPARTMENT_BUDGET', departmentId: 'operations', amount: 1 });
    const first = await send(service, admin, {
      type: 'CREATE_EXPENSE_REQUEST', input: { title: 'Pilot materials', departmentId: 'operations', amount: 0.1 },
    });
    const requestId = first.workspace.budgetRequests[0].id;
    await assert.rejects(send(service, admin, { type: 'DECIDE_BUDGET', requestId, decision: 'approved', note: '' }), { code: 'INVALID' });
    const approved = await send(service, finance, { type: 'DECIDE_BUDGET', requestId, decision: 'approved', note: '' });
    assert.equal(approved.workspace.transactions[0].amount, 0.1);
    const transactionId = approved.workspace.transactions[0].id;
    await send(service, finance, { type: 'POST_TRANSACTION', transactionId });
    await assert.rejects(send(service, finance, { type: 'POST_TRANSACTION', transactionId }), { code: 'CONFLICT' });
    const draft = await send(service, finance, { type: 'CREATE_TRANSACTION', input: {
      date: d(), description: 'Pilot delivery', departmentId: 'operations',
      category: 'Materials', status: 'pending', reference: 'FIN-TEST-001', type: 'expense', amount: 0.2,
    } });
    const posted = await send(service, finance, { type: 'POST_TRANSACTION', transactionId: draft.workspace.transactions[0].id });
    assert.equal(posted.workspace.departments.find((item) => item.id === 'operations').spent, 0.3);
    assert.equal((await service.load(ops)).workspace.transactions.length, 0);
    assert.equal((await service.load(marketing)).workspace.budgetRequests.length, 0);
  } finally { db.close(); }
});

test('recruitment and CRM CRUD preserve linked records', async () => {
  const { service, db } = storage();
  try {
    const person = await staffedInstallation(service);
    const vacancy = (await send(service, hr, { type: 'CREATE_VACANCY', input: {
      title: 'Planner', departmentId: 'marketing', location: 'Remote',
      hiringManagerId: person, type: 'Full-time', status: 'open',
    } })).workspace.vacancies[0];
    const candidate = (await send(service, hr, { type: 'CREATE_CANDIDATE', input: {
      name: 'Example Applicant', email: 'applicant@example.test', role: 'Planner',
      vacancyId: vacancy.id, score: 75, stage: 'applied',
    } })).workspace.candidates[0];
    await assert.rejects(send(service, hr, { type: 'DELETE_VACANCY', vacancyId: vacancy.id }), { code: 'INVALID' });
    await send(service, hr, { type: 'MOVE_CANDIDATE', candidateId: candidate.id, stage: 'interview' });
    await send(service, hr, { type: 'DELETE_CANDIDATE', candidateId: candidate.id });
    const removed = await send(service, hr, { type: 'DELETE_VACANCY', vacancyId: vacancy.id });
    assert.equal(removed.workspace.vacancies.length, 0);
    const lead = await send(service, sales, { type: 'CREATE_LEAD', input: {
      name: 'Example Contact', company: 'Example Company', value: 10, source: 'Inbound', ownerId: person, stage: 'won',
    } });
    const customerId = lead.workspace.customers[0].id;
    assert.equal(customerId, lead.workspace.leads[0].customerId);
    const { workspace: { deals: [deal] } } = await send(service, sales, { type: 'CREATE_DEAL', input: {
      name: 'Renewal', customerId, value: 10, ownerId: person, probability: 10, stage: 'new', closeDate: d(30),
    } });
    await assert.rejects(send(service, sales, { type: 'DELETE_CUSTOMER', customerId }), { code: 'INVALID' });
    await send(service, sales, { type: 'DELETE_DEAL', dealId: deal.id });
    const deleted = await send(service, sales, { type: 'DELETE_CUSTOMER', customerId });
    assert.equal(deleted.workspace.leads[0].customerId, undefined);
  } finally { db.close(); }
});

test('a first read on a new installation creates the schema instead of failing', async () => {
  // Reproduces the fresh-site defect: migrate() runs from initialise and the
  // hourly trigger, so without healing the very first read hits a table that
  // does not exist and surfaces as a generic storage failure.
  const store = storage(':memory:', { migrated: false });
  try {
    await assert.rejects(store.repo.read(), /no such table/i,
      'the fixture must start without the revision table');

    // The healed read reports an uninitialised workspace, which is the state
    // the setup screen expects, rather than an unexplained storage error.
    await assert.rejects(store.service.load(admin), { code: 'NOT_INITIALIZED' });
    assert.equal(await store.repo.read(), null, 'the schema now exists and is empty');

    const session = await setup(store.service);
    assert.equal(session.revision, 1);
    assert.equal(session.role, 'admin');
  } finally { store.db.close(); }
});

test('an unhealable missing schema reports a transient setup message, not a raw error', async () => {
  const store = storage(':memory:', { migrated: false });
  try {
    // No ensureSchema: the bounded retry is exhausted immediately.
    const bare = createRevisionRepository(store.sql);
    await assert.rejects(bare.load(), (error) => {
      assert.equal(error.code, 'UNAVAILABLE');
      assert.match(error.message, /finishing setup on this site/);
      return true;
    });
  } finally { store.db.close(); }
});

test('repeated and concurrent initialise calls never duplicate the workspace or administrator', async () => {
  const store = storage();
  try {
    const first = await setup(store.service);
    assert.equal(first.revision, 1);

    // A second press of the setup button, and two presses racing each other,
    // must all return the same revision 1 workspace with one administrator.
    const again = await setup(store.service);
    assert.equal(again.revision, 1);
    const raced = await Promise.all([setup(store.service), setup(store.service)]);
    assert.deepEqual(raced.map((item) => item.revision), [1, 1]);

    const entry = await store.repo.load();
    const members = Object.values(entry.state.members);
    assert.equal(entry.revision, 1);
    assert.deepEqual(members, [{ account: admin, role: 'admin' }]);
    assert.equal(members.filter((item) => item.role === 'admin').length, 1);

    // A different Jira administrator pressing setup on an existing workspace is
    // refused rather than silently granted a second administrator membership.
    await assert.rejects(store.service.bootstrap('second-jira-admin', async () => true),
      { code: 'NO_ACCESS' });
    const after = await store.repo.load();
    assert.equal(after.revision, 1);
    assert.deepEqual(Object.values(after.state.members), [{ account: admin, role: 'admin' }]);
  } finally { store.db.close(); }
});
