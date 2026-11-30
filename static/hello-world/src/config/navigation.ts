import {
  ClipboardList,
  Handshake,
  LayoutDashboard,
  Megaphone,
  Settings,
  Sparkles,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { RouteKey } from '../types';
import type { WorkspaceRole } from '../services/repository';

export function canOpenRoute(role: WorkspaceRole, route: RouteKey): boolean {
  if (role === 'admin' || ['overview', 'settings', 'ai'].includes(route)) return true;
  if (route === 'workflows') return ['hr', 'marketing', 'finance', 'operations'].includes(role);
  return route === role;
}

export type NavGroup = 'workspace' | 'departments' | 'intelligence';

export type NavItem = {
  route: RouteKey;
  label: string;
  description: string;
  icon: LucideIcon;
  group: NavGroup;
};

export const NAV_GROUPS: Array<{ id: NavGroup; label: string }> = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'departments', label: 'Departments' },
  { id: 'intelligence', label: 'Intelligence' },
];

export const NAV_ITEMS: NavItem[] = [
  {
    route: 'overview',
    label: 'Overview',
    description: 'Company-wide performance and activity',
    icon: LayoutDashboard,
    group: 'workspace',
  },
  {
    route: 'workflows',
    label: 'Cross-Dept Workflows',
    description: 'Campaign to delivery, end to end',
    icon: Workflow,
    group: 'workspace',
  },
  {
    route: 'hr',
    label: 'People & Culture',
    description: 'Directory, hiring, onboarding and leave',
    icon: Users,
    group: 'departments',
  },
  {
    route: 'marketing',
    label: 'Marketing',
    description: 'Campaigns, budgets and performance',
    icon: Megaphone,
    group: 'departments',
  },
  {
    route: 'sales',
    label: 'Sales & CRM',
    description: 'Pipeline, deals and customer health',
    icon: Handshake,
    group: 'departments',
  },
  {
    route: 'finance',
    label: 'Finance',
    description: 'Budgets, approvals and reporting',
    icon: Wallet,
    group: 'departments',
  },
  {
    route: 'operations',
    label: 'Business Operations',
    description: 'Projects, tasks and Jira delivery',
    icon: ClipboardList,
    group: 'departments',
  },
  {
    route: 'ai',
    label: 'BusinessHub AI',
    description: 'Grounded analysis and the Rovo agent',
    icon: Sparkles,
    group: 'intelligence',
  },
  {
    route: 'settings',
    label: 'Settings',
    description: 'Profile, appearance and integrations',
    icon: Settings,
    group: 'intelligence',
  },
];

export const ROUTE_TITLES: Record<RouteKey, string> = {
  overview: 'Overview',
  workflows: 'Cross-Department Workflows',
  hr: 'People & Culture',
  marketing: 'Marketing',
  sales: 'Sales & CRM',
  finance: 'Finance',
  operations: 'Business Operations',
  ai: 'BusinessHub AI',
  settings: 'Settings',
};

export const ROUTE_DESCRIPTIONS: Record<RouteKey, string> = {
  overview: 'A single view of people, campaigns, revenue and delivery.',
  workflows: 'Marketing, Finance, HR and Operations working from one plan.',
  hr: 'The people data behind every cross-department workflow.',
  marketing: 'Campaign planning, budget requests and performance.',
  sales: 'Pipeline, customers and revenue in one CRM view.',
  finance: 'Approve budgets, track spend and report on performance.',
  operations: 'Delivery projects, tasks and the Jira integration surface.',
  ai: 'Grounded analysis of your workspace plus the BusinessHub AI Rovo agent.',
  settings: 'Workspace preferences, departments and integrations.',
};

export const ROUTE_GROUP: Record<RouteKey, string> = {
  overview: 'Workspace',
  workflows: 'Workspace',
  hr: 'Departments',
  marketing: 'Departments',
  sales: 'Departments',
  finance: 'Departments',
  operations: 'Departments',
  ai: 'Intelligence',
  settings: 'Intelligence',
};

export const ROLE_LABELS: Record<WorkspaceRole, string> = {
  admin: 'Administrator',
  hr: 'People & Culture',
  marketing: 'Marketing',
  finance: 'Finance',
  sales: 'Sales & CRM',
  operations: 'Operations',
  employee: 'Employee',
  viewer: 'Viewer',
};

export const ROLE_SUMMARIES: Record<WorkspaceRole, string> = {
  admin: 'Full workspace, role management and every department.',
  hr: 'People, hiring and leave, plus the cross-department workflow.',
  marketing: 'Campaigns, budget requests and workflow hand-offs.',
  finance: 'Revenue, budgets and the approval gate.',
  sales: 'Pipeline, deals and customer health.',
  operations: 'Projects, tasks and Jira delivery.',
  employee: 'Personal settings and the BusinessHub AI assistant.',
  viewer: 'Overview, personal settings and the AI assistant.',
};
