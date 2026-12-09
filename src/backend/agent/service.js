import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { allowed, hash } from '../access.js';
import { requireThat, WorkspaceError, describeIssues } from '../errors.js';
import { buildAnalysis, buildReport } from './analytics.js';
import { actionInputs } from './context.js';
import { CONFIRMATION_TTL_MS } from './confirmation.js';

/**
 * AI assistant service.
 *
 * Two callers use this module:
 *   1. The Rovo agent's `action` functions in src/index.js (payload + Forge
 *      function context).
 *   2. The BusinessHub AI page through the resolver (`assistant.*`).
 *
 * Both paths resolve the caller from trusted Forge context and then reuse the
 * existing workspace service, so role checks, projections, validation,
 * idempotency and the audit trail are identical to the rest of the app. No new
 * read path bypasses `present()` and no new write path bypasses `mutate()`.
 */

const DAY = 86_400_000;
const priority = z.enum(['low', 'medium', 'high', 'urgent']);
const isoDate = z.iso.date();
const projectId = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/);

const focusSchema = z.strictObject({
  focus: z.enum(['overview', 'finance', 'delivery', 'workload', 'marketing', 'sales', 'workflows', 'executive'])
    .default('overview'),
});

const proposalSchema = z.strictObject({
  title: z.string().trim().min(3).max(250),
  projectId: projectId.optional(),
  // Rovo extracts names, not internal IDs, so accept either and resolve both
  // against the caller's own projection.
  project: z.string().trim().min(1).max(120).optional(),
  dueDate: isoDate.optional(),
  priority: priority.default('medium'),
  details: z.string().trim().max(2000).optional(),
  assigneeId: projectId.optional(),
  assignee: z.string().trim().min(2).max(120).optional(),
  createJiraIssue: z.boolean().default(false),
}).refine((value) => Boolean(value.projectId || value.project), {
  message: 'Choose a BusinessHub project by key or name.',
}).refine((value) => !(value.projectId && value.project), {
  message: 'Provide either a project ID or a project name, not both.',
}).refine((value) => !(value.assigneeId && value.assignee), {
  message: 'Provide either an assignee ID or an assignee name, not both.',
});

const confirmSchema = z.strictObject({
  confirmationToken: z.string().regex(/^[a-f0-9]{64}$/),
  confirmationCode: z.string().trim().regex(/^[A-Za-z2-9]{6}$/),
});

function parse(schema, payload) {
  const result = schema.safeParse(payload ?? {});
  if (!result.success) {
    // Keep the human-facing message stable (the UI translates it by exact
    // string) and attach machine-readable diagnostics instead. The Rovo wrapper
    // returns these fields so a model can retry with a corrected request rather
    // than reporting a generic invalid-request failure.
    const error = new WorkspaceError('INVALID', 'Invalid AI assistant request. Check the supplied values.');
    Object.assign(error, describeIssues(result.error));
    throw error;
  }
  return result.data;
}

const date = (value) => new Date(value).toISOString().slice(0, 10);
const addDays = (value, days) => date(value + days * DAY);
const round = (value) => Math.round(value * 100) / 100;

/** Match a project by key, exact name, then a single partial name. */
function resolveProject(workspace, needle) {
  const wanted = needle.trim().toLowerCase();
  const candidates = workspace.projects ?? [];
  const exactKey = candidates.filter((item) => item.key.toLowerCase() === wanted);
  const exactName = candidates.filter((item) => item.name.toLowerCase() === wanted);
  const partial = candidates.filter((item) => item.name.toLowerCase().includes(wanted));
  const match = exactKey.length === 1 ? exactKey[0]
    : exactName.length === 1 ? exactName[0]
      : partial.length === 1 ? partial[0] : null;
  if (match) return match;
  const available = candidates.map((item) => `${item.key} (${item.name})`).join('; ');
  throw new WorkspaceError('NOT_FOUND', available
    ? `Project "${needle}" was not found. Available projects: ${available}.`
    : 'No BusinessHub project is visible to your role, so no task can be created.');
}

/** Match an employee by exact name (case-insensitive), never by guessing. */
function resolveAssignee(workspace, needle) {
  const wanted = needle.trim().toLowerCase();
  const matches = (workspace.employees ?? []).filter((item) => item.name.toLowerCase() === wanted);
  if (matches.length === 0) {
    throw new WorkspaceError('NOT_FOUND', `No visible employee is named "${needle}".`);
  }
  requireThat(matches.length === 1,
    `More than one employee is named "${needle}". Ask the user to be more specific.`);
  return matches[0];
}

function factsFor(facts, keys) {
  return Object.fromEntries(Object.entries(facts).filter(([key]) => keys.includes(key)));
}

const FOCUS_FACTS = {
  overview: ['organisation', 'finance', 'marketing', 'sales', 'delivery', 'workflows', 'people'],
  finance: ['organisation', 'finance', 'delivery', 'workflows'],
  delivery: ['organisation', 'delivery', 'workflows', 'people'],
  workload: ['organisation', 'people', 'delivery'],
  marketing: ['organisation', 'marketing', 'finance'],
  sales: ['organisation', 'sales'],
  workflows: ['organisation', 'workflows', 'delivery', 'people'],
  executive: ['organisation', 'finance', 'marketing', 'sales', 'delivery', 'workflows', 'people'],
};

