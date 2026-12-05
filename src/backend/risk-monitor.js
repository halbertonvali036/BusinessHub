import { hash } from './access.js';

const DAY = 86_400_000;
const OPEN_STAGES = new Set(['budget-review', 'hr-assignment', 'ops-planning', 'in-flight']);

export function deriveScheduledRisks(workspace, now) {
  const today = now.toISOString().slice(0, 10);
  const daysAgo = (date, days) => Date.parse(date) <= now.getTime() - days * DAY;
  // Counts and generic labels avoid copying private names, notes, Jira data or
  // financial amounts into notification history. RBAC still gates each count.
  return [
    ['finance', 'finance', 'approval-backlog', 'budgetApprovals',
      workspace.budgetRequests.filter((r) => r.status === 'pending' && daysAgo(r.submittedAt, 2)).length],
    ['finance', 'finance', 'budget-limit', 'budgetApprovals',
      workspace.departments.filter((r) => r.budget > 0 && r.spent / r.budget >= 0.9).length],
    ['operations', 'operations', 'overdue-tasks', 'taskAssignments',
      workspace.tasks.filter((r) => r.status !== 'done' && r.dueDate && r.dueDate < today).length],
    ['operations', 'operations', 'blocked-projects', 'taskAssignments',
      workspace.projects.filter((r) => r.status === 'blocked').length],
    ['operations', 'workflows', 'stalled-workflows', 'campaignUpdates',
      workspace.workflows.filter((r) => OPEN_STAGES.has(r.currentStage) && daysAgo(r.updatedAt, 14)).length],
    ['hr', 'hr', 'leave-backlog', null,
      workspace.leaveRequests.filter((r) => r.status === 'pending' && daysAgo(r.submittedAt, 2)).length],
    ['marketing', 'marketing', 'campaign-budget', 'campaignUpdates',
      workspace.campaigns.filter((r) => r.status === 'active' && r.budget > 0 && r.spend >= r.budget).length],
    ['sales', 'sales', 'late-deals', null,
      workspace.deals.filter((r) => !['won', 'lost'].includes(r.stage) && r.closeDate && r.closeDate < today).length],
  ].filter(([, , , , count]) => count > 0).map(([departmentId, page, rule, preference, count]) => ({
    departmentId, route: `#/${page}`, rule, preference, count,
  }));
}

export function createRiskMonitor(repository, clock = () => new Date()) {
  return async function monitor() {
    const now = clock();
    // Epoch Thursdays make fixed seven-day UTC windows. Alert IDs and the
    // ledger stay stable across retries, even if the 40-item feed rolls over.
    const window = Math.floor(now.getTime() / (7 * DAY));
    for (let attempt = 0; attempt < 3; attempt++) {
      const entry = await repository.load();
      if (!entry) return 0;
      const previous = entry.state.riskMonitor;
      if (previous?.window > window) return 0;
      const seen = previous?.window === window ? previous.rules : [];
      const workspace = entry.state.workspace;
      const fresh = deriveScheduledRisks(workspace, now).filter(({ rule }) => !seen.includes(rule));
      if (!fresh.length) return 0;
      const rules = fresh.map(({ rule }) => rule);
      const notifications = fresh.map(({ rule, count, preference, ...location }) => ({
        ...location,
        id: `RISK-${window}-${rule}`,
        title: 'Proactive risk alert',
        message: 'Open the related workspace page for details.',
        timestamp: now.toISOString(),
        read: false,
        type: 'warning',
        risk: { rule, count, preference },
      }));
      const state = {
        ...entry.state,
        workspace: { ...workspace, notifications: [...notifications, ...workspace.notifications].slice(0, 40) },
        riskMonitor: { window, rules: [...seen, ...rules] },
      };
      const key = hash(`risk-monitor\n${window}\n${rules.join(',')}`);
      try {
        await repository.commit(entry, state, {
          key, fingerprint: key, actor: 'system:risk-monitor', operation: 'RISK_MONITOR',
          subject: '', timestamp: now.toISOString(),
        });
        return fresh.length;
      } catch (error) {
        // A newer revision means another worker or user won the write. Re-read
        // the records and retry; surface real storage failures to Forge.
        if ((await repository.load())?.revision === entry.revision || attempt === 2) throw error;
      }
    }
  };
}
