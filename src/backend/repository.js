import { requireThat, WorkspaceError } from './errors.js';

const INTERVAL = 24;
const SCHEMA_RETRIES = 2;
const SCHEMA_BACKOFF_MS = 150;

const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });

/**
 * True when the engine says the revision table is absent rather than empty.
 *
 * MySQL reports ER_NO_SUCH_TABLE (1146) with "… doesn't exist"; the SQLite
 * double used by the tests says "no such table". Both spellings are matched so
 * the healing path does not depend on one engine's wording.
 */
function schemaMissing(error) {
  const text = `${error?.message ?? ''} ${error?.code ?? ''} ${error?.errno ?? ''}`;
  return /no such table|unknown table|doesn'?t exist|does not exist|\b1146\b/i.test(text);
}
const MAX_BYTES = 600_000; // Leave room under Forge SQL's 1 MiB single request cap.
const monetaryFields = {
  departments: ['budget', 'spent'], campaigns: ['budget', 'spend', 'revenue'],
  budgetRequests: ['amount'], customers: ['arr'], leads: ['value'], deals: ['value'],
  projects: ['budget', 'spent'], transactions: ['amount'],
};

export const cents = (amount) => Math.round(amount * 100);
export const dollars = (amount) => amount / 100;

function convertMoney(changes, convert) {
  if (!changes.workspace) return changes;
  const workspace = { ...changes.workspace };
  for (const [collection, fields] of Object.entries(monetaryFields)) {
    if (!workspace[collection]) continue;
    workspace[collection] = workspace[collection].map((record) => ({
      ...record,
      ...Object.fromEntries(fields.map((field) => [field, convert(record[field])])),
    }));
  }
  return { ...changes, workspace };
}

// Unchanged arrays retain their references in the reducer. Checkpoints bound
// replay; interim revisions only contain collections changed by the command.
function delta(before, after) {
  const workspace = Object.fromEntries(
    Object.entries(after.workspace).filter(([key, value]) => before.workspace[key] !== value),
  );
  const changes = { workspace };
  if (before.members !== after.members) changes.members = after.members;
  if (before.roleHistory !== after.roleHistory) changes.roleHistory = after.roleHistory;
  if (before.riskMonitor !== after.riskMonitor) changes.riskMonitor = after.riskMonitor;
  return changes;
}

function encode(state) {
  const result = JSON.stringify(convertMoney(state, cents));
  requireThat(Buffer.byteLength(result) <= MAX_BYTES,
    'This workspace has reached its storage limit. Contact your BusinessHub administrator.', 'CAPACITY');
  return result;
}

function encodeFull(state, previous) {
  const result = JSON.stringify(convertMoney(state, cents));
  const size = Buffer.byteLength(result);
  if (size > MAX_BYTES) {
    // Recovery path: an installation may already be over the cap (for example
    // data written before the limit existed). Refusing every write would trap
    // it, so allow the commit only when it is strictly smaller than the state
    // already stored. Deletions can therefore shrink back under the limit,
    // while any further growth is still rejected. Computing the previous size
    // is only needed on this exceptional path.
    const previousSize = previous
      ? Buffer.byteLength(JSON.stringify(convertMoney(previous.state, cents)))
      : Number.POSITIVE_INFINITY;
    requireThat(size < previousSize,
      'This workspace has reached its storage limit. Remove records before adding more.', 'CAPACITY');
  }
  return result;
}