export function createAgentService({ service, jira, confirmations }) {
  /** Load the caller's own projection; this enforces membership and role. */
  async function session(account) {
    const loaded = await service.load(account);
    return loaded;
  }

  function analyse(loaded, locale = 'en') {
    return buildAnalysis({
      workspace: loaded.workspace,
      role: loaded.role,
      revision: loaded.revision,
      locale,
    });
  }

  function disclosure(analysis) {
    return [
      `Facts were read from the BusinessHub database at revision ${analysis.revision} for a user with the ${analysis.role} role.`,
      'Present these values exactly as given; never estimate, extrapolate or invent a business figure.',
      'Items under "recommendations" are rule-based suggestions. Anything you add yourself must be labelled "AI recommendation".',
      analysis.restricted.length > 0
        ? `This role cannot read: ${analysis.restricted.join(', ')}. Say so if asked, rather than guessing.`
        : 'This role can read every section in this document.',
    ].join(' ');
  }

  function focused(loaded, focus, locale = 'en') {
    const analysis = analyse(loaded, locale);
    return {
      ...analysis,
      focus,
      facts: analysis.facts,
      disclosure: disclosure(analysis),
    };
  }

  // Native chat and the confirmation dialog validate against the same
  // projected records. Only the dialog may allocate a confirmation row.
  async function taskPreview(account, payload) {
      const input = parse(proposalSchema, payload);
      const loaded = await session(account);
      const role = loaded.role;
      requireThat(allowed(role, 'operations'),
        'Only Operations managers and BusinessHub administrators can create delivery tasks.', 'FORBIDDEN');

      const workspace = loaded.workspace;
      const project = input.projectId
        ? workspace.projects.find((item) => item.id === input.projectId)
        : resolveProject(workspace, input.project);
      requireThat(project, 'Project not found.', 'NOT_FOUND');

      const assignee = input.assigneeId
        ? workspace.employees.find((item) => item.id === input.assigneeId)
        : input.assignee ? resolveAssignee(workspace, input.assignee) : null;
      requireThat(!input.assigneeId || assignee, 'Assignee not found.', 'NOT_FOUND');

      const dueDateDefaulted = !input.dueDate;
      const now = Date.now();
      const dueDate = input.dueDate ?? addDays(now, 14);
      requireThat(dueDate >= date(now),
        'Choose a due date today or later.', 'INVALID');

      // Jira creation uses the caller's own Jira permissions, and the Jira
      // service only accepts Operations/admin callers. Reject early so the
      // preview never promises something that cannot be delivered.
      const wantsJira = input.createJiraIssue;
      if (wantsJira) {
        requireThat(project.jiraConnected,
          `${project.key} is not connected to a Jira project. Connect it in Operations first.`, 'INVALID');
      }

      return {
        title: input.title,
        project: { id: project.id, key: project.key, name: project.name },
        priority: input.priority,
        dueDate,
        dueDateDefaulted,
        assignee: assignee ? { id: assignee.id, name: assignee.name } : null,
        details: input.details ?? '',
        createJiraIssue: wantsJira,
        jiraProjectConnected: Boolean(project.jiraConnected),
      };
  }

  return {
    /** Read-only analysis for the in-app AI page. */
    async insights(account, payload) {
      const { focus } = parse(focusSchema, payload);
      const loaded = await session(account);
      const locale = loaded.workspace.settings.language ?? 'en';
      if (focus === 'executive') {
        const report = buildReport(analyse(loaded, locale), locale);
        return { ...report, focus, disclosure: disclosure(report) };
      }
      return focused(loaded, focus, locale);
    },

    async previewTask(account, payload) {
      return taskPreview(account, actionInputs(payload));
    },

    async prepareTask(account, payload) {
      const preview = await taskPreview(account, payload);
      const issued = await confirmations.issue({
        accountHash: hash(account),
        operation: 'CREATE_TASK',
        payload: {
          input: {
            title: preview.title, projectId: preview.project.id,
            assigneeId: preview.assignee?.id ?? null, status: 'todo',
            priority: preview.priority, dueDate: preview.dueDate,
            labels: [`ai-${randomUUID()}`], description: preview.details,
          },
          createJiraIssue: preview.createJiraIssue,
          projectId: preview.project.id,
          projectKey: preview.project.key,
        },
      });

      return {
        confirmationToken: issued.token,
        confirmationCode: issued.code,
        expiresAt: new Date(issued.expiresAt).toISOString(),
        expiresInSeconds: Math.round(CONFIRMATION_TTL_MS / 1000),
        preview,
        instruction: 'Review the proposal and enter the code in the BusinessHub confirmation dialog.',
        note: 'Nothing has been created yet.',
      };
    },

    /**
     * Create the proposed task. The fields come from the stored proposal, not
     * from this request, so the record always matches the shown preview.
     */
    async confirmTask(account, payload) {
      const { confirmationToken, confirmationCode } = parse(confirmSchema, payload);
      const loaded = await session(account);
      requireThat(allowed(loaded.role, 'operations'),
        'Only Operations managers and BusinessHub administrators can create delivery tasks.', 'FORBIDDEN');

      const claim = await confirmations.claim({
        token: confirmationToken,
        accountHash: hash(account),
        operation: 'CREATE_TASK',
      });
      requireThat(claim.code.toUpperCase() === confirmationCode.toUpperCase(),
        'The confirmation code does not match this proposal.', 'FORBIDDEN');

      // `service.mutate` gives us validation, the revision check, the
      // idempotency key and the audit entry. The stored request_id is reused so
      // a retried confirmation cannot create a second task.
      const next = await service.mutate(account, {
        requestId: claim.requestId,
        revision: loaded.revision,
        command: { type: 'CREATE_TASK', input: claim.payload.input },
      }, { operation: 'AI_CREATE_TASK' });

      const task = next.workspace.tasks.find((item) =>
        item.labels?.includes(claim.payload.input.labels[0]));
      requireThat(task, 'The task was created but could not be read back. Refresh the workspace.', 'CONFLICT');

      let jiraResult = { attempted: false };
      if (claim.payload.createJiraIssue) {
        try {
          const link = await jira.create(account, { taskId: task.id });
          jiraResult = { attempted: true, ok: true, key: link.key, status: link.statusName };
        } catch (error) {
          // The BusinessHub task is real even when Jira fails; report honestly
          // and let Operations recover from the task board.
          jiraResult = {
            attempted: true,
            ok: false,
            code: error instanceof WorkspaceError ? error.code : 'UNAVAILABLE',
            message: error instanceof WorkspaceError
              ? error.message
              : 'Jira did not confirm creation. Use Find created issue on the task board.',
          };
        }
      }

      return {
        task: {
          id: task.id, key: task.key, title: task.title, status: task.status,
          priority: task.priority, dueDate: task.dueDate, projectId: task.projectId,
        },
        jira: jiraResult,
        auditOperation: 'AI_CREATE_TASK',
        message: jiraResult.ok
          ? `Created ${task.key} and Jira issue ${jiraResult.key}.`
          : jiraResult.attempted
            ? `Created ${task.key}. Jira creation needs attention: ${jiraResult.message}`
            : `Created ${task.key}. No Jira issue was requested.`,
      };
    },

    /**
     * Dispatch used by the Rovo `action` functions. `key` is chosen by the
     * server from the module that was invoked, never by the model.
     */
    async action(key, account, payload) {
      // Rovo includes a runtime `context` object in the payload. Strip it so
      // the action inputs can be validated strictly, and so a model cannot
      // smuggle extra fields into a write. Unknown fields are still rejected.
      const data = actionInputs(payload);
      if (!['prepare-jira-task', 'create-jira-task'].includes(key)) parse(z.strictObject({}), data);
      // Labels and rule-based text follow the workspace language, the same way
      // the in-app AI page does. The prompt still decides the answer language;
      // recorded record names and figures are never translated.
      const loaded = await session(account);
      const locale = loaded.workspace.settings.language ?? 'en';
      switch (key) {
        case 'business-overview': return focused(loaded, 'overview', locale);
        case 'financial-analysis': return focused(loaded, 'finance', locale);
        case 'delivery-risks': return focused(loaded, 'delivery', locale);
        case 'workload-analysis': return focused(loaded, 'workload', locale);
        case 'campaign-analysis': return focused(loaded, 'marketing', locale);
        case 'sales-analysis': return focused(loaded, 'sales', locale);
        case 'workflow-analysis': return focused(loaded, 'workflows', locale);
        case 'executive-report': {
          const report = buildReport(analyse(loaded, locale), locale);
          return { ...report, focus: 'executive', disclosure: disclosure(report) };
        }
        case 'prepare-jira-task': return this.prepareTask(account, data);
        case 'create-jira-task': return this.confirmTask(account, data);
        default: throw new WorkspaceError('INVALID', 'Unknown assistant action.');
      }
    },
  };
}

/** Human-readable description of what each Rovo action returns. */
export const actionSummary = (key) => ({
  'business-overview': 'company-wide recorded facts, risks and recommendations',
  'financial-analysis': 'department budgets, approvals, expenses and overrun risks',
  'delivery-risks': 'overdue tasks, blocked projects and Jira linkage state',
  'workload-analysis': 'open tasks per person, overloaded people and unassigned work',
  'campaign-analysis': 'campaign spend, revenue and return on investment',
  'sales-analysis': 'pipeline, weighted forecast, deals and customer health',
  'workflow-analysis': 'cross-department stage distribution, stalls and mismatches',
  'executive-report': 'a structured executive report built from the same facts',
  'prepare-jira-task': 'a task preview and a one-time confirmation code',
  'create-jira-task': 'creates the confirmed task and optional Jira issue',
}[key] ?? 'BusinessHub data');
