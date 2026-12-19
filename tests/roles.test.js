import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { storage } from './support/sqlite.js';
import { roles, memberKey } from '../src/backend/access.js';
import { createWorkspaceService } from '../src/backend/service.js';
import { createRoleConsole, permissions } from '../src/backend/roles.js';
import { createAgentService } from '../src/backend/agent/service.js';
import { createDirectory } from '../src/backend/directory.js';
import { canOpenRoute } from '../static/hello-world/src/config/navigation.ts';
import { buildStages } from '../static/hello-world/src/components/workflow/WorkflowTimeline.tsx';
import { formatCurrency } from '../static/hello-world/src/utils/format.ts';

const admin = 'roles-admin';
async function send(service, account, command) {
  return service.mutate(account, {
    requestId: randomUUID(), revision: (await service.load(account)).revision, command,
  });
}

async function fixture() {
  const store = storage();
  await store.service.bootstrap(admin, async () => true);
  for (const role of roles.filter((role) => role !== 'admin')) {
    await send(store.service, admin, { type: 'SET_ROLE', account: `user-${role}`, role });
  }
  await send(store.service, admin, { type: 'SEED_DEMO' });
  let directoryCalls = 0;
  const console = createRoleConsole({
    service: store.service,
    directory: { search: async () => {
      directoryCalls++;
      return { users: [{ accountId: 'eligible', displayName: 'Eligible User' }], next: null };
    } },
  });
  return { ...store, console, directoryCalls: () => directoryCalls };
}

test('all eight role dashboards match navigation and permitted statistics', async () => {
  const store = await fixture();
  try {
    for (const role of roles) {
      const account = role === 'admin' ? admin : `user-${role}`;
      const result = await store.console.load(account, {});
      assert.equal(result.role, role);
      assert.equal(result.preview, false);
      for (const route of ['overview', 'hr', 'marketing', 'finance', 'sales', 'operations', 'workflows', 'ai', 'settings']) {
        assert.equal(result.permissions.navigation.includes(route), canOpenRoute(role, route), `${role}: ${route}`);
      }
      const labels = result.dashboard.stats.map((stat) => stat.label);
      assert.equal(labels.includes('Pending leave requests'), ['admin', 'hr'].includes(role));
      assert.equal(labels.includes('Department budget (USD)'), ['admin', 'finance'].includes(role));
      assert.equal(labels.includes('Customers'), ['admin', 'sales'].includes(role));
      assert.equal(labels.includes('Open tasks'), ['admin', 'operations'].includes(role));
      assert.equal(result.permissions.commands.includes('SET_ROLE'), role === 'admin');
      assert.equal(result.permissions.commands.includes('SET_MEMBER_DEPARTMENT'), role === 'admin');
    }
    assert.deepEqual((await store.console.load('user-viewer', {})).dashboard.stats, []);
    assert.deepEqual((await store.console.load('user-employee', {})).dashboard.stats, []);
  } finally { store.db.close(); }
});

test('administrator preview produces real role projections without persisting or impersonating', async () => {
  const store = await fixture();
  try {
    const before = await store.repo.load();
    for (const role of roles) {
      const snapshot = await store.service.preview(admin, role);
      assert.equal(snapshot.accountId, admin);
      assert.equal(snapshot.actualRole, 'admin');
      assert.equal(snapshot.readOnly, true);
      assert.equal(snapshot.role, role);
      if (role !== 'admin') {
        const actual = await store.service.load(`user-${role}`);
        for (const key of ['employees', 'campaigns', 'transactions', 'customers', 'tasks', 'leaveRequests']) {
          assert.deepEqual(snapshot.workspace[key], actual.workspace[key], `${role}: ${key}`);
        }
      }
      const screen = await store.console.load(admin, { previewRole: role });
      assert.equal(screen.preview, true);
      assert.equal(screen.readOnly, true);
      assert.deepEqual(screen.permissions, permissions(role));
    }
    assert.deepEqual(await store.repo.load(), before);
    assert.equal((await store.service.load(admin)).role, 'admin');
    await assert.rejects(store.console.load(admin, { previewRole: 'superadmin' }), { code: 'INVALID' });
    await assert.rejects(store.console.load(admin, { previewRole: 'hr', account: 'someone-else' }), { code: 'INVALID' });
  } finally { store.db.close(); }
});

test('every non-admin is denied direct console administration and preview calls', async () => {
  const store = await fixture();
  try {
    for (const role of roles.filter((value) => value !== 'admin')) {
      const account = `user-${role}`;
      await assert.rejects(store.console.load(account, { previewRole: 'admin' }), { code: 'FORBIDDEN' });
      await assert.rejects(store.console.search(account, { query: 'Eligible' }), { code: 'FORBIDDEN' });
      await assert.rejects(store.console.members(account), { code: 'FORBIDDEN' });
      await assert.rejects(store.console.history(account), { code: 'FORBIDDEN' });
      await assert.rejects(store.console.save(account, {}), { code: 'FORBIDDEN' });
      await assert.rejects(send(store.service, account, {
        type: 'SET_MEMBER_DEPARTMENT', account, departmentId: 'finance',
      }), { code: 'FORBIDDEN' });
    }
    assert.equal(store.directoryCalls(), 0);
    await assert.rejects(store.console.load('outsider'), { code: 'NO_ACCESS' });
  } finally { store.db.close(); }
});

