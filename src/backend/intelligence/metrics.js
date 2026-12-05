import { cents } from './context.js';

/** Domain KPIs describe the authorized current population. Bounded evidence
 * samples are explicitly marked so they are never mistaken for full inputs. */
export function snapshotMetrics({ workspace: w, role, query }, evidence) {
  const metrics = [];
  const admin = role === 'admin';
  const include = (department, permitted) => permitted && (!query.department || department === query.department);
  function add(department, label, value, kind, rows, fields) {
    metrics.push({
      department, label, value, population: rows.length, basis: 'Current visible records',
      evidence: rows.slice(0, 8).map((row) => evidence.add(kind, row, fields)),
      evidenceTruncated: rows.length > 8,
    });
  }
  if (include('finance', admin || role === 'finance')) {
    const visible = w.departments;
    add('finance', 'Remaining recorded envelope (USD)',
      visible.reduce((total, row) => total + cents(row.budget) - cents(row.spent), 0) / 100,
      'department', visible, ['name', 'budget', 'spent']);
  }
  if (include('hr', admin || role === 'hr')) {
    const active = w.employees.filter((item) => item.status === 'active');
    add('hr', 'Active employees', active.length, 'employee', active, ['departmentId', 'status']);
  }
  if (include('marketing', admin || ['finance', 'marketing'].includes(role))) {
    const active = w.campaigns.filter((item) => item.status === 'active');
    add('marketing', 'Recorded attributed revenue on active campaigns (USD)',
      active.reduce((total, row) => total + cents(row.revenue), 0) / 100,
      'campaign', active, ['code', 'status', 'revenue']);
  }
  if (include('sales', admin || role === 'sales')) {
    const open = w.deals.filter((item) => !['lost', 'won'].includes(item.stage));
    add('sales', 'Open pipeline (USD; not realized revenue)',
      open.reduce((total, row) => total + cents(row.value), 0) / 100,
      'deal', open, ['stage', 'value', 'closeDate']);
  }
  if (include('operations', admin || ['operations', 'marketing', 'finance', 'hr'].includes(role))) {
    const open = w.tasks.filter((item) => item.status !== 'done');
    add('operations', 'Open visible delivery tasks', open.length, 'task', open, ['key', 'status', 'dueDate']);
  }
  return metrics;
}
