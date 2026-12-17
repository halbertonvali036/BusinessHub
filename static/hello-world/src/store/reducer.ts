import type {
  Activity,
  Actor,
  BudgetRequest,
  Campaign,
  CampaignInput,
  Candidate,
  CandidateStage,
  Customer,
  Deal,
  DepartmentId,
  Employee,
  Integration,
  JobVacancy,
  Lead,
  LeaveRequest,
  LeadStage,
  Notification,
  Project,
  Settings,
  Task,
  TaskStatus,
  Transaction,
  Workflow,
  WorkspaceState,
} from '../types';
import { isoOffsetDays, uid } from '../utils/cn';

/**
 * BusinessHub reducer.
 *
 * The reducer is the single source of truth for cross-department behaviour.
 * For example, approving a budget request updates the request, the campaign,
 * the workflow, the activity feed, notifications and (for expenses) finance
 * transactions in one atomic transition. This is what keeps every page in sync
 * without duplicating business rules inside components.
 */

export type BusinessHubAction =
  | { type: 'HYDRATE'; state: WorkspaceState }
  | { type: 'RESET_DEMO'; state: WorkspaceState }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<Settings> }
  | { type: 'RENAME_DEPARTMENT'; departmentId: DepartmentId; name: string }
  | { type: 'SET_INTEGRATION_STATUS'; integrationId: string; status: Integration['status'] }
  | { type: 'CREATE_CAMPAIGN'; input: CampaignInput; actor: Actor }
  | { type: 'UPDATE_CAMPAIGN'; campaignId: string; patch: Partial<Campaign>; actor: Actor }
  | { type: 'DELETE_CAMPAIGN'; campaignId: string; actor: Actor }
  | { type: 'DECIDE_BUDGET'; requestId: string; decision: 'approved' | 'rejected'; note: string; actor: Actor }
  | { type: 'CREATE_EXPENSE_REQUEST'; input: Omit<BudgetRequest, 'id' | 'status' | 'submittedAt'>; actor: Actor }
  | { type: 'ASSIGN_WORKFLOW_TEAM'; workflowId: string; employeeIds: string[]; actor: Actor }
  | { type: 'CREATE_OPS_PLAN'; workflowId: string; projectName: string; taskTitles: string[]; dueDate: string; actor: Actor }
  | { type: 'CREATE_TASK'; input: Omit<Task, 'id' | 'key' | 'jiraSynced'>; actor: Actor }
  | { type: 'UPDATE_TASK'; taskId: string; patch: Partial<Task>; actor: Actor }
  | { type: 'MOVE_TASK'; taskId: string; status: TaskStatus; actor: Actor }
  | { type: 'DELETE_TASK'; taskId: string; actor: Actor }
  | { type: 'CREATE_PROJECT'; input: Omit<Project, 'id' | 'progress' | 'spent'>; actor: Actor }
  | { type: 'UPDATE_PROJECT'; projectId: string; patch: Partial<Project>; actor: Actor }
  | { type: 'DELETE_PROJECT'; projectId: string; actor: Actor }
  | { type: 'CREATE_EMPLOYEE'; input: Omit<Employee, 'id'>; actor: Actor }
  | { type: 'UPDATE_EMPLOYEE'; employeeId: string; patch: Partial<Employee>; actor: Actor }
  | { type: 'DELETE_EMPLOYEE'; employeeId: string; actor: Actor }
  | { type: 'CREATE_LEAVE_REQUEST'; input: Omit<LeaveRequest, 'id' | 'status' | 'submittedAt'>; actor: Actor }
  | { type: 'DECIDE_LEAVE'; requestId: string; decision: 'approved' | 'rejected'; actor: Actor }
  | { type: 'CREATE_VACANCY'; input: Omit<JobVacancy, 'id' | 'applicants' | 'postedAt'>; actor: Actor }
  | { type: 'UPDATE_VACANCY'; vacancyId: string; patch: Partial<JobVacancy>; actor: Actor }
  | { type: 'MOVE_CANDIDATE'; candidateId: string; stage: CandidateStage; actor: Actor }
  | { type: 'CREATE_CUSTOMER'; input: Omit<Customer, 'id' | 'since'>; actor: Actor }
  | { type: 'UPDATE_CUSTOMER'; customerId: string; patch: Partial<Customer>; actor: Actor }
  | { type: 'CREATE_LEAD'; input: Omit<Lead, 'id' | 'createdAt' | 'stage'> & { stage?: LeadStage }; actor: Actor }
  | { type: 'UPDATE_LEAD'; leadId: string; patch: Partial<Lead>; actor: Actor }
  | { type: 'MOVE_LEAD'; leadId: string; stage: LeadStage; actor: Actor }
  | { type: 'DELETE_LEAD'; leadId: string; actor: Actor }
  | { type: 'CREATE_DEAL'; input: Omit<Deal, 'id'>; actor: Actor }
  | { type: 'MOVE_DEAL'; dealId: string; stage: LeadStage; actor: Actor }
  | { type: 'CREATE_TRANSACTION'; input: Omit<Transaction, 'id'>; actor: Actor }
  | { type: 'MARK_NOTIFICATION_READ'; notificationId: string }
  | { type: 'MARK_ALL_NOTIFICATIONS_READ' };

export function actorFromState(state: WorkspaceState): Actor {
  return { id: 'USR-DEMO', name: state.settings.profile.name };
}

