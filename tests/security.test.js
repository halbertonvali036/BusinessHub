import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { identity } from '../src/backend/access.js';
import { storage } from './support/sqlite.js';

const admin = 'security-admin';
const marketing = 'security-marketing';
const finance = 'security-finance';

const envelope = (revision, command) => ({ requestId: randomUUID(), revision, command });
const send = async (service, account, command) => service.mutate(account,
  envelope((await service.load(account)).revision, command));

const audit = (operation) => ({
  key: randomUUID(), fingerprint: `fingerprint-${operation}`, actor: admin,
  operation, subject: '', timestamp: new Date().toISOString(),
});

test('identity accepts only licensed human Atlassian callers', () => {
  // Non-human and unauthenticated identities are refused even when they carry
  // a plausible account ID. The value must come from trusted Forge context.
  for (const accountType of ['anonymous', 'customer', 'unlicensed', 'app']) {
    assert.throws(() => identity({ accountId: 'claimed-account', accountType }),
      { code: 'FORBIDDEN' }, `${accountType} must not be accepted`);
  }
  assert.throws(() => identity({ payload: { accountId: 'claimed-account' } }), { code: 'FORBIDDEN' });
  assert.throws(() => identity({ accountId: '' }), { code: 'FORBIDDEN' });
  assert.throws(() => identity({ accountId: 'x'.repeat(129) }), { code: 'FORBIDDEN' });

  // Licensed user types still work, including a context that omits accountType
  // (Forge resolver context always supplies accountId).
  assert.equal(identity({ accountId: 'user-1', accountType: 'atlassian' }), 'user-1');
  assert.equal(identity({ accountId: 'user-2', accountType: 'user' }), 'user-2');
  assert.equal(identity({ accountId: 'user-3' }), 'user-3');
});

