import { createHash } from 'node:crypto';
import { requireThat } from './errors.js';

function redactJiraProject({ jiraConnection, ...project }) {
  return { ...project, jiraConnected: Boolean(jiraConnection) };
}

function redactJiraTask({ jiraIssue, jiraPending, jiraSynced: _legacy, ...task }) {
  // Jira IDs/keys and status are only returned by the caller-authorized Jira
  // resolver. Never expose cached issue metadata to a BusinessHub-only reader.
  return { ...task, jiraSynced: Boolean(jiraIssue),
    jiraState: jiraIssue ? 'linked' : jiraPending ? 'pending' : 'unlinked' };
}

export const roles = ['admin', 'hr', 'marketing', 'finance', 'sales', 'operations', 'employee', 'viewer'];
export const hash = (value) => createHash('sha256').update(value).digest('hex');
export const memberKey = hash;
export const roleOf = (state, account) => state.members[memberKey(account)]?.role ?? null;
const department = ['hr', 'marketing', 'finance', 'sales', 'operations'];
const managers = ['admin', ...department];

export function identity(context) {
  const value = context?.accountId;
  // Only a licensed human Atlassian account may act. The denylist is a second
  // line of defence behind Forge's own authentication: `app` covers calls made
  // with an app/system identity, and the anonymous/portal variants cover
  // unauthenticated and customer (portal-only) sessions.
  requireThat(typeof value === 'string' && value.length > 0 && value.length <= 128 &&
    !['anonymous', 'customer', 'unlicensed', 'app'].includes(context?.accountType),
  'Sign in to Jira with a licensed account.', 'FORBIDDEN');
  return value;
}

export function allowed(role, owner) {
  return !!role && (owner === 'self' || role === 'admin' || role === owner);
}

export function present(entry, account) {
  const { state, revision } = entry;
  const member = state.members[memberKey(account)];
  const role = member?.role ?? null;
  requireThat(role, 'Ask a BusinessHub administrator to grant your Jira account access.', 'NO_ACCESS');
  const w = state.workspace;
  const hr = ['admin', 'hr'].includes(role);
  const finance = ['admin', 'finance'].includes(role);
  const marketing = ['admin', 'marketing'].includes(role);
  const sales = ['admin', 'sales'].includes(role);
  const operations = ['admin', 'operations'].includes(role);
  const canWorkflow = ['admin', 'hr', 'finance', 'marketing', 'operations'].includes(role);
  const canDelivery = operations || marketing;
  const settings = { ...w.settings, ...member.preferences };
  const wantsNotification = ({ title, route, risk }) => {
    const prefs = settings.notifications;
    if (risk) return prefs.riskAlerts !== false && (!risk.preference || prefs[risk.preference]);
    if (/budget|expense approval/i.test(title)) return prefs.budgetApprovals;
    if (/staffing|team assigned|task/i.test(title)) return prefs.taskAssignments;
    if (route?.startsWith('#/workflows') || route?.startsWith('#/marketing')) return prefs.campaignUpdates;
    return true;
  };
  const notifications = w.notifications.filter((item) => role === 'admin' ||
    (managers.includes(role) && item.departmentId === role)).filter(wantsNotification).map((item) => ({
    ...item, read: (member.read ?? []).includes(item.id),
  }));
  return {
    revision, role, accountId: account,
    workspace: {
      ...w,
      settings,
      departments: w.departments.map((item) => finance || (marketing && item.id === 'marketing')
        ? item : { ...item, budget: 0, spent: 0 }),
      // Workflow participants need selectable names and IDs, not personal contact
      // details. Leave reasons and candidate data never leave the HR boundary.
      employees: managers.includes(role) ? w.employees.map((item) => hr ? item : ({
        ...item, email: '', phone: undefined, location: '', startDate: '', skills: [],
        managerId: undefined, utilization: 0,
      })) : [],
      vacancies: hr ? w.vacancies : [], candidates: hr ? w.candidates : [],
      leaveRequests: hr ? w.leaveRequests : [],
      // Workflow participants outside Marketing and Finance see the campaign
      // record without its money columns. `budgetRestricted` is the signal the
      // UI must use: a withheld amount is not the same fact as a zero amount.
      campaigns: marketing || finance ? w.campaigns : canWorkflow
        ? w.campaigns.map((item) => ({ ...item, budget: 0, spend: 0, revenue: 0, budgetRestricted: true })) : [],
      budgetRequests: finance ? w.budgetRequests : marketing
        ? w.budgetRequests.filter((item) => item.kind === 'campaign') : [],
      workflows: canWorkflow ? w.workflows.map((item) => finance ? item : ({
         ...item, events: item.events.map(({ systemNote: _systemNote, ...event }) => ({ ...event, note: '' })),
      })) : [],
      customers: sales ? w.customers : [], leads: sales ? w.leads : [], deals: sales ? w.deals : [],
      projects: operations || canWorkflow ? w.projects.filter((item) => operations || finance || item.workflowId)
        .map(redactJiraProject)
        .map((item) => operations || finance || (marketing && item.campaignId)
          ? item : { ...item, budget: 0, spent: 0, description: '' }) : [],
      tasks: canDelivery || canWorkflow ? w.tasks.filter((item) => operations || item.workflowId)
        .map(redactJiraTask)
        .map((item) => operations ? item : { ...item, description: undefined, labels: [] }) : [],
      transactions: finance ? w.transactions : [],
      activities: role === 'admin' ? w.activities : w.activities.filter((item) => item.departmentId === role)
        .map((item) => ({ ...item, target: '' })),
      notifications: notifications.map((item) => item.risk || ['admin', 'finance'].includes(role)
        ? item : { ...item, message: 'Open the related workspace page for details.' }),
    },
  };
}