test('role and department changes are atomic, idempotent, audited and survive compaction', async () => {
  const store = await fixture();
  try {
    const request = {
      requestId: randomUUID(), revision: (await store.service.load(admin)).revision,
      command: { type: 'SET_ROLE', account: 'eligible', role: 'employee', departmentId: 'finance' },
    };
    await store.console.save(admin, request);
    await store.console.save(admin, request);
    const assigned = (await store.console.members(admin, { role: 'employee', departmentId: 'finance', query: 'elig' }))[0];
    assert.equal(assigned.account, 'eligible');
    assert.equal(assigned.permissions.navigation.includes('finance'), false);
    assert.equal((await store.service.load('eligible')).workspace.transactions.length, 0);
    assert.equal((await store.console.history(admin, { account: 'eligible' })).length, 1);
    await send(store.service, admin, { type: 'SET_MEMBER_DEPARTMENT', account: 'eligible', departmentId: 'hr' });
    await send(store.service, admin, { type: 'SET_ROLE', account: 'eligible', role: 'marketing' });
    const updated = (await store.console.members(admin, { query: 'eligible' }))[0];
    assert.equal(updated.departmentId, 'hr');
    assert.equal(updated.role, 'marketing');
    assert.equal(updated.permissions.navigation.includes('hr'), false);
    await send(store.service, admin, { type: 'SET_ROLE', account: 'eligible', role: null });
    await assert.rejects(store.service.load('eligible'), { code: 'NO_ACCESS' });
    await store.repo.compact();
    const history = await store.console.history(admin, { account: 'eligible' });
    assert.equal(history.length, 4);
    assert.equal(history[0].previousRole, 'marketing');
    assert.equal(history[0].role, null);
    assert.equal(history[0].actor, admin);
    assert.equal(history[3].previousRole, null);
    assert.equal(history[3].departmentId, 'finance');
    assert.equal((await store.service.audit(admin)).items[0].operation, 'SET_ROLE');
    await assert.rejects(store.console.save(admin, { ...request, previewRole: 'finance' }), { code: 'INVALID' });
  } finally { store.db.close(); }
});

test('eligibility is enforced in the shared mutation service and directory lookup is admin-only', async () => {
  const store = await fixture();
  try {
    let calls = 0;
    const restricted = createWorkspaceService(store.repo, { eligibleUser: async () => { calls++; return false; } });
    await assert.rejects(send(restricted, admin, { type: 'SET_ROLE', account: 'inactive', role: 'admin' }), { code: 'FORBIDDEN' });
    assert.equal(calls, 1);
    await assert.rejects(send(restricted, 'user-employee', { type: 'SET_ROLE', account: 'inactive', role: 'admin' }), { code: 'FORBIDDEN' });
    assert.equal(calls, 1);
    const failClosed = createWorkspaceService(store.repo);
    await assert.rejects(send(failClosed, admin, { type: 'SET_ROLE', account: 'unknown', role: 'viewer' }), { code: 'FORBIDDEN' });
    await assert.rejects(store.console.search(admin, { query: 'a' }), { code: 'INVALID' });
    assert.equal((await store.console.search(admin, { query: 'Eligible' })).users.length, 1);
  } finally { store.db.close(); }
});

test('self-demotion and concurrent cross-demotions cannot remove all administrators', async () => {
  const store = await fixture();
  try {
    await assert.rejects(send(store.service, admin, { type: 'SET_ROLE', account: admin, role: null }), { code: 'INVALID' });
    assert.equal((await store.service.load(admin)).role, 'admin');
    await send(store.service, admin, { type: 'SET_ROLE', account: 'second-admin', role: 'admin' });
    const revision = (await store.service.load(admin)).revision;
    const result = await Promise.allSettled([
      store.service.mutate(admin, { revision, requestId: randomUUID(),
        command: { type: 'SET_ROLE', account: 'second-admin', role: 'viewer' } }),
      store.service.mutate('second-admin', { revision, requestId: randomUUID(),
        command: { type: 'SET_ROLE', account: admin, role: 'viewer' } }),
    ]);
    assert.equal(result.filter((item) => item.status === 'fulfilled').length, 1);
    assert.equal(Object.values((await store.repo.load()).state.members).filter((member) => member.role === 'admin').length, 1);
  } finally { store.db.close(); }
});