export function resolvePersonName(state: WorkspaceState, id?: string): string {
  if (!id) return 'System';
  if (id === 'USR-DEMO') return state.settings.profile.name;
  return state.employees.find((employee) => employee.id === id)?.name
    ?? (id.startsWith('EMP-') ? 'Former employee' : 'Jira workspace member');
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

function nextNumericId(prefix: string, ids: string[]): string {
  // Unlike a counter inferred from current rows, this won't recycle IDs after
  // deletions. Existing seeded IDs stay valid alongside server-generated IDs.
  let id: string;
  do {
    id = `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase()}`;
  } while (ids.includes(id));
  return id;
}

function initialsCode(name: string): string {
  const letters = name
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase())
    .join('')
    .slice(0, 5);
  return letters || 'BH';
}

function addUsd(a: number, b: number): number {
  return (Math.round(a * 100) + Math.round(b * 100)) / 100;
}

function makeActivity(
  actor: Actor,
  action: string,
  target: string,
  departmentId: DepartmentId,
  type: Activity['type'],
  href?: string,
): Activity {
  return {
    id: uid('ACT'),
    actorId: actor.id,
    actorName: actor.name,
    action,
    target,
    departmentId,
    timestamp: new Date().toISOString(),
    type,
    href,
  };
}

function makeNotification(
  title: string,
  message: string,
  type: Notification['type'],
  departmentId: DepartmentId,
  route?: string,
): Notification {
  return {
    id: uid('NTF'),
    title,
    message,
    read: false,
    timestamp: new Date().toISOString(),
    type,
    departmentId,
    route,
  };
}

function withActivity(state: WorkspaceState, activity: Activity): WorkspaceState {
  return { ...state, activities: [activity, ...state.activities].slice(0, 60) };
}

function withNotification(state: WorkspaceState, notification: Notification): WorkspaceState {
  return { ...state, notifications: [notification, ...state.notifications].slice(0, 40) };
}

function withActivityAndNotification(
  state: WorkspaceState,
  activity: Activity,
  notification?: Notification,
): WorkspaceState {
  const next = withActivity(state, activity);
  return notification ? withNotification(next, notification) : next;
}

function nextTaskKey(projectKey: string, tasks: Task[]): string {
  const prefix = `${projectKey}-`;
  const max = tasks
    .filter((task) => task.key.startsWith(prefix))
    .reduce((highest, task) => {
      const match = task.key.slice(prefix.length).match(/^(\d+)$/);
      return match ? Math.max(highest, Number(match[1])) : highest;
    }, 100);
  return `${prefix}${max + 1}`;
}

function uniqueProjectKey(name: string, projects: Project[]): string {
  const base = initialsCode(name);
  let key = base;
  let suffix = 2;
  while (projects.some((project) => project.key === key)) {
    key = `${base}${suffix}`;
    suffix += 1;
  }
  return key;
}

/** Recalculate progress for a project from its tasks. */
function progressFromTasks(tasks: Task[], projectId: string, fallback: number): number {
  const projectTasks = tasks.filter((task) => task.projectId === projectId);
  if (projectTasks.length === 0) return fallback;
  const done = projectTasks.filter((task) => task.status === 'done').length;
  return Math.round((done / projectTasks.length) * 100);
}

/**
 * When all tasks in a workflow's project are done, close the workflow and its
 * campaign. This is the final step of the cross-department workflow.
 */
function settleWorkflowProgress(
  state: WorkspaceState,
  projectId: string,
  actor: Actor,
): WorkspaceState {
  const project = state.projects.find((item) => item.id === projectId);
  if (!project) return state;

  const projectTasks = state.tasks.filter((task) => task.projectId === projectId);
  const allDone = projectTasks.length > 0 && projectTasks.every((task) => task.status === 'done');
  const progress = progressFromTasks(state.tasks, projectId, 0);

  const updatedProject: Project = {
    ...project,
    progress,
    status: allDone ? 'completed' : project.status === 'completed' ? 'active' : project.status,
  };

  let next: WorkspaceState = {
    ...state,
    projects: state.projects.map((item) => (item.id === projectId ? updatedProject : item)),
  };

  const workflow = next.workflows.find((item) => item.id === project.workflowId);
  if (!workflow || (workflow.status !== 'in-flight' && workflow.status !== 'completed')) return next;

  // Board-created tasks belong to the same workflow as generated tasks.
  const taskIds = projectTasks.map((task) => task.id);
  const status = allDone ? 'completed' : 'in-flight';
  if (status === workflow.status) {
    return {
      ...next,
      workflows: next.workflows.map((item) => item.id === workflow.id ? { ...item, taskIds } : item),
    };
  }

  const timestamp = new Date().toISOString();
  const updatedWorkflow: Workflow = {
    ...workflow,
    status,
    currentStage: status,
    taskIds,
    updatedAt: timestamp,
    events: [
      ...workflow.events,
      {
        id: uid('EVT'),
        stage: status,
        at: timestamp,
        byId: actor.id,
        byName: actor.name,
        note: allDone
          ? `All ${projectTasks.length} operational tasks completed. Workflow closed.`
          : 'Delivery reopened because the project no longer has a complete set of tasks.',
        systemNote: allDone
          ? { source: 'All {count} operational tasks completed. Workflow closed.', params: { count: projectTasks.length } }
          : { source: 'Delivery reopened because the project no longer has a complete set of tasks.' },
      },
    ],
  };

  const campaign = next.campaigns.find((item) => item.id === workflow.campaignId);
  const updatedCampaign: Campaign | undefined = campaign
    ? { ...campaign, status: allDone ? 'completed' : 'active' }
    : undefined;

  next = {
    ...next,
    workflows: next.workflows.map((item) => (item.id === workflow.id ? updatedWorkflow : item)),
    // Only rewrite the campaign list when a linked campaign actually exists.
    campaigns:
      updatedCampaign
        ? next.campaigns.map((item) => (item.id === updatedCampaign.id ? updatedCampaign : item))
        : next.campaigns,
  };

  next = withActivityAndNotification(
    next,
    makeActivity(
      actor,
      allDone ? 'completed the cross-department workflow' : 'reopened the cross-department workflow',
      workflow.name,
      'operations',
      'workflow',
      '#/workflows',
    ),
    makeNotification(
      allDone ? 'Workflow completed' : 'Workflow reopened',
      allDone ? `${workflow.name} is fully delivered.` : `${workflow.name} needs additional delivery work.`,
      allDone ? 'success' : 'warning',
      'marketing',
      '#/workflows',
    ),
  );

  return next;
}

