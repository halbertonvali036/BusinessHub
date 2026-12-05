import { invokeWorkspace } from './repository';
import { t } from '../i18n';

/**
 * Client for the BusinessHub AI assistant.
 *
 * Everything the assistant shows comes from one of two real sources:
 *   - `assistant.insights` — a resolver that reads the caller's own,
 *     permission-filtered BusinessHub workspace and returns facts computed on
 *     the server. Nothing here calculates business figures in the browser.
 *   - Rovo chat — the Atlassian agent named `BusinessHub AI`, launched through
 *     the supported `@forge/bridge` rovo API. The agent calls the same server
 *     actions, so the numbers it quotes are the same database facts.
 *
 * There is deliberately no local reply generator: the page never fabricates a
 * model answer.
 */

/* -------------------------------------------------------------------------- *
 * Analysis document
 * -------------------------------------------------------------------------- */

export type AssistantFocus =
  | 'overview'
  | 'finance'
  | 'delivery'
  | 'workload'
  | 'marketing'
  | 'sales'
  | 'workflows'
  | 'executive';

export type AssistantRisk = {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  source: string;
};

export type AssistantRecommendation = {
  id: string;
  priority: 'high' | 'medium' | 'low';
  action: string;
  rationale: string;
  owner: string;
};

type Department = { id: string; name: string };

export type FinanceFacts = {
  envelopes: Array<{
    id: string;
    name: string;
    budget: number;
    spent: number;
    remaining: number;
    utilisationPct: number;
    overBudget: boolean;
  }>;
  totals: {
    budget: number;
    spent: number;
    pendingApprovalValue: number;
    postedExpenses: number;
    postedRevenue: number;
  };
  approvals: {
    pending: number;
    campaignRequests: number;
    expenseRequests: number;
    oldestPendingDays: number;
  };
  transactions: { posted: number; pending: number; pendingValue: number };
};

export type MarketingFacts = {
  byStatus: Record<string, number>;
  byChannel: Record<string, number>;
  liveCampaigns: number;
  spend: number;
  revenue: number;
  campaigns: Array<{
    id: string;
    name: string;
    channel: string;
    status: string;
    budget: number;
    spend: number;
    revenue: number;
    roiPct: number | null;
    budgetUsedPct: number;
  }>;
};

export type SalesFacts = {
  leads: { total: number; byStage: Record<string, number> };
  openDeals: number;
  pipeline: number;
  weightedPipeline: number;
  dealsByStage: Record<string, number>;
  overdueDeals: number;
  customers: { total: number; byHealth: Record<string, number>; arr: number };
};

export type DeliveryFacts = {
  projects: {
    total: number;
    byStatus: Record<string, number>;
    blocked: Array<{ id: string; key: string; name: string; dueDate: string }>;
  };
  tasks: {
    total: number;
    open: number;
    byStatus: Record<string, number>;
    overdue: number;
    dueWithin7Days: number;
    unassigned: number;
    jiraLinked: number;
    jiraPending: number;
  };
  overdueTasks: Array<{
    id: string;
    key: string;
    title: string;
    dueDate: string;
    daysOverdue: number;
    assigneeId: string | null;
    projectId: string;
  }>;
};

export type WorkflowFacts = {
  total: number;
  byStatus: Record<string, number>;
  byStage: Record<string, number>;
  active: number;
  stalled: number;
  longestInStage: Array<{
    id: string;
    code: string;
    name: string;
    status: string;
    currentStage: string;
    daysInStage: number;
  }>;
  /** Per-stage average and longest time, built from the same active workflows. */
  bottlenecks: Array<{
    stage: string;
    stageLabel: string;
    active: number;
    averageDaysInStage: number;
    longestDaysInStage: number;
    workflows: string[];
  }>;
  inconsistencies: string[];
};

export type PeopleFacts = {
  total: number;
  byDepartment: Record<string, number>;
  workload: Array<{
    id: string;
    name: string;
    departmentId: string;
    status: string;
    openTasks: number;
    overdueTasks: number;
    utilisation: number | null;
  }>;
  overloaded: Array<{ id: string; name: string; openTasks: number }>;
  unassignedTasks: number;
  vacancies?: { open: number; total: number };
  leave?: { pending: number };
};