export function createRevisionRepository(sql, { ensureSchema, pause = sleep } = {}) {
  const query = (text, ...args) => sql.prepare(text).bindParams(...args).execute();
  return {
    /**
     * Read the current revision, creating the schema first if this
     * installation has never had it.
     *
     * `migrate()` runs from the initialise path and the hourly trigger, so on a
     * brand-new installation the very first read would otherwise hit a table
     * that does not exist yet and surface as a generic storage failure. The
     * migration runner is idempotent, so healing here cannot duplicate a table
     * or a row; `ensureSchema` is only consulted on the missing-table error, so
     * ordinary reads pay nothing for it.
     */
    async load() {
      for (let attempt = 0; ; attempt += 1) {
        try {
          return await this.read();
        } catch (error) {
          if (!schemaMissing(error)) throw error;
          if (!ensureSchema || attempt >= SCHEMA_RETRIES) {
            throw new WorkspaceError('UNAVAILABLE',
              'BusinessHub is finishing setup on this site. Please try again in a few seconds.');
          }
          await ensureSchema();
          await pause(SCHEMA_BACKOFF_MS * (attempt + 1));
        }
      }
    },
    async read() {
      // A single statement gives a consistent view when another user commits.
      const { rows } = await sql.executeRaw(`SELECT revision, checkpoint, changes
        FROM bh_revision WHERE revision >=
          (SELECT MAX(revision) FROM bh_revision WHERE checkpoint = 1)
        ORDER BY revision DESC LIMIT ${INTERVAL}`);
      if (rows.length === 0) return null;
      const checkpointIndex = rows.findIndex((row) => Number(row.checkpoint) === 1);
      if (checkpointIndex < 0) throw new Error('Checkpoint missing');
      let state;
      for (const row of rows.slice(0, checkpointIndex + 1).reverse()) {
        // Each delta replaces entire collections. Keep cents during replay so
        // later edits can supersede earlier rows without converting them all.
        const changes = JSON.parse(row.changes);
        state = {
          workspace: { ...state?.workspace, ...changes.workspace },
          members: changes.members ?? state?.members,
          roleHistory: changes.roleHistory ?? state?.roleHistory ?? [],
          riskMonitor: changes.riskMonitor ?? state?.riskMonitor,
        };
      }
      return { revision: Number(rows[0].revision), state: convertMoney(state, dollars) };
    },
    async findRequest(key) {
      const { rows } = await query('SELECT fingerprint FROM bh_revision WHERE request_key = ?', key);
      return rows[0];
    },
    async commit(previous, state, audit) {
      const revision = (previous?.revision ?? 0) + 1;
      // A destructive command gets a checkpoint too, so compaction can
      // remove prior versions of deleted records without waiting for traffic.
      const checkpoint = revision === 1 || revision % INTERVAL === 0 ||
        audit.operation.startsWith('DELETE_') || audit.operation === 'SET_ROLE';
      // Check the full aggregate on every write, not only at checkpoint time.
      // Over-capacity installations may still shrink via a delete (see encodeFull).
      const full = encodeFull(state, previous);
      const patch = checkpoint ? null : encode(delta(previous.state, state));
      // At most 24 rows are read per replay, under the 4 MiB SQL response cap.
      // Large changes use a single checkpoint; load only from the newest one.
      const isCheckpoint = checkpoint || Buffer.byteLength(patch) > 96_000;
      const changes = isCheckpoint ? full : patch;
      await query(`INSERT INTO bh_revision
        (revision, request_key, fingerprint, actor, operation, subject, recorded_at, checkpoint, changes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      revision, audit.key, audit.fingerprint, audit.actor, audit.operation, audit.subject,
      audit.timestamp, isCheckpoint ? 1 : 0, changes);
      return revision;
    },
    async audit(before) {
      const { rows } = await query(`SELECT revision, actor, operation, subject, recorded_at
        FROM bh_revision WHERE revision < ? ORDER BY revision DESC LIMIT 51`, before);
      const items = rows.slice(0, 50);
      return { items, next: rows.length > 50 ? Number(items.at(-1).revision) : null };
    },
    async compact() {
      const { rows } = await sql.executeRaw(
        'SELECT revision FROM bh_revision WHERE checkpoint = 1 ORDER BY revision DESC LIMIT 1',
      );
      if (!rows.length) return;
      // Older payloads are not needed after a durable checkpoint. Keep their
      // audit and idempotency metadata; never touch the current logical data.
      await query("UPDATE bh_revision SET changes = '{}', archived = 1 WHERE archived = 0 AND revision < ?",
        Number(rows[0].revision));
    },
  };
}
