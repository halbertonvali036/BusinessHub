/**
 * BusinessHub domain model.
 *
 * These types describe the workspace served by the Forge resolver and stored
 * in Forge SQL. They intentionally mirror the backend projection so the UI and
 * service layer stay independent of the storage implementation.
 */

export type DepartmentId = 'hr' | 'marketing' | 'sales' | 'finance' | 'operations';

export type ThemeMode = 'light' | 'dark' | 'system';

export type Priority = 'low' | 'medium' | 'high' | 'urgent';

export type Actor = {
  id: string;
  name: string;
};

export type Department = {
  id: DepartmentId;
  name: string;
  shortName: string;
  headId: string;
  headcount: number;
  budget: number;
  spent: number;
  /** Tailwind-independent hex used by charts and avatars. */
  color: string;
  description: string;
};

export type EmployeeStatus = 'active' | 'onboarding' | 'on-leave';

export type Employee = {
  id: string;
  name: string;
  role: string;
  departmentId: DepartmentId;
  email: string;
  location: string;
  status: EmployeeStatus;
  startDate: string;
  skills: string[];
  utilization: number;
  managerId?: string;
  phone?: string;
};

export type CampaignStatus =
  | 'draft'
  | 'pending-approval'
  | 'approved'
  | 'rejected'
  | 'active'
  | 'paused'
  | 'completed';

export type CampaignChannel =
  | 'ABM'
  | 'Email'
  | 'Paid Search'
  | 'Paid Social'
  | 'Events'
  | 'Content'
  | 'Partner'
  | 'PR';

export type Campaign = {
  id: string;
  code: string;
  name: string;
  channel: CampaignChannel;
  status: CampaignStatus;
  budget: number;
  spend: number;
  startDate: string;
  endDate: string;
  ownerId: string;
  teamIds: string[];
  goal: string;
  leads: number;
  conversions: number;
  revenue: number;
  budgetRequestId?: string;
  workflowId?: string;
  /**
   * Set by the server projection when this role may not see campaign money.
   * `budget`, `spend` and `revenue` are then zero placeholders, not records:
   * read this flag instead of testing the amounts for zero.
   */
  budgetRestricted?: boolean;
};

export type CampaignInput = {
  name: string;
  channel: CampaignChannel;
  budget: number;
  startDate: string;
  endDate: string;
  ownerId: string;
  goal: string;
  teamIds?: string[];
};

export type BudgetRequestStatus = 'pending' | 'approved' | 'rejected';

export type BudgetRequest = {
  id: string;
  title: string;
  departmentId: DepartmentId;
  amount: number;
  requestedById: string;
  status: BudgetRequestStatus;
  submittedAt: string;
  decidedAt?: string;
  decidedById?: string;
  decisionNote?: string;
  category?: string;
  campaignId?: string;
  projectId?: string;
  /** Used to distinguish campaign budgets from operational expenses. */
  kind: 'campaign' | 'expense';
};

export type CustomerHealth = 'healthy' | 'at-risk' | 'churned';

export type Customer = {
  id: string;
  name: string;
  industry: string;
  contactName: string;
  email: string;
  health: CustomerHealth;
  arr: number;
  since: string;
  ownerId: string;
  location: string;
};

export type LeadStage = 'new' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost';

export type Lead = {
  id: string;
  name: string;
  company: string;
  value: number;
  stage: LeadStage;
  source: string;
  ownerId: string;
  createdAt: string;
  customerId?: string;
  notes?: string;
};

export type Deal = {
  id: string;
  name: string;
  customerId: string;
  value: number;
  stage: LeadStage;
  probability: number;
  closeDate: string;
  ownerId: string;
};

export type ProjectStatus = 'planning' | 'active' | 'blocked' | 'completed';

export type Project = {
  id: string;
  key: string;
  name: string;
  departmentId: DepartmentId;
  status: ProjectStatus;
  progress: number;
  budget: number;
  spent: number;
  startDate: string;
  dueDate: string;
  ownerId: string;
  campaignId?: string;
  workflowId?: string;
  description: string;
  jiraConnected?: boolean;
};

export type TaskStatus = 'backlog' | 'todo' | 'in-progress' | 'review' | 'done';

export type Task = {
  id: string;
  key: string;
  title: string;
  projectId: string;
  assigneeId?: string;
  status: TaskStatus;
  priority: Priority;
  dueDate: string;
  labels: string[];
  jiraSynced: boolean;
  jiraState?: 'unlinked' | 'pending' | 'linked';
  description?: string;
  workflowId?: string;
};

export type TransactionType = 'revenue' | 'expense';

export type TransactionStatus = 'posted' | 'pending';

export type Transaction = {
  id: string;
  date: string;
  description: string;
  amount: number;
  type: TransactionType;
  departmentId: DepartmentId;
  category: string;
  status: TransactionStatus;
  reference: string;
};