export type AnalysisFacts = {
  organisation: {
    departments: Department[];
    employees: number;
    records: { campaigns: number; workflows: number; projects: number; tasks: number };
  };
  finance?: FinanceFacts;
  marketing?: MarketingFacts;
  sales?: SalesFacts;
  delivery: DeliveryFacts;
  workflows?: WorkflowFacts;
  people?: PeopleFacts;
};

export type ReportSection = { id: string; title: string; facts: string[] };

export type AssistantAnalysis = {
  generatedAt: string;
  revision: number;
  role: string;
  currency: string;
  asOfDate: string;
  focus: AssistantFocus;
  facts: AnalysisFacts;
  risks: AssistantRisk[];
  recommendations: AssistantRecommendation[];
  /** Top three recommendations in the server's deterministic priority order. */
  nextActions: Array<AssistantRecommendation & { rank: number }>;
  /** Sections the caller's role may not read; omitted from `facts` above. */
  restricted: string[];
  notes: string[];
  /** Server-authored instruction about how the data may be described. */
  disclosure?: string;
  /** Present only for the executive focus. */
  sections?: ReportSection[];
  summary?: { risks: number; criticalRisks: number; recommendations: number };
};

/* -------------------------------------------------------------------------- *
 * Task proposals (the only write capability the assistant has)
 * -------------------------------------------------------------------------- */

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export type TaskProposalInput = {
  title: string;
  /** Project key or name; the server resolves it against visible projects. */
  project: string;
  dueDate?: string;
  priority: TaskPriority;
  details?: string;
  /** Exact employee name; the server refuses ambiguous or unknown names. */
  assignee?: string;
  createJiraIssue?: boolean;
};

export type TaskPreview = {
  title: string;
  project: { id: string; key: string; name: string };
  priority: string;
  dueDate: string;
  dueDateDefaulted: boolean;
  assignee: { id: string; name: string } | null;
  details: string;
  createJiraIssue: boolean;
  jiraProjectConnected: boolean;
};

export type PreparedTask = {
  confirmationToken: string;
  confirmationCode: string;
  expiresAt: string;
  expiresInSeconds: number;
  preview: TaskPreview;
  instruction: string;
  note: string;
};

export type CreatedTask = {
  task: {
    id: string;
    key: string;
    title: string;
    status: string;
    priority: string;
    dueDate: string;
    projectId: string;
  };
  jira: {
    attempted: boolean;
    ok?: boolean;
    key?: string;
    status?: string;
    code?: string;
    message?: string;
  };
  auditOperation: string;
  message: string;
};

/* -------------------------------------------------------------------------- *
 * Resolver calls
 * -------------------------------------------------------------------------- */

/** Read the caller's own analysis. The server filters every section by role. */
export function loadAnalysis(focus: AssistantFocus = 'overview'): Promise<AssistantAnalysis> {
  return invokeWorkspace<AssistantAnalysis>('assistant.insights', { focus });
}

/**
 * Validate a proposed task and receive a one-time confirmation code.
 * Creates nothing. The server re-checks the role, the project and the assignee.
 */
export function prepareTask(input: TaskProposalInput): Promise<PreparedTask> {
  return invokeWorkspace<PreparedTask>('assistant.prepareTask', input);
}

/**
 * Create the prepared task. The server reads the task fields from its own
 * stored proposal, so the created record always matches the preview the user
 * confirmed. A repeated confirmation replays the same request idempotently.
 */
export function confirmTask(
  confirmationToken: string,
  confirmationCode: string,
): Promise<CreatedTask> {
  return invokeWorkspace<CreatedTask>('assistant.confirmTask', {
    confirmationToken,
    confirmationCode,
  });
}

/* -------------------------------------------------------------------------- *
 * Rovo chat
 * -------------------------------------------------------------------------- */

/**
 * The agent declared in manifest.yml (`rovo:agent`). `rovo.open` can only open
 * agents that belong to this app, which is exactly what this is.
 */
export const ROVO_AGENT = {
  key: 'businesshub-ai',
  name: 'BusinessHub AI',
} as const;

/**
 * The read-only tools exposed by the `rovo:mcp` module in manifest.yml. This
 * list mirrors the manifest; the module exposes only GET actions, never the
 * prepare/confirm task pair. External MCP access is disabled until a site admin
 * turns it on under Apps -> Sites -> Connected apps in Atlassian Administration.
 */