/* -------------------------------------------------------------------------- */
/* Reducer                                                                     */
/* -------------------------------------------------------------------------- */

export function businessHubReducer(state: WorkspaceState, action: BusinessHubAction): WorkspaceState {
  switch (action.type) {
    case 'HYDRATE':
    case 'RESET_DEMO':
      return action.state;

    case 'RENAME_DEPARTMENT': {
      const name = action.name.trim();
      if (name.length < 2) return state;
      // Keep department IDs stable so existing records retain their links.
      return {
        ...state,
        departments: state.departments.map((department) =>
          department.id === action.departmentId ? { ...department, name } : department,
        ),
      };
    }

    case 'UPDATE_SETTINGS':
      return { ...state, settings: { ...state.settings, ...action.patch } };

    case 'SET_INTEGRATION_STATUS':
      return {
        ...state,
        settings: {
          ...state.settings,
          integrations: state.settings.integrations.map((integration) =>
            integration.id === action.integrationId
              ? { ...integration, status: action.status }
              : integration,
          ),
        },
      };

    /* ----------------------------- Workflow core ---------------------------- */

    case 'CREATE_CAMPAIGN': {
      const { input, actor } = action;
      const now = new Date().toISOString();
      const campaignId = nextNumericId('CMP', state.campaigns.map((item) => item.id));
      const requestId = nextNumericId('BR', state.budgetRequests.map((item) => item.id));
      const workflowId = nextNumericId('WF', state.workflows.map((item) => item.id));

      const campaign: Campaign = {
        id: campaignId,
        code: initialsCode(input.name),
        name: input.name,
        channel: input.channel,
        status: 'pending-approval',
        budget: input.budget,
        spend: 0,
        startDate: input.startDate,
        endDate: input.endDate,
        ownerId: input.ownerId,
        teamIds: input.teamIds ?? [],
        goal: input.goal,
        leads: 0,
        conversions: 0,
        revenue: 0,
        budgetRequestId: requestId,
        workflowId,
      };

      const budgetRequest: BudgetRequest = {
        id: requestId,
        title: `${input.name} budget`,
        departmentId: 'marketing',
        amount: input.budget,
        requestedById: actor.id,
        status: 'pending',
        submittedAt: now,
        campaignId,
        kind: 'campaign',
      };

      const workflow: Workflow = {
        id: workflowId,
        code: workflowId,
        name: input.name,
        campaignId,
        budgetRequestId: requestId,
        status: 'budget-review',
        currentStage: 'budget-review',
        createdAt: now,
        updatedAt: now,
        assigneeIds: input.teamIds ?? [],
        taskIds: [],
        riskLevel: input.budget > 75_000 ? 'high' : input.budget > 40_000 ? 'medium' : 'low',
        events: [
          {
            id: uid('EVT'),
            stage: 'campaign-created',
            at: now,
            byId: actor.id,
            byName: actor.name,
            note: `Campaign created with a $${input.budget.toLocaleString('en-US')} budget request.`,
            systemNote: { source: 'Campaign created with a {amount} budget request.', amountCents: Math.round(input.budget * 100) },
          },
          {
            id: uid('EVT'),
            stage: 'budget-review',
            at: now,
            byId: actor.id,
            byName: actor.name,
            note: `Budget request ${requestId} submitted to Finance for approval.`,
            systemNote: { source: 'Budget request {id} submitted to Finance for approval.', params: { id: requestId } },
          },
        ],
      };

      let next: WorkspaceState = {
        ...state,
        campaigns: [campaign, ...state.campaigns],
        budgetRequests: [budgetRequest, ...state.budgetRequests],
        workflows: [workflow, ...state.workflows],
      };

      next = withActivityAndNotification(
        next,
        makeActivity(
          actor,
          'created a campaign and submitted a budget request',
          `${campaign.name} · $${input.budget.toLocaleString('en-US')}`,
          'marketing',
          'campaign',
          `#/workflows?focus=${workflowId}`,
        ),
        makeNotification(
          'New budget request',
          `${campaign.name} · $${input.budget.toLocaleString('en-US')} is awaiting Finance approval.`,
          'warning',
          'finance',
          '#/finance',
        ),
      );

      return next;
    }

    case 'UPDATE_CAMPAIGN': {
      const campaign = state.campaigns.find((item) => item.id === action.campaignId);
      if (!campaign) return state;

      const updated = { ...campaign, ...action.patch };
      // Forge SQL deltas store a whole collection when its reference changes.
      // Preserve existing references for edits such as a new campaign goal,
      // but still repair a linked record if its stored values are out of sync.
      const title = `${updated.name} budget`;
      const syncBudget = state.budgetRequests.some((request) =>
        request.campaignId === campaign.id && request.status === 'pending' &&
        (request.amount !== updated.budget || request.title !== title),
      );
      const syncWorkflow = state.workflows.some((workflow) =>
        workflow.campaignId === campaign.id && workflow.name !== updated.name,
      );
      let next: WorkspaceState = {
        ...state,
        campaigns: state.campaigns.map((item) => (item.id === campaign.id ? updated : item)),
        budgetRequests: !syncBudget ? state.budgetRequests : state.budgetRequests.map((request) =>
          request.campaignId === campaign.id && request.status === 'pending'
            ? { ...request, amount: updated.budget, title }
            : request,
        ),
        workflows: !syncWorkflow ? state.workflows : state.workflows.map((workflow) =>
          workflow.campaignId === campaign.id ? { ...workflow, name: updated.name } : workflow,
        ),
      };

      next = withActivity(
        next,
        makeActivity(action.actor, 'updated a campaign', campaign.name, 'marketing', 'campaign', '#/marketing'),
      );
      return next;
    }

    case 'DELETE_CAMPAIGN': {
      const campaign = state.campaigns.find((item) => item.id === action.campaignId);
      if (!campaign) return state;

      const workflowIds = state.workflows
        .filter((workflow) => workflow.campaignId === campaign.id)
        .map((workflow) => workflow.id);

      let next: WorkspaceState = {
        ...state,
        campaigns: state.campaigns.filter((item) => item.id !== campaign.id),
        budgetRequests: state.budgetRequests.filter((request) => request.campaignId !== campaign.id),
        workflows: state.workflows.filter((workflow) => workflow.campaignId !== campaign.id),
        projects: state.projects.map((project) =>
          project.campaignId === campaign.id
            ? { ...project, campaignId: undefined, workflowId: undefined }
            : project,
        ),
        tasks: state.tasks.map((task) =>
          task.workflowId && workflowIds.includes(task.workflowId)
            ? { ...task, workflowId: undefined }
            : task,
        ),
      };

      next = withActivity(
        next,
        makeActivity(action.actor, 'deleted a campaign', campaign.name, 'marketing', 'campaign', '#/marketing'),
      );
      return next;
    }

    case 'DECIDE_BUDGET': {
      const request = state.budgetRequests.find((item) => item.id === action.requestId);
      if (!request || request.status !== 'pending') return state;

      const now = new Date().toISOString();
      const approved = action.decision === 'approved';

      const updatedRequest: BudgetRequest = {
        ...request,
        status: action.decision,
        decidedAt: now,
        decidedById: action.actor.id,
        decisionNote: action.note,
      };

      const campaign = request.campaignId
        ? state.campaigns.find((item) => item.id === request.campaignId)
        : undefined;

      const updatedCampaign = campaign
        ? { ...campaign, status: (approved ? 'approved' : 'rejected') as Campaign['status'] }
        : undefined;

      const workflow = campaign
        ? state.workflows.find((item) => item.campaignId === campaign.id)
        : undefined;

      let updatedWorkflow: Workflow | undefined;
      if (workflow) {
        const stage = approved ? 'hr-assignment' : 'rejected';
        updatedWorkflow = {
          ...workflow,
          status: stage,
          currentStage: stage,
          updatedAt: now,
          events: [
            ...workflow.events,
            {
              id: uid('EVT'),
              stage,
              at: now,
              byId: action.actor.id,
              byName: action.actor.name,
              note:
                action.note.trim() ||
                (approved
                  ? `Budget of $${request.amount.toLocaleString('en-US')} approved. HR can now assign the delivery team.`
                  : `Budget of $${request.amount.toLocaleString('en-US')} rejected.`),
              ...(action.note.trim() ? {} : { systemNote: {
                source: approved
                  ? 'Budget of {amount} approved. HR can now assign the delivery team.'
                  : 'Budget of {amount} rejected.',
                amountCents: Math.round(request.amount * 100),
              } }),
            },
          ],
        };
      }

      let next: WorkspaceState = {
        ...state,
        budgetRequests: state.budgetRequests.map((item) =>
          item.id === request.id ? updatedRequest : item,
        ),
        campaigns: updatedCampaign
          ? state.campaigns.map((item) => (item.id === updatedCampaign.id ? updatedCampaign : item))
          : state.campaigns,
        workflows: updatedWorkflow
          ? state.workflows.map((item) => (item.id === workflow?.id ? updatedWorkflow : item))
          : state.workflows,
      };

      // Expense approvals create a pending finance transaction and update the
      // related project/department spend so Finance sees the commitment.
      if (approved && request.kind === 'expense') {
        const transaction: Transaction = {
          id: nextNumericId('TRX', state.transactions.map((item) => item.id)),
          date: now.slice(0, 10),
          description: request.title,
          amount: request.amount,
          type: 'expense',
          departmentId: request.departmentId,
          category: request.category ?? 'Approved expense',
          status: 'pending',
          reference: request.id,
        };
        next = {
          ...next,
          transactions: [transaction, ...next.transactions],
          projects: next.projects.map((project) =>
            project.id === request.projectId
              ? { ...project, spent: addUsd(project.spent, request.amount) }
              : project,
          ),
          departments: next.departments.map((department) =>
            department.id === request.departmentId
              ? { ...department, spent: addUsd(department.spent, request.amount) }
              : department,
          ),
        };
      }

      next = withActivityAndNotification(
        next,
        makeActivity(
          action.actor,
          approved ? 'approved a budget request' : 'rejected a budget request',
          `${request.title} · $${request.amount.toLocaleString('en-US')}`,
          'finance',
          'budget',
          '#/finance',
        ),
        makeNotification(
          approved ? 'Budget approved' : 'Budget rejected',
          approved
            ? `${request.title} was approved. ${campaign ? 'HR can now assign the team.' : 'The expense can be processed.'}`
            : `${request.title} was rejected. ${action.note || 'See Finance for details.'}`,
          approved ? 'success' : 'error',
          request.departmentId,
          campaign ? `#/workflows?focus=${workflow?.id ?? ''}` : '#/finance',
        ),
      );
      if (approved && workflow) {
        next = withNotification(next, makeNotification(
          'Staffing required',
          `Finance approved the budget for ${workflow.name}. Assign the delivery team.`,
          'info', 'hr', `#/workflows?focus=${workflow.id}`,
        ));
      }

      return next;
    }

    case 'CREATE_EXPENSE_REQUEST': {
      const request: BudgetRequest = {
        ...action.input,
        id: nextNumericId('BR', state.budgetRequests.map((item) => item.id)),
        status: 'pending',
        submittedAt: new Date().toISOString(),
      };

      let next: WorkspaceState = {
        ...state,
        budgetRequests: [request, ...state.budgetRequests],
      };

      next = withActivityAndNotification(
        next,
        makeActivity(
          action.actor,
          'requested an expense approval',
          `${request.title} · $${request.amount.toLocaleString('en-US')}`,
          request.departmentId,
          'finance',
          '#/finance',
        ),
        makeNotification(
          'Expense approval requested',
          `${request.title} · $${request.amount.toLocaleString('en-US')} is awaiting Finance review.`,
          'warning',
          'finance',
          '#/finance',
        ),
      );

      return next;
    }

    case 'ASSIGN_WORKFLOW_TEAM': {
      const workflow = state.workflows.find((item) => item.id === action.workflowId);
      if (!workflow) return state;
      if (action.employeeIds.length === 0) return state;

      const now = new Date().toISOString();
      const names = action.employeeIds
        .map((id) => state.employees.find((employee) => employee.id === id)?.name)
        .filter(Boolean)
        .join(', ');

      const updatedWorkflow: Workflow = {
        ...workflow,
        assigneeIds: action.employeeIds,
        status: 'ops-planning',
        currentStage: 'ops-planning',
        updatedAt: now,
        events: [
          ...workflow.events,
          {
            id: uid('EVT'),
            stage: 'ops-planning',
            at: now,
            byId: action.actor.id,
            byName: action.actor.name,
            note: `${action.employeeIds.length} team member(s) assigned: ${names}. Operations can now build the delivery plan.`,
            systemNote: {
              source: 'Team members assigned: {names} ({count}). Operations can now build the delivery plan.',
              params: { names, count: action.employeeIds.length },
            },
          },
        ],
      };

      const campaign = state.campaigns.find((item) => item.id === workflow.campaignId);

      let next: WorkspaceState = {
        ...state,
        workflows: state.workflows.map((item) => (item.id === workflow.id ? updatedWorkflow : item)),
        campaigns: campaign
          ? state.campaigns.map((item) =>
              item.id === campaign.id ? { ...item, teamIds: action.employeeIds } : item,
            )
          : state.campaigns,
      };

      next = withActivityAndNotification(
        next,
        makeActivity(
          action.actor,
          'assigned a cross-department team',
          `${workflow.name} · ${action.employeeIds.length} people`,
          'hr',
          'hr',
          `#/workflows?focus=${workflow.id}`,
        ),
        makeNotification(
          'Team assigned — delivery plan needed',
          `${workflow.name} is ready for Operations planning with ${action.employeeIds.length} assignee(s).`,
          'info',
          'operations',
          '#/operations',
        ),
      );

      return next;
    }

    case 'CREATE_OPS_PLAN': {
      const workflow = state.workflows.find((item) => item.id === action.workflowId);
      if (!workflow) return state;
      const campaign = state.campaigns.find((item) => item.id === workflow.campaignId);
      if (!campaign) return state;

      const now = new Date().toISOString();
      const projectId = nextNumericId('PRJ', state.projects.map((item) => item.id));
      const projectKey = uniqueProjectKey(action.projectName, state.projects);

      const project: Project = {
        id: projectId,
        key: projectKey,
        name: action.projectName,
        departmentId: 'operations',
        status: 'active',
        progress: 0,
        budget: campaign.budget,
        spent: campaign.spend,
        startDate: isoOffsetDays(0),
        dueDate: action.dueDate,
        ownerId: workflow.assigneeIds[0] ?? '',
        campaignId: campaign.id,
        workflowId: workflow.id,
        description: `Operational delivery plan for ${campaign.name}, created from workflow ${workflow.code}.`,
      };

      const newTasks: Task[] = action.taskTitles.map((title, index) => ({
        id: nextNumericId('TSK', []),
        key: `${projectKey}-${101 + index}`,
        title,
        projectId,
        assigneeId:
          workflow.assigneeIds.length > 0
            ? workflow.assigneeIds[index % workflow.assigneeIds.length]
            : undefined,
        status: 'todo',
        priority: index === 0 ? 'high' : 'medium',
        dueDate: action.dueDate,
        labels: ['workflow', campaign.code.toLowerCase()],
        jiraSynced: false,
        workflowId: workflow.id,
      }));

      const updatedWorkflow: Workflow = {
        ...workflow,
        status: 'in-flight',
        currentStage: 'in-flight',
        projectId,
        taskIds: newTasks.map((task) => task.id),
        updatedAt: now,
        events: [
          ...workflow.events,
          {
            id: uid('EVT'),
            stage: 'in-flight',
            at: now,
            byId: action.actor.id,
            byName: action.actor.name,
            note: `Project ${projectId} (${projectKey}) created with ${newTasks.length} tasks. Connect a Jira project to create issues.`,
            systemNote: {
              source: 'Project {id} ({key}) created with {count} tasks. Connect a Jira project to create issues.',
              params: { id: projectId, key: projectKey, count: newTasks.length },
            },
          },
        ],
      };

      let next: WorkspaceState = {
        ...state,
        projects: [project, ...state.projects],
        tasks: [...newTasks, ...state.tasks],
        workflows: state.workflows.map((item) => (item.id === workflow.id ? updatedWorkflow : item)),
        campaigns: state.campaigns.map((item) =>
          item.id === campaign.id ? { ...item, status: 'active' } : item,
        ),
      };

      next = withActivityAndNotification(
        next,
        makeActivity(
          action.actor,
          'created an operational delivery plan',
          `${project.name} · ${newTasks.length} tasks`,
          'operations',
          'operations',
          `#/operations?focus=${projectId}`,
        ),
        makeNotification(
          'Campaign is now live',
          `${campaign.name} moved to active. ${newTasks.length} operational tasks are being tracked.`,
          'success',
          'marketing',
          '#/marketing',
        ),
      );

      return next;
    }

    /* ------------------------------- Tasks --------------------------------- */

    case 'CREATE_TASK': {
      const project = state.projects.find((item) => item.id === action.input.projectId);
      if (!project) return state;

      const task: Task = {
        ...action.input,
        id: nextNumericId('TSK', state.tasks.map((item) => item.id)),
        key: nextTaskKey(project.key, state.tasks),
        jiraSynced: false,
        workflowId: project.workflowId,
      };

      let next: WorkspaceState = {
        ...state,
        tasks: [task, ...state.tasks],
      };

      next = settleWorkflowProgress(next, project.id, action.actor);
      next = withActivity(
        next,
        makeActivity(
          action.actor,
          'created a task',
          `${task.key} · ${task.title}`,
          'operations',
          'operations',
          '#/operations',
        ),
      );
      return next;
    }

    case 'UPDATE_TASK': {
      const task = state.tasks.find((item) => item.id === action.taskId);
      if (!task) return state;

      const updated = { ...task, ...action.patch };
      let next: WorkspaceState = {
        ...state,
        tasks: state.tasks.map((item) => (item.id === task.id ? updated : item)),
      };
      next = settleWorkflowProgress(next, task.projectId, action.actor);
      next = withActivity(
        next,
        makeActivity(
          action.actor,
          'updated a task',
          `${updated.key} · ${updated.title}`,
          'operations',
          'operations',
          '#/operations',
        ),
      );
      return next;
    }

    case 'MOVE_TASK': {
      const task = state.tasks.find((item) => item.id === action.taskId);
      if (!task || task.status === action.status) return state;

      const updated: Task = { ...task, status: action.status };
      let next: WorkspaceState = {
        ...state,
        tasks: state.tasks.map((item) => (item.id === task.id ? updated : item)),
      };

      next = settleWorkflowProgress(next, task.projectId, action.actor);
      next = withActivity(
        next,
        makeActivity(
          action.actor,
          'moved a task',
          `${task.key} → ${action.status.replace('-', ' ')}`,
          'operations',
          'operations',
          '#/operations',
        ),
      );
      return next;
    }

    case 'DELETE_TASK': {
      const task = state.tasks.find((item) => item.id === action.taskId);
      if (!task) return state;

      let next: WorkspaceState = {
        ...state,
        tasks: state.tasks.filter((item) => item.id !== task.id),
        workflows: state.workflows.map((workflow) =>
          workflow.taskIds.includes(task.id)
            ? { ...workflow, taskIds: workflow.taskIds.filter((id) => id !== task.id) }
            : workflow,
        ),
      };

      next = settleWorkflowProgress(next, task.projectId, action.actor);
      next = withActivity(
        next,
        makeActivity(
          action.actor,
          'deleted a task',
          `${task.key} · ${task.title}`,
          'operations',
          'operations',
          '#/operations',
        ),
      );
      return next;
    }

    /* ------------------------------ Projects ------------------------------- */

    case 'CREATE_PROJECT': {
      const project: Project = {
        ...action.input,
        id: nextNumericId('PRJ', state.projects.map((item) => item.id)),
        progress: 0,
        spent: 0,
      };

      let next: WorkspaceState = { ...state, projects: [project, ...state.projects] };
      next = withActivity(
        next,
        makeActivity(
          action.actor,
          'created a project',
          project.name,
          project.departmentId,
          'operations',
          '#/operations',
        ),
      );
      return next;
    }

    case 'UPDATE_PROJECT': {
      const project = state.projects.find((item) => item.id === action.projectId);
      if (!project) return state;
      const updated = { ...project, ...action.patch };
      let next: WorkspaceState = {
        ...state,
        projects: state.projects.map((item) => (item.id === project.id ? updated : item)),
      };
      next = withActivity(
        next,
        makeActivity(action.actor, 'updated a project', project.name, 'operations', 'operations', '#/operations'),
      );
      return next;
    }

    case 'DELETE_PROJECT': {
      const project = state.projects.find((item) => item.id === action.projectId);
      if (!project) return state;

      let next: WorkspaceState = {
        ...state,
        projects: state.projects.filter((item) => item.id !== project.id),
        tasks: state.tasks.filter((task) => task.projectId !== project.id),
        workflows: state.workflows.map((workflow) =>
          workflow.projectId === project.id
            ? { ...workflow, projectId: undefined, taskIds: [] }
            : workflow,
        ),
      };
      next = withActivity(
        next,
        makeActivity(action.actor, 'deleted a project', project.name, 'operations', 'operations', '#/operations'),
      );
      return next;
    }

    /* -------------------------------- HR ----------------------------------- */

    case 'CREATE_EMPLOYEE': {
      const employee: Employee = {
        ...action.input,
        id: nextNumericId('EMP', state.employees.map((item) => item.id)),
      };
      let next: WorkspaceState = { ...state, employees: [employee, ...state.employees] };
      next = withActivity(
        next,
        makeActivity(
          action.actor,
          'added an employee',
          `${employee.name} · ${employee.role}`,
          'hr',
          'hr',
          '#/hr',
        ),
      );
      return next;
    }

    case 'UPDATE_EMPLOYEE': {
      const employee = state.employees.find((item) => item.id === action.employeeId);
      if (!employee) return state;
      const updated = { ...employee, ...action.patch };
      let next: WorkspaceState = {
        ...state,
        employees: state.employees.map((item) => (item.id === employee.id ? updated : item)),
      };
      next = withActivity(
        next,
        makeActivity(action.actor, 'updated an employee profile', employee.name, 'hr', 'hr', '#/hr'),
      );
      return next;
    }

    case 'DELETE_EMPLOYEE': {
      const employee = state.employees.find((item) => item.id === action.employeeId);
      if (!employee) return state;

      let next: WorkspaceState = {
        ...state,
        employees: state.employees.filter((item) => item.id !== employee.id),
        campaigns: state.campaigns.map((campaign) => ({
          ...campaign,
          teamIds: campaign.teamIds.filter((id) => id !== employee.id),
        })),
        workflows: state.workflows.map((workflow) => ({
          ...workflow,
          assigneeIds: workflow.assigneeIds.filter((id) => id !== employee.id),
        })),
        tasks: state.tasks.map((task) =>
          task.assigneeId === employee.id ? { ...task, assigneeId: undefined } : task,
        ),
        leaveRequests: state.leaveRequests.filter((request) => request.employeeId !== employee.id),
      };
      next = withActivity(
        next,
        makeActivity(action.actor, 'removed an employee', employee.name, 'hr', 'hr', '#/hr'),
      );
      return next;
    }

    case 'CREATE_LEAVE_REQUEST': {
      const request: LeaveRequest = {
        ...action.input,
        id: nextNumericId('LR', state.leaveRequests.map((item) => item.id)),
        status: 'pending',
        submittedAt: new Date().toISOString(),
      };
      let next: WorkspaceState = { ...state, leaveRequests: [request, ...state.leaveRequests] };
      next = withActivityAndNotification(
        next,
        makeActivity(action.actor, 'submitted a leave request', `${request.days} day(s)`, 'hr', 'hr', '#/hr'),
        makeNotification(
          'Leave request submitted',
          `${request.days} day(s) of ${request.type} leave is awaiting approval.`,
          'info',
          'hr',
          '#/hr',
        ),
      );
      return next;
    }

    case 'DECIDE_LEAVE': {
      const request = state.leaveRequests.find((item) => item.id === action.requestId);
      if (!request || request.status !== 'pending') return state;

      const employee = state.employees.find((item) => item.id === request.employeeId);
      let next: WorkspaceState = {
        ...state,
        leaveRequests: state.leaveRequests.map((item) =>
          item.id === request.id
            ? { ...item, status: action.decision, decidedById: action.actor.id }
            : item,
        ),
      };
      next = withActivity(
        next,
        makeActivity(
          action.actor,
          action.decision === 'approved' ? 'approved leave' : 'rejected leave',
          `${employee?.name ?? 'Employee'} · ${request.days} day(s)`,
          'hr',
          'hr',
          '#/hr',
        ),
      );
      return next;
    }

    case 'CREATE_VACANCY': {
      const vacancy: JobVacancy = {
        ...action.input,
        id: nextNumericId('JOB', state.vacancies.map((item) => item.id)),
        applicants: 0,
        postedAt: isoOffsetDays(0),
      };
      let next: WorkspaceState = { ...state, vacancies: [vacancy, ...state.vacancies] };
      next = withActivity(
        next,
        makeActivity(action.actor, 'opened a vacancy', vacancy.title, 'hr', 'hr', '#/hr'),
      );
      return next;
    }

    case 'UPDATE_VACANCY': {
      return {
        ...state,
        vacancies: state.vacancies.map((vacancy) =>
          vacancy.id === action.vacancyId ? { ...vacancy, ...action.patch } : vacancy,
        ),
      };
    }

    case 'MOVE_CANDIDATE': {
      const candidate = state.candidates.find((item) => item.id === action.candidateId);
      if (!candidate || candidate.stage === action.stage) return state;

      const updated: Candidate = { ...candidate, stage: action.stage };
      let next: WorkspaceState = {
        ...state,
        candidates: state.candidates.map((item) => (item.id === candidate.id ? updated : item)),
        vacancies: state.vacancies.map((vacancy) =>
          vacancy.id === candidate.vacancyId && action.stage === 'hired'
            ? { ...vacancy, applicants: vacancy.applicants }
            : vacancy,
        ),
      };
      next = withActivity(
        next,
        makeActivity(
          action.actor,
          'moved a candidate',
          `${candidate.name} → ${action.stage}`,
          'hr',
          'hr',
          '#/hr',
        ),
      );
      return next;
    }

    /* ------------------------------- Sales --------------------------------- */

    case 'CREATE_CUSTOMER': {
      const customer: Customer = {
        ...action.input,
        id: nextNumericId('CUS', state.customers.map((item) => item.id)),
        since: isoOffsetDays(0),
      };
      let next: WorkspaceState = { ...state, customers: [customer, ...state.customers] };
      next = withActivity(
        next,
        makeActivity(action.actor, 'created a customer', customer.name, 'sales', 'sales', '#/sales'),
      );
      return next;
    }

    case 'UPDATE_CUSTOMER': {
      return {
        ...state,
        customers: state.customers.map((customer) =>
          customer.id === action.customerId ? { ...customer, ...action.patch } : customer,
        ),
      };
    }

    case 'CREATE_LEAD': {
      const lead: Lead = {
        ...action.input,
        stage: action.input.stage ?? 'new',
        id: nextNumericId('LD', state.leads.map((item) => item.id)),
        createdAt: isoOffsetDays(0),
      };
      let next: WorkspaceState = { ...state, leads: [lead, ...state.leads] };
      next = withActivity(
        next,
        makeActivity(action.actor, 'created a lead', `${lead.company} · $${lead.value.toLocaleString('en-US')}`, 'sales', 'sales', '#/sales'),
      );
      return next;
    }

    case 'UPDATE_LEAD': {
      return {
        ...state,
        leads: state.leads.map((lead) =>
          lead.id === action.leadId ? { ...lead, ...action.patch } : lead,
        ),
      };
    }

    case 'MOVE_LEAD': {
      const lead = state.leads.find((item) => item.id === action.leadId);
      if (!lead || lead.stage === action.stage) return state;

      const updated: Lead = { ...lead, stage: action.stage };
      let next: WorkspaceState = {
        ...state,
        leads: state.leads.map((item) => (item.id === lead.id ? updated : item)),
      };

      // Winning a lead converts it into a customer record, demonstrating a
      // cross-object sales workflow rather than a disconnected kanban board.
      if (action.stage === 'won' && !lead.customerId) {
        const customer: Customer = {
          id: nextNumericId('CUS', next.customers.map((item) => item.id)),
          name: lead.company,
          industry: 'New customer',
          contactName: lead.name,
          email: '',
          health: 'healthy',
          arr: lead.value,
          since: isoOffsetDays(0),
          ownerId: lead.ownerId,
          location: '—',
        };
        next = {
          ...next,
          customers: [customer, ...next.customers],
          leads: next.leads.map((item) =>
            item.id === lead.id ? { ...updated, customerId: customer.id } : item,
          ),
        };
      }

      next = withActivity(
        next,
        makeActivity(
          action.actor,
          'moved a lead',
          `${lead.company} → ${action.stage}`,
          'sales',
          'sales',
          '#/sales',
        ),
      );
      return next;
    }

    case 'DELETE_LEAD': {
      const lead = state.leads.find((item) => item.id === action.leadId);
      if (!lead) return state;
      let next: WorkspaceState = {
        ...state,
        leads: state.leads.filter((item) => item.id !== lead.id),
      };
      next = withActivity(
        next,
        makeActivity(action.actor, 'deleted a lead', lead.company, 'sales', 'sales', '#/sales'),
      );
      return next;
    }

    case 'CREATE_DEAL': {
      const deal: Deal = {
        ...action.input,
        id: nextNumericId('DL', state.deals.map((item) => item.id)),
      };
      let next: WorkspaceState = { ...state, deals: [deal, ...state.deals] };
      next = withActivity(
        next,
        makeActivity(action.actor, 'created a deal', `${deal.name} · $${deal.value.toLocaleString('en-US')}`, 'sales', 'sales', '#/sales'),
      );
      return next;
    }

    case 'MOVE_DEAL': {
      const deal = state.deals.find((item) => item.id === action.dealId);
      if (!deal || deal.stage === action.stage) return state;
      const probability =
        action.stage === 'won' ? 100 : action.stage === 'lost' ? 0 : deal.probability;
      let next: WorkspaceState = {
        ...state,
        deals: state.deals.map((item) =>
          item.id === deal.id ? { ...item, stage: action.stage, probability } : item,
        ),
      };
      next = withActivity(
        next,
        makeActivity(action.actor, 'moved a deal', `${deal.name} → ${action.stage}`, 'sales', 'sales', '#/sales'),
      );
      return next;
    }

    /* ------------------------------ Finance -------------------------------- */

    case 'CREATE_TRANSACTION': {
      const transaction: Transaction = {
        ...action.input,
        id: nextNumericId('TRX', state.transactions.map((item) => item.id)),
      };
      let next: WorkspaceState = {
        ...state,
        transactions: [transaction, ...state.transactions],
        departments: state.departments.map((department) =>
          department.id === transaction.departmentId && transaction.status === 'posted'
            ? {
                ...department,
                spent:
                  transaction.type === 'expense'
                    ? addUsd(department.spent, transaction.amount)
                    : department.spent,
              }
            : department,
        ),
      };
      next = withActivity(
        next,
        makeActivity(
          action.actor,
          transaction.type === 'revenue' ? 'recorded revenue' : 'recorded an expense',
          `${transaction.description} · $${transaction.amount.toLocaleString('en-US')}`,
          transaction.departmentId,
          'finance',
          '#/finance',
        ),
      );
      return next;
    }

    /* --------------------------- Notifications ----------------------------- */

    case 'MARK_NOTIFICATION_READ':
      return {
        ...state,
        notifications: state.notifications.map((notification) =>
          notification.id === action.notificationId
            ? { ...notification, read: true }
            : notification,
        ),
      };

    case 'MARK_ALL_NOTIFICATIONS_READ':
      return {
        ...state,
        notifications: state.notifications.map((notification) => ({ ...notification, read: true })),
      };

    default:
      return state;
  }
}

