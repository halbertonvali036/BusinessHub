import { z } from 'zod';
import { requireThat } from '../errors.js';
import { departments, validate, cents, round, DAY, date } from './context.js';

export const scenarioSchema = z.strictObject({
  kind: z.enum(['budget', 'investment', 'revenue', 'deadline', 'staffing']),
  entityId: z.string().min(1).max(64),
  value: z.number().finite().min(-1000000).max(1000000),
});

/** Scenarios operate on a disposable projected copy. There is deliberately no
 * repository, mutation service, confirmation store or Jira client here.
 */
export function simulate(context, payload) {
  const input = validate(scenarioSchema, payload);
  const w = structuredClone(context.workspace);
  const roles = {
    budget: ['admin', 'finance'], investment: ['admin', 'marketing', 'finance'],
    revenue: ['admin', 'marketing', 'finance'], deadline: ['admin', 'operations'],
    staffing: ['admin', 'hr', 'operations'],
  };
  requireThat(roles[input.kind].includes(context.role), 'Your role cannot run this scenario.', 'FORBIDDEN');
  const collection = input.kind === 'budget' ? w.departments
    : ['investment', 'revenue'].includes(input.kind) ? w.campaigns
      : input.kind === 'deadline' ? w.tasks : w.employees;
  const target = collection.find((x) => x.id === input.entityId);
  requireThat(target, 'Choose a visible scenario record.', 'NOT_FOUND');
  const assumptions = ['Hypothetical arithmetic only; no records or Jira issues are modified.',
    'Changing a deadline does not make work finish sooner. Increasing budget does not create cash or approve spending.',
    'Staffing is an allocation capacity assumption, not a hiring or productivity forecast.'];
  let comparison;
  let consequence;
  if (input.kind === 'staffing') {
    requireThat(Number.isInteger(input.value) && input.value >= 1 && input.value <= 40, 'Use 1–40 assumed people.');
    const tasks = w.tasks.filter((t) => t.assigneeId === target.id && t.status !== 'done').length;
    comparison = { metric: 'Visible open tasks per assumed person', baseline: tasks,
      proposed: round(tasks / input.value), delta: round(tasks / input.value - tasks) };
    assumptions.push('Equal redistribution of the selected person’s visible tasks; no time, skills or leave constraints modeled.');
  } else if (input.kind === 'deadline') {
    requireThat(Number.isInteger(input.value) && input.value >= 0 && input.value <= 365, 'Use 0–365 extension days.');
    comparison = { metric: 'Task deadline', baseline: target.dueDate,
      proposed: new Date(Date.parse(target.dueDate) + input.value * DAY).toISOString().slice(0, 10), delta: input.value };
    const overdue = (dueDate) => target.status === 'done' ? 0
      : Math.max(0, (Date.parse(date(context.now)) - Date.parse(dueDate)) / DAY);
    consequence = { metric: 'Days overdue at snapshot', baseline: overdue(target.dueDate), proposed: overdue(comparison.proposed) };
    target.dueDate = comparison.proposed;
  } else {
    const field = { budget: 'budget', investment: 'spend', revenue: 'revenue' }[input.kind];
    const proposed = (cents(target[field]) + cents(input.value)) / 100;
    requireThat(proposed >= 0 && proposed <= 1000000000, 'Scenario amount is outside supported bounds.');
    comparison = { metric: `${field} USD`, baseline: target[field], proposed, delta: round(proposed - target[field]) };
    if (input.kind === 'budget' || input.kind === 'investment') {
      const spend = input.kind === 'budget' ? target.spent : target.spend;
      consequence = { metric: 'Budget headroom (USD)',
        baseline: (cents(target.budget) - cents(spend)) / 100,
        proposed: input.kind === 'budget' ? (cents(proposed) - cents(spend)) / 100
          : (cents(target.budget) - cents(proposed)) / 100 };
    } else {
      consequence = { metric: 'Attributed revenue less recorded spend (USD; not profit)',
        baseline: (cents(target.revenue) - cents(target.spend)) / 100,
        proposed: (cents(proposed) - cents(target.spend)) / 100 };
    }
    target[field] = proposed;
    assumptions.push('Amounts use USD cents. Other balances and financial commitments are held constant.');
  }
  return { input, comparison, consequence: consequence ?? null, assumptions, workspace: w };
}

export function scenarioOptions(context) {
  const w = context.workspace;
  const pick = (items) => items.slice(0, 50).map((x) => ({ id: x.id, label: x.key ?? x.name ?? x.id }));
  const admin = context.role === 'admin';
  return {
    budget: admin || context.role === 'finance' ? pick(w.departments.filter((d) => departments.includes(d.id))) : [],
    investment: admin || ['finance', 'marketing'].includes(context.role) ? pick(w.campaigns) : [],
    revenue: admin || ['finance', 'marketing'].includes(context.role) ? pick(w.campaigns) : [],
    deadline: admin || context.role === 'operations' ? pick(w.tasks) : [],
    staffing: admin || ['hr', 'operations'].includes(context.role) ? pick(w.employees) : [],
  };
}
