import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { allowed, hash, roleOf } from '../access.js';
import { requireThat, WorkspaceError } from '../errors.js';
import { businessHubReducer } from '../../../static/hello-world/src/store/reducer.ts';
import { descriptionDocument, issueKey, JiraError, LINK_PROPERTY, numericId } from './api.js';

const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/);
const jiraId = z.string().regex(/^\d{1,24}$/);
const cursor = z.number().int().min(0).max(100_000).default(0);
const projectInput = z.strictObject({ projectId: id });
const taskInput = z.strictObject({ taskId: id });
const connectInput = projectInput.extend({ jiraProjectId: jiraId, issueTypeId: jiraId });
const createInput = taskInput.extend({
  priorityId: jiraId.optional(),
  assignee: z.string().regex(/^[A-Za-z0-9:_-]{1,128}$/).optional(),
});
const supportedFields = new Set(['project', 'issuetype', 'summary', 'labels', 'description', 'duedate', 'priority', 'assignee']);
const rejectedCreate = new Set([400, 401, 403, 404, 422, 429]);

function parse(schema, payload) {
  const result = schema.safeParse(payload ?? {});
  requireThat(result.success, 'Invalid Jira integration request.');
  return result.data;
}

function projectIn(workspace, projectId) {
  const project = workspace.projects.find((item) => item.id === projectId);
  requireThat(project, 'BusinessHub project not found.', 'NOT_FOUND');
  return project;
}

function taskIn(workspace, taskId) {
  const task = workspace.tasks.find((item) => item.id === taskId);
  requireThat(task, 'BusinessHub task not found.', 'NOT_FOUND');
  const project = projectIn(workspace, task.projectId);
  requireThat(project.jiraConnection, 'Connect this BusinessHub project to Jira first.');
  return { task, connection: project.jiraConnection };
}

function issueSnapshot(issue, projectId, expectedId) {
  const { status } = issue.fields ?? {};
  requireThat(numericId(issue.id) && (!expectedId || expectedId === issue.id) && issueKey(issue.key) &&
    numericId(status?.id) && typeof status.name === 'string' && String(issue.fields?.project?.id) === projectId,
  'Jira did not return the linked issue in its connected project.', 'JIRA_CONFLICT');
  const category = status.statusCategory?.key;
  requireThat(['new', 'indeterminate', 'done'].includes(category) && Number.isFinite(Date.parse(issue.fields.updated)),
    'Jira did not provide a supported status category and update time.', 'JIRA_ERROR');
  return {
    id: issue.id, key: issue.key, projectId, statusId: status.id,
    statusName: status.name.slice(0, 120), category, updatedAt: new Date(issue.fields.updated).toISOString(),
  };
}

function taskStatus(issue, existing) {
  if (issue.category === 'done') return 'done';
  if (issue.category === 'new') return existing === 'backlog' ? existing : 'todo';
  return existing === 'review' ? existing : 'in-progress';
}

function editTask(w, taskId, patch) {
  return { ...w, tasks: w.tasks.map((task) => task.id === taskId ? { ...task, ...patch } : task) };
}

function availableFields(fields, privileges) {
  requireThat(fields.summary && fields.labels, 'Enable Summary and Labels on this Jira issue type’s create screen.');
  const canSchedule = !!fields.duedate && privileges.schedule;
  const canAssign = !!fields.assignee && privileges.assign;
  const priorities = (Array.isArray(fields.priority?.allowedValues) ? fields.priority.allowedValues : [])
    .filter((option) => numericId(option.id) && typeof option.name === 'string')
    .map(({ id: value, name }) => ({ id: value, name }));
  for (const [key, field] of Object.entries(fields)) {
    requireThat(!field.required || field.hasDefaultValue || (
      supportedFields.has(key) && (key !== 'duedate' || canSchedule) &&
      (key !== 'assignee' || canAssign) && (key !== 'priority' || priorities.length > 0)
    ), `A required Jira field (${String(field.name ?? key).slice(0, 60)}) cannot be submitted by this form.`);
  }
  return {
    description: !!fields.description,
    dueDate: canSchedule,
    assignee: canAssign,
    assigneeRequired: !!fields.assignee?.required && !fields.assignee?.hasDefaultValue,
    priorityRequired: !!fields.priority?.required && !fields.priority?.hasDefaultValue,
    priorities,
  };
}

