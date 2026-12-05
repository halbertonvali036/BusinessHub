import { z } from 'zod';
import { roles } from './access.js';
import { requireThat } from './errors.js';
import { commands } from './validation.js';

export const roleNames = {
  admin: 'Administrator', hr: 'HR Manager', marketing: 'Marketing Manager',
  finance: 'Finance Manager', sales: 'Sales Manager', operations: 'Operations Manager',
  employee: 'Employee', viewer: 'Viewer',
};
export const departments = ['hr', 'marketing', 'finance', 'sales', 'operations'];
const common = ['overview', 'ai', 'settings'];
const workflowRoles = ['admin', 'hr', 'marketing', 'finance', 'operations'];

/** A presentation policy, never a replacement for command authorization.
 * Department assignments are organizational metadata and grant no privileges. */
export function permissions(role) {
  requireThat(roles.includes(role), 'Unknown role.');
  return {
    role, name: roleNames[role],
    navigation: role === 'admin' ? [...common, ...departments, 'workflows']
      : [...common, ...(departments.includes(role) ? [role] : []),
        ...(workflowRoles.includes(role) ? ['workflows'] : [])],
    commands: [...commands].filter(([, definition]) =>
      role === 'admin' || definition.owner === role || definition.owner === 'self')
      .map(([name]) => name),
    restrictions: [
      ...(!['admin', 'hr'].includes(role) ? ['Private HR contacts, recruitment and leave records'] : []),
      ...(!['admin', 'finance'].includes(role) ? ['Company finance and transactions'] : []),
      ...(!['admin', 'sales'].includes(role) ? ['Sales customers, leads and deals'] : []),
      ...(role !== 'admin' ? ['Membership changes and audit history'] : []),
    ],
  };
}

function parse(schema, payload) {
  const result = schema.safeParse(payload ?? {});
  requireThat(result.success, 'Invalid role console request.');
  return result.data;
}

/** Dashboards are calculated only after present() has applied its redactions.
 * Empty restricted arrays are never represented as company-wide zero counts. */
export function dashboard(session) {
  const { workspace: w, role } = session;
  const stats = [];
  const add = (label, value) => stats.push({ label, value: String(value) });
  const pending = (items) => items.filter((item) => item.status === 'pending').length;
  const open = (items) => items.filter((item) => item.status !== 'done').length;
  if (['admin', 'hr'].includes(role)) {
    add('Visible employees', w.employees.length);
    add('Pending leave requests', pending(w.leaveRequests));
    add('Open vacancies', w.vacancies.filter((item) => item.status === 'open').length);
  }
  if (['admin', 'marketing'].includes(role)) {
    add('Campaigns', w.campaigns.length);
    add('Active campaigns', w.campaigns.filter((item) => item.status === 'active').length);
    add('Campaign approvals pending', pending(w.budgetRequests.filter((item) => item.kind === 'campaign')));
  }
  if (['admin', 'finance'].includes(role)) {
    const sum = (records, key) => (records.reduce((total, item) =>
      total + Math.round(item[key] * 100), 0) / 100).toFixed(2);
    add('Department budget (USD)', sum(w.departments, 'budget'));
    add('Committed spend (USD)', sum(w.departments, 'spent'));
    add('Pending budget requests', pending(w.budgetRequests));
  }
  if (['admin', 'sales'].includes(role)) {
    add('Customers', w.customers.length);
    add('Open deals', w.deals.filter((item) => !['won', 'lost'].includes(item.stage)).length);
    add('At-risk customers', w.customers.filter((item) => item.health === 'at-risk').length);
  }
  if (['admin', 'operations'].includes(role)) {
    add('Projects', w.projects.length);
    add('Open tasks', open(w.tasks));
    add('Overdue tasks', w.tasks.filter((item) =>
      item.status !== 'done' && item.dueDate < new Date().toISOString().slice(0, 10)).length);
  }
  if (workflowRoles.includes(role)) {
    add('Visible active workflows', w.workflows.filter((item) =>
      !['completed', 'rejected'].includes(item.status)).length);
  }
  return {
    title: `${roleNames[role]} dashboard`, stats,
    message: role === 'employee'
      ? 'Employee access includes personal settings and the assistant. Employee records are not linked to Atlassian accounts, so personal tasks and HR records are not disclosed.'
      : role === 'viewer'
        ? 'Viewer access includes the workspace entry page, personal settings and the assistant. Department records are restricted.'
        : 'Statistics cover records visible to this role. Open BusinessHub for department workflows.',
  };
}

export function createRoleConsole({ service, directory }) {
  async function admin(account) {
    const session = await service.load(account);
    requireThat(session.role === 'admin', 'Administrator access required.', 'FORBIDDEN');
    return session;
  }
  return {
    async load(account, payload) {
      const { previewRole } = parse(z.strictObject({ previewRole: z.enum(roles).optional() }), payload);
      const session = previewRole ? await service.preview(account, previewRole) : await service.load(account);
      return {
        revision: session.revision, accountId: session.accountId,
        role: session.role, actualRole: session.actualRole ?? session.role,
        language: session.workspace.settings.language ?? 'en',
        preview: Boolean(previewRole), readOnly: Boolean(previewRole),
        permissions: permissions(session.role), dashboard: dashboard(session),
        roles: roles.map((value) => ({ value, label: roleNames[value] })),
        departments,
      };
    },
    async search(account, payload) {
      await admin(account);
      const { query, startAt } = parse(z.strictObject({
        query: z.string().trim().min(2).max(100), startAt: z.number().int().min(0).max(1000).default(0),
      }), payload);
      return directory.search(query, startAt);
    },
    async members(account, payload) {
      await admin(account);
      const filter = parse(z.strictObject({
        query: z.string().trim().max(128).default(''),
        role: z.enum(roles).optional(),
        departmentId: z.enum(departments).optional(),
      }), payload);
      return (await service.members(account))
        .filter((member) => (!filter.role || member.role === filter.role) &&
          (!filter.departmentId || member.departmentId === filter.departmentId) &&
          member.account.toLowerCase().includes(filter.query.toLowerCase()))
        .map((member) => ({ ...member, permissions: permissions(member.role) }));
    },
    async history(account, payload) {
      await admin(account);
      const { account: target } = parse(z.strictObject({
        account: z.string().max(128).optional(),
      }), payload);
      return (await service.roleHistory(account)).filter((item) => !target || item.account === target);
    },
    async save(account, payload) {
      await admin(account);
      requireThat(['SET_ROLE', 'SET_MEMBER_DEPARTMENT'].includes(payload?.command?.type),
        'Only role or department assignments can be saved here.');
      // Strict envelope validation rejects previewRole/readOnly/identity
      // overrides. Preview UI never sends a write; a real administrator's
      // permissions remain unchanged outside that view.
      return service.mutate(account, payload);
    },
  };
}