export const ROVO_MCP = {
  // The UUID is the part after `ari:cloud:ecosystem::app/` in `app.id`.
  endpoint: 'https://mcp.atlassian.com/forge/2eb22fe1-cf48-4070-af97-d3654051a7a7',
  serverName: 'BusinessHub Insights',
  tools: [
    { key: 'businesshub-enterprise-report', label: 'Enterprise evidence report' },
    { key: 'businesshub-simulate-scenario', label: 'Compare a business scenario' },
    { key: 'businesshub-business-overview', label: 'Business overview' },
    { key: 'businesshub-financial-analysis', label: 'Financial analysis' },
    { key: 'businesshub-delivery-risks', label: 'Delivery risks' },
    { key: 'businesshub-workload-analysis', label: 'Workload analysis' },
    { key: 'businesshub-campaign-analysis', label: 'Campaign analysis' },
    { key: 'businesshub-sales-analysis', label: 'Sales analysis' },
    { key: 'businesshub-workflow-analysis', label: 'Workflow analysis' },
    { key: 'businesshub-executive-report', label: 'Executive report' },
  ],
} as const;

/**
 * - `enabled`     Rovo is active on this site and the agent can be opened.
 * - `disabled`    Rovo exists but is not activated for this tenant.
 * - `unavailable` The host product or view cannot open Rovo chat at all.
 */
export type RovoStatus = 'enabled' | 'disabled' | 'unavailable';

/**
 * Ask the Atlassian runtime whether Rovo is available. The bridge call is
 * imported lazily so the page still renders (with real analysis) when the app
 * is opened outside a Forge iframe.
 */
export async function rovoStatus(): Promise<RovoStatus> {
  if (typeof window === 'undefined' || window.top === window.self) return 'unavailable';
  try {
    const { rovo } = await import('@forge/bridge');
    return (await rovo.isEnabled()) ? 'enabled' : 'disabled';
  } catch {
    return 'unavailable';
  }
}

/**
 * Open Rovo chat on the BusinessHub agent, optionally pre-filling a question.
 * Throws if the host product does not support Rovo; callers show that message.
 */
export async function openRovo(prompt?: string): Promise<void> {
  const { rovo } = await import('@forge/bridge');
  const language = t('Answer in English.');
  await rovo.open({
    type: 'forge',
    agentKey: ROVO_AGENT.key,
    agentName: ROVO_AGENT.name,
    prompt: prompt?.trim()
      ? `${language}\n${prompt.trim()}`
      : `${language} ${t('Give me an executive summary of business health.')}`,
  });
}

/**
 * Suggested questions. Each one both focuses the local analysis (so the page
 * shows the matching recorded facts immediately) and can be handed to Rovo as
 * a starter prompt. They are intentionally limited to capabilities the agent
 * actually has.
 */
export const SUGGESTED_PROMPTS: Array<{
  label: string;
  prompt: string;
  focus: AssistantFocus;
}> = [
  {
    label: 'Executive summary',
    prompt: 'Give me an executive summary of business health.',
    focus: 'executive',
  },
  {
    label: 'Budget risk',
    prompt: 'Which budgets are at risk of overrunning, and what is pending approval?',
    focus: 'finance',
  },
  {
    label: 'Overdue delivery',
    prompt: 'What delivery work is overdue or blocked?',
    focus: 'delivery',
  },
  {
    label: 'Workload',
    prompt: 'Who is overloaded and what should be rebalanced?',
    focus: 'workload',
  },
  {
    label: 'Campaign ROI',
    prompt: 'How are our campaigns performing against budget?',
    focus: 'marketing',
  },
  {
    label: 'Sales pipeline',
    prompt: 'What is the state of the sales pipeline and customer health?',
    focus: 'sales',
  },
  {
    label: 'Workflow stalls',
    prompt: 'What is blocking our cross-department workflows?',
    focus: 'workflows',
  },
  {
    label: 'Biggest bottleneck',
    prompt: 'Which workflow stage is the biggest bottleneck, and what should we do first?',
    focus: 'workflows',
  },
];

/** Focus tabs shown above the analysis. */
export const FOCUS_TABS: Array<{ id: AssistantFocus; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'finance', label: 'Finance' },
  { id: 'delivery', label: 'Delivery' },
  { id: 'workload', label: 'Workload' },
  { id: 'marketing', label: 'Marketing' },
  { id: 'sales', label: 'Sales' },
  { id: 'workflows', label: 'Workflows' },
  { id: 'executive', label: 'Executive report' },
];