export function createJiraService(repository, jira) {
  async function entry(account) {
    const result = await repository.load();
    requireThat(result && allowed(roleOf(result.state, account), 'operations'),
      'Only Operations managers and BusinessHub administrators can use Jira integration.', 'FORBIDDEN');
    return result;
  }

  async function permission(projectId, ...keys) {
    requireThat(await jira.permissions(projectId, ['BROWSE_PROJECTS', ...keys]),
      'You lack the required Jira permissions in this project.', 'FORBIDDEN');
  }

  /**
   * Rebase SQL-only transformations on unrelated workspace writes. A failed
   * commit is never a reason to repeat a Jira POST. In particular, a reservation
   * whose commit outcome is unclear is recovered by lookup, not dispatch.
   */
  async function commit(account, operation, subject, update) {
    const key = hash(`jira-operation:${randomUUID()}`);
    for (let attempt = 0; attempt < 5; attempt++) {
      const before = await entry(account);
      const actor = { id: account, name: `Jira member (${roleOf(before.state, account)})` };
      const next = update(before.state.workspace, actor);
      if (next === before.state.workspace) return;
      try {
        await repository.commit(before, { ...before.state, workspace: next }, {
          key, fingerprint: hash(operation), operation, subject, actor: account, timestamp: new Date().toISOString(),
        });
        return;
      } catch (error) {
        // If our write is already recorded, we cannot safely infer side-effect
        // ownership from an error. The durable intent remains reconcilable.
        if (await repository.findRequest(key)) throw error;
        if ((await entry(account)).revision === before.revision) throw error;
      }
    }
    throw new WorkspaceError('CONFLICT', 'The workspace is busy. Refresh before retrying.');
  }

  async function metadata(connection) {
    await permission(connection.id, 'CREATE_ISSUES');
    const [fields, assign, schedule] = await Promise.all([
      jira.createFields(connection.id, connection.typeId),
      jira.permissions(connection.id, ['ASSIGN_ISSUES']),
      jira.permissions(connection.id, ['SCHEDULE_ISSUES']),
    ]);
    return { fields, options: availableFields(fields, { assign, schedule }) };
  }

  async function saveIssue(account, taskId, link, marker, operation) {
    await commit(account, operation, taskId, (w, actor) => {
      const { task, connection } = taskIn(w, taskId);
      requireThat(connection.id === link.projectId, 'The Jira project connection changed.', 'CONFLICT');
      if (task.jiraIssue) {
        requireThat(task.jiraIssue.id === link.id, 'The task is linked to another Jira issue.', 'CONFLICT');
        requireThat(task.jiraIssue.updatedAt <= link.updatedAt, 'A newer Jira status was already saved. Refresh Jira.', 'CONFLICT');
        if (task.jiraIssue.updatedAt === link.updatedAt) {
          requireThat(task.jiraIssue.statusId === link.statusId, 'Jira returned conflicting status data. Refresh Jira.', 'CONFLICT');
          if (task.jiraIssue.key === link.key && task.jiraIssue.statusName === link.statusName &&
            task.status === taskStatus(link, task.status)) return w;
        }
      } else {
        requireThat(marker && task.jiraPending?.marker === marker, 'The Jira creation intent changed.', 'CONFLICT');
        requireThat(!w.tasks.some((item) => item.id !== taskId && item.jiraIssue?.id === link.id),
          'This Jira issue is already linked to another task.', 'CONFLICT');
      }
      const status = taskStatus(link, task.status);
      const next = status === task.status ? w
        : businessHubReducer(w, { type: 'MOVE_TASK', taskId, status, actor });
      return editTask(next, taskId, { jiraIssue: link, jiraPending: undefined, jiraSynced: true });
    });
    return link;
  }

  async function readLink(account, taskId) {
    const { state: { workspace } } = await entry(account);
    const { task, connection } = taskIn(workspace, taskId);
    requireThat(task.jiraIssue, 'No Jira issue is linked.', 'NOT_FOUND');
    await permission(connection.id);
    return { task, connection, link: issueSnapshot(await jira.issue(task.jiraIssue.id), connection.id, task.jiraIssue.id) };
  }

  return {
    async projects(account, payload) {
      const { query, startAt } = parse(z.strictObject({ query: z.string().trim().max(100).default(''), startAt: cursor }), payload);
      await entry(account);
      return jira.projects(query, startAt);
    },
    async types(account, payload) {
      const { jiraProjectId, startAt } = parse(z.strictObject({ jiraProjectId: jiraId, startAt: cursor }), payload);
      await entry(account);
      await permission(jiraProjectId, 'CREATE_ISSUES');
      return jira.issueTypes(jiraProjectId, startAt);
    },
    async connect(account, payload) {
      const { projectId, jiraProjectId, issueTypeId } = parse(connectInput, payload);
      projectIn((await entry(account)).state.workspace, projectId);
      const project = await jira.project(jiraProjectId);
      const connection = { id: project.id, typeId: issueTypeId };
      await permission(connection.id, 'CREATE_ISSUES');
      let start = 0;
      let validType = false;
      for (let count = 0; count < 10; count++) {
        const result = await jira.issueTypes(connection.id, start);
        if (result.types.some((item) => item.id === issueTypeId)) { validType = true; break; }
        if (result.next == null || result.next <= start) break;
        start = result.next;
      }
      requireThat(validType, 'Choose a creatable, non-subtask issue type for this Jira project.');
      await metadata(connection);
      await commit(account, 'JIRA_CONNECT_PROJECT', projectId, (w) => {
        const current = projectIn(w, projectId);
        if (current.jiraConnection?.id === connection.id && current.jiraConnection?.typeId === connection.typeId) return w;
        requireThat(!w.tasks.some((task) => task.projectId === projectId && (task.jiraIssue || task.jiraPending)),
          'This project cannot be reconnected while it has linked or pending Jira issues.');
        return { ...w, projects: w.projects.map((item) => item.id === projectId ? { ...item, jiraConnection: connection } : item) };
      });
      return { project };
    },
    async options(account, payload) {
      const { taskId } = parse(taskInput, payload);
      const { task, connection } = taskIn((await entry(account)).state.workspace, taskId);
      requireThat(!task.jiraIssue && !task.jiraPending, 'This task already has a linked issue or a creation in progress.');
      const [{ options }, project] = await Promise.all([metadata(connection), jira.project(connection.id)]);
      return { ...options, project };
    },
    async assignees(account, payload) {
      const { taskId, query } = parse(taskInput.extend({ query: z.string().trim().min(2).max(100) }), payload);
      const { connection } = taskIn((await entry(account)).state.workspace, taskId);
      await permission(connection.id, 'CREATE_ISSUES', 'ASSIGN_ISSUES');
      return jira.assignees(connection.id, { query });
    },
    async create(account, payload) {
      const { taskId, priorityId, assignee } = parse(createInput, payload);
      const { task, connection } = taskIn((await entry(account)).state.workspace, taskId);
      if (task.jiraIssue) return (await readLink(account, taskId)).link;
      requireThat(!task.jiraPending, 'An earlier create request has no confirmed result. Use Find created issue.', 'JIRA_PENDING');
      const { fields, options } = await metadata(connection);
      requireThat(!options.priorityRequired || priorityId, 'Choose a Jira priority.');
      requireThat(!options.assigneeRequired || assignee, 'Choose an eligible Jira assignee.');
      requireThat(!priorityId || options.priorities.some((option) => option.id === priorityId), 'Choose a priority available in this Jira project.');
      requireThat(!fields.description?.required || fields.description.hasDefaultValue || task.description?.trim(),
        'Add a task description before creating this Jira issue.');
      if (assignee) {
        requireThat(options.assignee && (await jira.assignees(connection.id, { accountId: assignee }))
          .some((user) => user.accountId === assignee), 'Choose an eligible Jira assignee.');
      }
      const marker = `bh-${randomUUID().replace(/-/g, '')}`;
      await commit(account, 'JIRA_RESERVE_CREATE', taskId, (w) => {
        const current = taskIn(w, taskId);
        requireThat(!current.task.jiraIssue && !current.task.jiraPending, 'This task already has a link or a pending request.', 'JIRA_PENDING');
        requireThat(current.connection.id === connection.id && current.connection.typeId === connection.typeId &&
          current.task.title === task.title && current.task.description === task.description &&
          current.task.dueDate === task.dueDate, 'The task or Jira project changed. Reload the form.', 'CONFLICT');
        return editTask(w, taskId, { jiraPending: { marker, projectId: connection.id } });
      });
      let result;
      try {
        result = await jira.createIssue({
          project: { id: connection.id }, issuetype: { id: connection.typeId },
          summary: task.title, labels: [marker],
          ...(options.description && task.description?.trim() ? { description: descriptionDocument(task.description) } : {}),
          ...(options.dueDate ? { duedate: task.dueDate } : {}),
          ...(priorityId ? { priority: { id: priorityId } } : {}),
          ...(assignee ? { assignee: { accountId: assignee } } : {}),
        }, marker);
      } catch (error) {
        // Only a definitive Jira rejection permits a new creation attempt.
        // Network errors, 5xx, and malformed success bodies remain pending.
        if (error instanceof JiraError && rejectedCreate.has(error.status)) {
          await commit(account, 'JIRA_CREATE_REJECTED', taskId, (w) => {
            const current = taskIn(w, taskId).task;
            return current.jiraPending?.marker === marker
              ? editTask(w, taskId, { jiraPending: undefined }) : w;
          });
          throw error;
        }
        throw new WorkspaceError('JIRA_PENDING', 'Jira did not confirm creation. Use Find created issue; sending another create could duplicate it.');
      }
      requireThat(numericId(result?.id), 'Creation was not confirmed. Use Find created issue.', 'JIRA_PENDING');
      // Save the acknowledged ID even if Jira's status endpoint is unavailable
      // immediately after creation. Recovery can use it without waiting for JQL.
      await commit(account, 'JIRA_CREATE_ACKNOWLEDGED', taskId, (w) => {
        const current = taskIn(w, taskId).task;
        if (current.jiraIssue?.id === result.id) return w;
        requireThat(current.jiraPending?.marker === marker, 'The Jira creation intent changed.', 'CONFLICT');
        return editTask(w, taskId, { jiraPending: { ...current.jiraPending, issueId: result.id } });
      });
      const link = issueSnapshot(await jira.issue(result.id), connection.id, result.id);
      return saveIssue(account, taskId, link, marker, 'JIRA_LINK_ISSUE');
    },
    async recover(account, payload) {
      const { taskId } = parse(taskInput, payload);
      const { task, connection } = taskIn((await entry(account)).state.workspace, taskId);
      if (task.jiraIssue) return (await readLink(account, taskId)).link;
      const marker = task.jiraPending?.marker;
      requireThat(marker && task.jiraPending.projectId === connection.id, 'There is no pending Jira creation to recover.');
      await permission(connection.id);
      const foundId = task.jiraPending.issueId ?? await jira.searchCreated(connection.id, marker);
      requireThat(numericId(foundId), 'No visible match yet. Jira search can lag or the issue may be restricted. No create was resent.', 'JIRA_PENDING');
      const issue = await jira.issue(foundId);
      requireThat(task.jiraPending.issueId === foundId || issue.properties?.[LINK_PROPERTY]?.marker === marker,
        'The matching issue could not be verified. Nothing was linked.', 'JIRA_CONFLICT');
      const link = issueSnapshot(issue, connection.id, foundId);
      return saveIssue(account, taskId, link, marker, 'JIRA_RECOVER_ISSUE');
    },
    async inspect(account, payload) {
      const { taskId } = parse(taskInput, payload);
      const { task, connection, link } = await readLink(account, taskId);
      const canTransition = await jira.permissions(connection.id, ['TRANSITION_ISSUES']);
      return {
        link,
        inSync: link.statusId === task.jiraIssue.statusId && task.status === taskStatus(link, task.status),
        transitions: canTransition ? (await jira.transitions(link.id)).filter((item) => item.statusId !== link.statusId) : [],
      };
    },
    async sync(account, payload) {
      const { taskId } = parse(taskInput, payload);
      const { link } = await readLink(account, taskId);
      return saveIssue(account, taskId, link, null, 'JIRA_PULL_STATUS');
    },
    async transition(account, payload) {
      const { taskId, transitionId, fromStatusId, fromUpdatedAt } = parse(taskInput.extend({
        transitionId: jiraId, fromStatusId: jiraId, fromUpdatedAt: z.iso.datetime(),
      }), payload);
      const { connection, link } = await readLink(account, taskId);
      await permission(connection.id, 'TRANSITION_ISSUES');
      requireThat(link.statusId === fromStatusId && link.updatedAt === fromUpdatedAt,
        'The issue changed in Jira. Refresh before choosing a transition.', 'CONFLICT');
      const choice = (await jira.transitions(link.id)).find((item) => item.id === transitionId && item.statusId !== link.statusId);
      requireThat(choice, 'That transition is no longer available. Refresh Jira.', 'JIRA_CONFLICT');
      const latest = issueSnapshot(await jira.issue(link.id), connection.id, link.id);
      requireThat(latest.statusId === link.statusId && latest.updatedAt === link.updatedAt,
        'The issue changed in Jira. Refresh before choosing a transition.', 'CONFLICT');
      await entry(account);
      await jira.transition(link.id, choice.id);
      const updated = issueSnapshot(await jira.issue(link.id), connection.id, link.id);
      requireThat(updated.statusId !== link.statusId || updated.updatedAt !== link.updatedAt,
        'Jira has not returned the new status yet. Use Sync status from Jira.', 'JIRA_PENDING');
      return saveIssue(account, taskId, updated, null, 'JIRA_TRANSITION_ISSUE');
    },
  };
}