export type LeaveType = 'annual' | 'sick' | 'parental' | 'unpaid';

export type LeaveRequest = {
  id: string;
  employeeId: string;
  type: LeaveType;
  startDate: string;
  endDate: string;
  days: number;
  status: 'pending' | 'approved' | 'rejected';
  reason: string;
  submittedAt: string;
  decidedById?: string;
};

export type VacancyStatus = 'open' | 'paused' | 'closed';

export type JobVacancy = {
  id: string;
  title: string;
  departmentId: DepartmentId;
  location: string;
  type: 'Full-time' | 'Contract' | 'Part-time';
  applicants: number;
  status: VacancyStatus;
  postedAt: string;
  hiringManagerId: string;
};

export type CandidateStage = 'applied' | 'screening' | 'interview' | 'offer' | 'hired' | 'rejected';

export type Candidate = {
  id: string;
  name: string;
  role: string;
  stage: CandidateStage;
  vacancyId: string;
  appliedAt: string;
  score: number;
  email: string;
};

export type ActivityType =
  | 'campaign'
  | 'budget'
  | 'hr'
  | 'sales'
  | 'finance'
  | 'operations'
  | 'workflow'
  | 'system';

export type Activity = {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  target: string;
  departmentId: DepartmentId;
  timestamp: string;
  type: ActivityType;
  href?: string;
};

export type NotificationType = 'info' | 'success' | 'warning' | 'error';

export type Notification = {
  id: string;
  title: string;
  message: string;
  read: boolean;
  timestamp: string;
  type: NotificationType;
  departmentId?: DepartmentId;
  route?: string;
  risk?: { rule: string; count: number };
};

export type WorkflowStage =
  | 'campaign-created'
  | 'budget-review'
  | 'hr-assignment'
  | 'ops-planning'
  | 'in-flight'
  | 'completed'
  | 'rejected';

export type WorkflowStatus =
  | 'draft'
  | 'budget-review'
  | 'hr-assignment'
  | 'ops-planning'
  | 'in-flight'
  | 'completed'
  | 'rejected';

export type WorkflowEvent = {
  id: string;
  stage: WorkflowStage;
  at: string;
  byId: string;
  byName: string;
  note: string;
  systemNote?: { source: string; params?: Record<string, string | number>; amountCents?: number };
};

export type Workflow = {
  id: string;
  code: string;
  name: string;
  campaignId: string;
  budgetRequestId: string;
  status: WorkflowStatus;
  currentStage: WorkflowStage;
  createdAt: string;
  updatedAt: string;
  assigneeIds: string[];
  projectId?: string;
  taskIds: string[];
  riskLevel: 'low' | 'medium' | 'high';
  events: WorkflowEvent[];
};

export type Integration = {
  id: string;
  name: string;
  description: string;
  status: 'connected' | 'not-connected' | 'simulated';
  category: 'Atlassian' | 'Productivity' | 'Finance' | 'AI';
};

export type NotificationPreferences = {
  budgetApprovals: boolean;
  campaignUpdates: boolean;
  taskAssignments: boolean;
  weeklyDigest: boolean;
  mentions: boolean;
  riskAlerts?: boolean;
};

export type Settings = {
  language?: 'en' | 'tr';
  theme: ThemeMode;
  orgName: string;
  currency: 'USD' | 'EUR' | 'GBP';
  timezone: string;
  profile: {
    name: string;
    email: string;
    role: string;
    departmentId: DepartmentId;
  };
  notifications: NotificationPreferences;
  integrations: Integration[];
};

export type InsightSeverity = 'positive' | 'neutral' | 'warning' | 'critical';

export type Insight = {
  id: string;
  severity: InsightSeverity;
  title: string;
  body: string;
  departmentId: DepartmentId;
  metric?: string;
  recommendation: string;
  route?: string;
};

export type WorkspaceState = {
  meta: {
    version: number;
    dataSource: 'demo' | 'workspace';
    seededAt: string;
    /** Set when an administrator merges missing fictional demo records. */
    demoMergedAt?: string;
  };
  settings: Settings;
  departments: Department[];
  employees: Employee[];
  campaigns: Campaign[];
  budgetRequests: BudgetRequest[];
  workflows: Workflow[];
  customers: Customer[];
  leads: Lead[];
  deals: Deal[];
  projects: Project[];
  tasks: Task[];
  transactions: Transaction[];
  leaveRequests: LeaveRequest[];
  vacancies: JobVacancy[];
  candidates: Candidate[];
  activities: Activity[];
  notifications: Notification[];
};

/** Route keys used by the hash router and the sidebar. */
export type RouteKey =
  | 'overview'
  | 'workflows'
  | 'hr'
  | 'marketing'
  | 'sales'
  | 'finance'
  | 'operations'
  | 'ai'
  | 'settings';

export type ToastVariant = 'success' | 'error' | 'info' | 'warning';

export type Toast = {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
};
