import { invokeWorkspace } from './repository';

export type JiraProject = { id: string; key: string; name: string };
export type JiraChoice = { id: string; name: string };
export type JiraLink = {
  id: string; key: string; statusId: string; statusName: string; updatedAt: string;
};
export type JiraTransition = JiraChoice & { statusName: string };
export type JiraInspection = { link: JiraLink; transitions: JiraTransition[]; inSync: boolean };
export type JiraCreateOptions = {
  project: JiraProject; description: boolean; dueDate: boolean; assignee: boolean;
  assigneeRequired: boolean; priorityRequired: boolean; priorities: JiraChoice[];
};

export const jira = {
  projects: (query: string, startAt = 0) =>
    invokeWorkspace<{ projects: JiraProject[]; next: number | null }>('jira.projects', { query, startAt }),
  types: (jiraProjectId: string, startAt = 0) =>
    invokeWorkspace<{ types: JiraChoice[]; next: number | null }>('jira.types', { jiraProjectId, startAt }),
  connect: (projectId: string, jiraProjectId: string, issueTypeId: string) =>
    invokeWorkspace<{ project: JiraProject }>('jira.connect', { projectId, jiraProjectId, issueTypeId }),
  options: (taskId: string) => invokeWorkspace<JiraCreateOptions>('jira.options', { taskId }),
  assignees: (taskId: string, query: string) =>
    invokeWorkspace<Array<{ accountId: string; name: string }>>('jira.assignees', { taskId, query }),
  create: (taskId: string, priorityId?: string, assignee?: string) =>
    invokeWorkspace<JiraLink>('jira.create', { taskId, ...(priorityId && { priorityId }), ...(assignee && { assignee }) }),
  recover: (taskId: string) => invokeWorkspace<JiraLink>('jira.recover', { taskId }),
  inspect: (taskId: string) => invokeWorkspace<JiraInspection>('jira.inspect', { taskId }),
  sync: (taskId: string) => invokeWorkspace<JiraLink>('jira.sync', { taskId }),
  transition: (taskId: string, transitionId: string, link: JiraLink) =>
    invokeWorkspace<JiraLink>('jira.transition', {
      taskId, transitionId, fromStatusId: link.statusId, fromUpdatedAt: link.updatedAt,
    }),
  async open(key: string) {
    const { router } = await import('@forge/bridge');
    await router.open(`/browse/${encodeURIComponent(key)}`);
  },
};