test('an over-capacity workspace can shrink through deletions but cannot grow', async () => {
  const { db, repo } = storage();
  try {
    // Simulate an installation that is already over the 600 kB envelope, as
    // could happen after a limit change or a legacy write. Inserting directly
    // bypasses the repository's own guard, exactly like pre-existing rows.
    const oversized = 'x'.repeat(700_000);
    const state = {
      workspace: { meta: { version: 1 }, departments: [
        { id: 'marketing', budget: 0, spent: 0, description: oversized },
      ] },
      members: {},
      roleHistory: [],
    };
    db.prepare(`INSERT INTO bh_revision
      (revision, request_key, fingerprint, actor, operation, subject, recorded_at, checkpoint, changes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(1, 'legacy-bootstrap', 'legacy', admin, 'BOOTSTRAP', '', new Date().toISOString(), 1,
        JSON.stringify(state));

    const previous = await repo.load();
    assert.equal(previous.revision, 1);

    // Growing the aggregate is still refused.
    await assert.rejects(repo.commit(previous, {
      ...previous.state,
      workspace: { ...previous.state.workspace, departments: [
        { id: 'marketing', budget: 0, spent: 0, description: `${oversized}x` },
      ] },
    }, audit('RENAME_DEPARTMENT')), { code: 'CAPACITY' });

    // Deleting the oversized record makes the aggregate smaller, so recovery is
    // allowed and becomes a durable checkpoint.
    const revision = await repo.commit(previous, {
      ...previous.state,
      workspace: { ...previous.state.workspace, departments: [] },
    }, audit('DELETE_CAMPAIGN'));
    assert.equal(revision, 2);

    const reloaded = await repo.load();
    assert.equal(reloaded.revision, 2);
    assert.deepEqual(reloaded.state.workspace.departments, []);
    assert.equal(db.prepare('SELECT checkpoint FROM bh_revision WHERE revision = 2').get().checkpoint, 1);
  } finally { db.close(); }
});

test('settings escalation and cross-department notification changes are rejected', async () => {
  const { service, db } = storage();
  try {
    await service.bootstrap(admin, async () => true);
    await send(service, admin, { type: 'SET_ROLE', account: marketing, role: 'marketing' });
    await send(service, admin, { type: 'SET_ROLE', account: finance, role: 'finance' });

    // Only an administrator can change organisation-wide settings; forwarding
    // the field from a non-admin member must not be treated as a preference.
    await assert.rejects(send(service, marketing, {
      type: 'UPDATE_SETTINGS', patch: { orgName: 'Renamed by marketing' },
    }), { code: 'FORBIDDEN' });
    assert.equal((await service.load(admin)).workspace.settings.orgName, 'BusinessHub');

    // Personal preferences are still allowed for any member.
    await send(service, marketing, { type: 'UPDATE_SETTINGS', patch: { theme: 'dark' } });
    assert.equal((await service.load(marketing)).workspace.settings.theme, 'dark');
    assert.equal((await service.load(admin)).workspace.settings.theme, 'light');

    // Seed fictional notifications, then confirm a department manager cannot
    // mark another department's notification as read.
    await send(service, admin, { type: 'SEED_DEMO' });
    const financeNotification = (await service.load(admin)).workspace.notifications
      .find((item) => item.departmentId === 'finance');
    assert.ok(financeNotification, 'seed data should include a finance notification');
    await assert.rejects(send(service, marketing, {
      type: 'MARK_NOTIFICATION_READ', notificationId: financeNotification.id,
    }), { code: 'NOT_FOUND' });

    // A mark-all only records IDs the caller can actually see.
    const marked = await send(service, marketing, { type: 'MARK_ALL_NOTIFICATIONS_READ' });
    const visible = marked.workspace.notifications;
    assert.ok(visible.every((item) => item.read));
  } finally { db.close(); }
});

test('idempotency keys are scoped per account and replay without duplicate records', async () => {
  const { service, db } = storage();
  try {
    await service.bootstrap(admin, async () => true);
    for (const [account, role] of [[marketing, 'marketing'], [finance, 'finance']]) {
      await send(service, admin, { type: 'SET_ROLE', account, role });
    }
    await send(service, finance, { type: 'SET_DEPARTMENT_BUDGET', departmentId: 'marketing', amount: 500 });
    const employee = (await send(service, admin, {
      type: 'CREATE_EMPLOYEE',
      input: {
        name: 'Seed Owner', role: 'Planner', departmentId: 'marketing', email: 'owner@example.test',
        location: 'Remote', status: 'active', startDate: '2020-01-01', skills: [], utilization: 10,
      },
    })).workspace.employees[0];
    const campaign = {
      name: 'Idempotent launch', channel: 'Email', budget: 40,
      startDate: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
      endDate: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
      ownerId: employee.id, goal: 'Prove idempotency is per account',
    };

    const revision = (await service.load(marketing)).revision;
    const requestId = randomUUID();
    const first = await service.mutate(marketing, { requestId, revision, command: { type: 'CREATE_CAMPAIGN', input: campaign } });
    // The same request ID replayed by the same account returns current state and
    // does not create a second campaign.
    const replay = await service.mutate(marketing, { requestId, revision, command: { type: 'CREATE_CAMPAIGN', input: campaign } });
    assert.equal(replay.revision, first.revision);
    assert.equal(replay.workspace.campaigns.filter((item) => item.name === campaign.name).length, 1);

    // Reusing that request ID for a different command is a conflict.
    await assert.rejects(service.mutate(marketing, { requestId, revision, command: {
      type: 'CREATE_CAMPAIGN', input: { ...campaign, budget: 41 },
    } }), { code: 'CONFLICT' });

    // The identical request ID used by a different account is a separate key,
    // so it cannot hijack or observe the first account's request.
    const financeRevision = (await service.load(finance)).revision;
    await assert.rejects(service.mutate(finance, { requestId, revision: financeRevision, command: {
      type: 'CREATE_CAMPAIGN', input: campaign,
    } }), { code: 'FORBIDDEN' });
  } finally { db.close(); }
});