test('preview does not alter Rovo authorization and remains installation-isolated', async () => {
  const first = await fixture();
  const second = storage();
  try {
    await second.service.bootstrap('different-admin', async () => true);
    await assert.rejects(second.service.preview(admin, 'admin'), { code: 'FORBIDDEN' });
    const agent = createAgentService({ service: first.service, confirmations: first.confirmations, jira: {} });
    await first.console.load(admin, { previewRole: 'viewer' });
    assert.equal((await agent.insights(admin, {})).role, 'admin');
    const finance = await agent.insights('user-finance', {});
    assert.equal(finance.facts.sales, undefined);
    assert.equal((await first.repo.load()).state.members[memberKey(admin)].role, 'admin');
  } finally { first.db.close(); second.db.close(); }
});

test('every department denies direct mutations by all other non-admin roles', async () => {
  const store = await fixture();
  try {
    const operations = {
      hr: { type: 'DELETE_EMPLOYEE', employeeId: 'missing' },
      marketing: { type: 'DELETE_CAMPAIGN', campaignId: 'missing' },
      finance: { type: 'SET_DEPARTMENT_BUDGET', departmentId: 'finance', amount: 1 },
      sales: { type: 'DELETE_CUSTOMER', customerId: 'missing' },
      operations: { type: 'DELETE_TASK', taskId: 'missing' },
    };
    const before = (await store.service.load(admin)).revision;
    for (const role of roles.filter((value) => value !== 'admin')) {
      for (const [owner, command] of Object.entries(operations)) {
        if (owner === role) continue;
        await assert.rejects(send(store.service, `user-${role}`, command), { code: 'FORBIDDEN' },
          `${role} must not mutate ${owner}`);
      }
    }
    assert.equal((await store.service.load(admin)).revision, before);
  } finally { store.db.close(); }
});

test('a campaign budget withheld from a role is never rendered as a zero amount', async () => {
  const store = await fixture();
  try {
    // Roles that join a workflow but may not see campaign money receive zeroed
    // amounts, so the timeline must key off the projection flag instead.
    const withheld = ['hr', 'operations'];
    const permitted = ['marketing', 'finance'];
    for (const role of [...withheld, ...permitted, 'admin']) {
      const account = role === 'admin' ? admin : `user-${role}`;
      const { workspace } = await store.service.load(account);
      const workflow = workspace.workflows.find((item) =>
        workspace.campaigns.some((campaign) => campaign.id === item.campaignId));
      assert.ok(workflow, `${role} must see a workflow with a linked campaign`);
      const campaign = workspace.campaigns.find((item) => item.id === workflow.campaignId);
      const marketing = buildStages(workflow, workspace).find((stage) => stage.id === 'marketing');

      if (withheld.includes(role)) {
        assert.equal(campaign.budgetRestricted, true, role);
        assert.equal(campaign.budget, 0, role);
        assert.doesNotMatch(marketing.detail, /\$\s?0\b/, `${role} must not be shown a $0 budget`);
        assert.match(marketing.detail, /budget restricted$/, role);
        assert.equal(marketing.detail, `${campaign.channel} · budget restricted`, role);
      } else {
        assert.equal(campaign.budgetRestricted, undefined, role);
        assert.ok(campaign.budget > 0, role);
        assert.equal(
          marketing.detail,
          `${campaign.channel} · ${formatCurrency(campaign.budget, { compact: true })} budget`,
          role,
        );
        assert.doesNotMatch(marketing.detail, /restricted/, role);
      }
    }
    // Employee and Viewer never receive campaign records at all.
    for (const role of ['employee', 'viewer']) {
      assert.deepEqual((await store.service.load(`user-${role}`)).workspace.campaigns, []);
    }
  } finally { store.db.close(); }
});

test('Jira directory excludes inactive and non-Atlassian users and fails closed', async () => {
  const users = [
    { accountId: 'eligible', displayName: 'Eligible', active: true, accountType: 'atlassian', emailAddress: 'private@example.test' },
    { accountId: 'inactive', active: false, accountType: 'atlassian' },
    { accountId: 'app', active: true, accountType: 'app' },
    { accountId: 'portal', active: true, accountType: 'customer' },
  ];
  const directory = createDirectory(async () => ({ ok: true, json: async () => users }));
  const result = await directory.search('Eligible', 0);
  assert.deepEqual(result.users, [{ accountId: 'eligible', displayName: 'Eligible' }]);
  assert.equal(result.next, null);
  for (const user of users) {
    const lookup = createDirectory(async () => ({ ok: true, json: async () => user }));
    assert.equal(await lookup.eligibleUser(user.accountId), user.accountId === 'eligible');
    assert.equal(await lookup.eligibleUser('forged-id'), false);
  }
  const denied = createDirectory(async () => ({ ok: false }));
  await assert.rejects(denied.search('Eligible', 0), { code: 'FORBIDDEN' });
});
