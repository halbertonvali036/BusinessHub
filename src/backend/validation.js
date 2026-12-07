import { z } from 'zod';
import { requireThat } from './errors.js';
import { roles } from './access.js';

const str = (max = 120) => z.string().trim().min(1).max(max);
const optionalText = (max) => z.string().trim().max(max);
const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/);
const date = z.iso.date();
const email = z.email().max(254);
const percent = z.number().int().min(0).max(100);
const count = z.number().int().min(0).max(10_000_000);
const money = z.number().min(0).max(100_000_000).refine((n) => {
  const scaled = n * 100;
  return Math.abs(scaled - Math.round(scaled)) < 0.000002;
});
const positiveMoney = money.refine((n) => n >= 0.01);
const ids = z.array(id).min(1).max(24).refine((values) => new Set(values).size === values.length);
const department = z.enum(['hr', 'marketing', 'finance', 'sales', 'operations']);
const approval = z.enum(['approved', 'rejected']);
const campaignChannel = z.enum(['ABM', 'Email', 'Paid Search', 'Paid Social', 'Events', 'Content', 'Partner', 'PR']);
const campaign = z.strictObject({
  name: str(), channel: campaignChannel, budget: positiveMoney,
  startDate: date, endDate: date, ownerId: id, goal: str(2000),
});
const employee = z.strictObject({
  name: str(), role: str(), departmentId: department, email, location: optionalText(120),
  status: z.enum(['active', 'onboarding', 'on-leave']), startDate: date,
  skills: z.array(str(60)).max(30), utilization: percent,
  managerId: id.nullish(), phone: optionalText(40).nullish(),
});
const vacancy = z.strictObject({
  title: str(), departmentId: department, location: str(), hiringManagerId: id,
  type: z.enum(['Full-time', 'Contract', 'Part-time']), status: z.enum(['open', 'paused', 'closed']),
});
const candidateStage = z.enum(['applied', 'screening', 'interview', 'offer', 'hired', 'rejected']);
const candidate = z.strictObject({
  name: str(), role: str(), vacancyId: id, score: percent, email, stage: candidateStage,
});
const stage = z.enum(['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost']);
const customer = z.strictObject({
  name: str(), industry: str(), contactName: str(), email: z.union([email, z.literal('')]),
  health: z.enum(['healthy', 'at-risk', 'churned']), arr: money, ownerId: id, location: optionalText(120),
});
const lead = z.strictObject({
  name: str(), company: str(), value: positiveMoney, source: str(), ownerId: id,
  stage: stage.optional(), notes: optionalText(2000).nullish(),
});
const deal = z.strictObject({
  name: str(), customerId: id, value: positiveMoney, stage, probability: percent, closeDate: date, ownerId: id,
});
const transaction = z.strictObject({
  date, description: str(400), amount: positiveMoney, type: z.enum(['revenue', 'expense']),
  departmentId: department, category: str(), status: z.enum(['posted', 'pending']), reference: str(),
});
const project = z.strictObject({
  key: z.string().regex(/^[A-Z0-9]{1,12}$/), name: str(), departmentId: department,
  status: z.enum(['planning', 'active', 'blocked', 'completed']), budget: money, startDate: date,
  dueDate: date, ownerId: id, description: optionalText(2000),
});
const taskStatus = z.enum(['backlog', 'todo', 'in-progress', 'review', 'done']);
const task = z.strictObject({
  title: str(250), projectId: id, assigneeId: id.nullish(), status: taskStatus,
  priority: z.enum(['low', 'medium', 'high', 'urgent']), dueDate: date,
  labels: z.array(str(60)).max(24), description: optionalText(2000).nullish(),
});
const preferences = z.strictObject({
  language: z.enum(['en', 'tr']).optional(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
  timezone: str(80).refine((timezone) => {
    try { new Intl.DateTimeFormat('en', { timeZone: timezone }); return true; } catch { return false; }
  }).optional(),
  profile: z.strictObject({ name: str(), email, role: str(), departmentId: department }).optional(),
  notifications: z.strictObject({
    budgetApprovals: z.boolean(), campaignUpdates: z.boolean(), taskAssignments: z.boolean(),
    weeklyDigest: z.boolean(), mentions: z.boolean(),
    riskAlerts: z.boolean().optional(),
  }).optional(),
  orgName: str().optional(),
  currency: z.literal('USD').optional(),
});

export const commands = new Map();
function command(type, owner, fields) {
  commands.set(type, { owner, schema: z.strictObject({ type: z.literal(type), ...fields }) });
}
function crud(name, owner, schema, key, { remove = true, patch = schema.partial() } = {}) {
  command(`CREATE_${name}`, owner, { input: schema });
  command(`UPDATE_${name}`, owner, { [key]: id, patch });
  if (remove) command(`DELETE_${name}`, owner, { [key]: id });
}
crud('CAMPAIGN', 'marketing', campaign, 'campaignId', {
  patch: campaign.extend({
    status: z.enum(['active', 'paused']), spend: money, revenue: money, leads: count, conversions: count,
  }).partial(),
});
crud('EMPLOYEE', 'hr', employee, 'employeeId');
crud('VACANCY', 'hr', vacancy, 'vacancyId');
crud('CANDIDATE', 'hr', candidate, 'candidateId');
crud('CUSTOMER', 'sales', customer, 'customerId');
crud('LEAD', 'sales', lead, 'leadId');
crud('DEAL', 'sales', deal, 'dealId');
crud('PROJECT', 'operations', project, 'projectId', { patch: project.omit({ key: true }).partial() });
crud('TASK', 'operations', task, 'taskId', { patch: task.omit({ projectId: true }).partial() });
command('CREATE_TRANSACTION', 'finance', { input: transaction });
command('POST_TRANSACTION', 'finance', { transactionId: id });
command('SET_DEPARTMENT_BUDGET', 'finance', { departmentId: department, amount: money });
command('RENAME_DEPARTMENT', 'admin', { departmentId: department, name: str() });
command('CREATE_EXPENSE_REQUEST', 'finance', {
  input: z.strictObject({ title: str(400), departmentId: department, amount: positiveMoney,
    projectId: id.optional(), category: str().optional() }),
});
command('DECIDE_BUDGET', 'finance', { requestId: id, decision: approval, note: optionalText(1000) });
command('CREATE_LEAVE_REQUEST', 'hr', {
  input: z.strictObject({
    employeeId: id, type: z.enum(['annual', 'sick', 'parental', 'unpaid']),
    startDate: date, endDate: date, reason: optionalText(1000),
  }),
});
command('DECIDE_LEAVE', 'hr', { requestId: id, decision: approval });
command('MOVE_CANDIDATE', 'hr', { candidateId: id, stage: candidateStage });
command('MOVE_LEAD', 'sales', { leadId: id, stage });
command('MOVE_DEAL', 'sales', { dealId: id, stage });
command('MOVE_TASK', 'operations', { taskId: id, status: taskStatus });
command('ASSIGN_WORKFLOW_TEAM', 'hr', { workflowId: id, employeeIds: ids });
command('CREATE_OPS_PLAN', 'operations', {
  workflowId: id, projectName: str(), taskTitles: z.array(str(250)).min(1).max(20), dueDate: date,
});
command('UPDATE_SETTINGS', 'self', { patch: preferences });
command('MARK_NOTIFICATION_READ', 'self', { notificationId: id });
command('MARK_ALL_NOTIFICATIONS_READ', 'self', {});
command('SEED_DEMO', 'admin', {});
command('MERGE_DEMO', 'admin', {});
command('SET_ROLE', 'admin', {
  account: z.string().regex(/^[A-Za-z0-9:_-]{1,128}$/), role: z.enum(roles).nullable(),
  departmentId: department.nullable().optional(),
});
command('SET_MEMBER_DEPARTMENT', 'admin', {
  account: z.string().regex(/^[A-Za-z0-9:_-]{1,128}$/), departmentId: department.nullable(),
});

export function parseMutation(payload) {
  requireThat(payload && Buffer.byteLength(JSON.stringify(payload)) <= 32_768,
    'The request is too large.');
  const envelope = z.strictObject({
    requestId: z.uuid(), revision: z.number().int().min(1).max(4_294_967_295),
    command: z.record(z.string(), z.unknown()),
  }).safeParse(payload);
  requireThat(envelope.success, 'Invalid request envelope.');
  const definition = commands.get(envelope.data.command.type);
  requireThat(definition, 'Unknown workspace operation.');
  const parsed = definition.schema.safeParse(envelope.data.command);
  requireThat(parsed.success, 'Check the supplied fields, dates and amounts.');
  return { ...envelope.data, command: parsed.data, owner: definition.owner };
}
