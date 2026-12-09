import { z } from 'zod';
import { requireThat, WorkspaceError, describeIssues } from '../errors.js';

export const DAY = 86400000;
export const departments = ['hr', 'finance', 'marketing', 'sales', 'operations'];
export const round = (value) => Math.round(value * 100) / 100;
export const cents = (value) => Math.round(value * 100);
export const date = (now) => new Date(now).toISOString().slice(0, 10);
export const age = (value, now) => Number.isFinite(Date.parse(value))
  ? Math.max(0, Math.floor((now - Date.parse(value)) / DAY)) : null;

const querySchema = z.strictObject({
  department: z.enum(departments).optional(),
  workflowCode: z.string().trim().min(1).max(64).optional(),
  period: z.enum(['daily', 'weekly', 'monthly', 'quarterly', 'custom']).default('monthly'),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});

export function validate(schema, payload) {
  requireThat(Buffer.byteLength(JSON.stringify(payload ?? {})) <= 8192, 'Intelligence input is too large.');
  const result = schema.safeParse(payload ?? {});
  if (!result.success) {
    // Attach the offending field names for the Rovo adapter. The message stays
    // stable because the UI translates it by exact string.
    const error = new WorkspaceError('INVALID', 'Invalid intelligence parameters.');
    Object.assign(error, describeIssues(result.error));
    throw error;
  }
  return result.data;
}

/** Called only after service.load() has projected records for the trusted user.
 * Dates select transaction activity, not a fictitious historical snapshot.
 * Relationships and current risks use the current authorized snapshot.
 */
export function retrieve(loaded, payload, now) {
  const query = validate(querySchema, payload);
  requireThat(query.period === 'custom' || (!query.from && !query.to), 'Choose custom period when supplying dates.');
  const to = query.period === 'custom' ? query.to : date(now);
  const days = { daily: 1, weekly: 7, monthly: 30, quarterly: 90 };
  const from = query.period === 'custom' ? query.from
    : date(now - (days[query.period] - 1) * DAY);
  requireThat(from && to && from <= to && to <= date(now), 'Choose a valid period ending today or earlier.');
  requireThat(Date.parse(to) - Date.parse(from) <= 366 * DAY, 'Reports are limited to 367 inclusive days.');
  requireThat(!loaded.preview, 'Intelligence is unavailable in role preview.', 'FORBIDDEN');
  return {
    workspace: loaded.workspace, role: loaded.role, revision: loaded.revision,
    now, query, period: { from, to, basis: 'Inclusive UTC transaction dates; other metrics are current snapshots.' },
  };
}

/** An allowlist, rather than object spreading, keeps private contact details,
 * notes, cached Jira identifiers and model-like instructions out of evidence.
 */
export function evidenceStore(context) {
  const records = new Map();
  return {
    add(kind, item, fields) {
      const id = `${kind}:${item.id}`;
      records.set(id, {
        id, kind, recordId: item.id, revision: context.revision,
        observedAt: new Date(context.now).toISOString(),
        fields: { ...records.get(id)?.fields, ...Object.fromEntries(fields.map((key) => [key, item[key] ?? null])) },
      });
      return id;
    },
    select(ids) { return [...new Set(ids)].map((id) => records.get(id)).filter(Boolean); },
  };
}
