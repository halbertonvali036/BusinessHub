import { DatabaseSync } from 'node:sqlite';
import { confirmationTable, revisionTable, intelligenceQuotaTable } from '../../src/backend/schema.js';
import { createRevisionRepository } from '../../src/backend/repository.js';
import { createWorkspaceService } from '../../src/backend/service.js';
import { createConfirmationStore } from '../../src/backend/agent/confirmation.js';

// Run actual parameterized statements and uniqueness constraints. SQLite
// requires an index statement separate from MySQL's inline index declaration.
/**
 * @param {string} file
 * @param {{ migrated?: boolean }} [options] `migrated: false` leaves the
 *   database empty so the first-read-on-a-new-installation path can be tested.
 */
export function storage(file = ':memory:', { migrated = true } = {}) {
  const db = new DatabaseSync(file);
  const migrate = () => {
    db.exec(revisionTable.replace(/,\n  INDEX \w+ \(\w+, revision\)/g, ''));
    db.exec('CREATE INDEX IF NOT EXISTS bh_checkpoint ON bh_revision(checkpoint, revision)');
    db.exec('CREATE INDEX IF NOT EXISTS bh_archived ON bh_revision(archived, revision)');
    db.exec(confirmationTable.replace(/,\n  INDEX \w+ \(\w+\)/g, ''));
    db.exec('CREATE INDEX IF NOT EXISTS bh_confirmation_expiry ON bh_agent_confirmation(expires_at)');
    db.exec(intelligenceQuotaTable);
  };
  if (migrated) migrate();
  function execute(statement, args = []) {
    // SQLite's equivalent atomic upsert for the MySQL fixed-window quota.
    if (statement.includes('ON DUPLICATE KEY UPDATE')) {
      statement = `INSERT INTO bh_intelligence_quota (account_hash, window_id, requests) VALUES (?, ?, 0)
        ON CONFLICT(account_hash) DO UPDATE SET
          requests = CASE WHEN window_id < excluded.window_id THEN 0 ELSE requests END,
          window_id = MAX(window_id, excluded.window_id)`;
    }
    const statementHandle = db.prepare(statement);
    if (statement.trimStart().startsWith('SELECT')) return { rows: statementHandle.all(...args) };
    const written = statementHandle.run(...args);
    return { rows: { ...written, affectedRows: written.changes } };
  }
  const sql = {
    executeRaw: async (statement) => execute(statement),
    prepare: (statement) => ({ bindParams: (...args) => ({ execute: async () => execute(statement, args) }) }),
  };
  // Mirror production wiring: a read heals a missing schema. Backoff is
  // removed so the retry path does not slow the suite down.
  const repo = createRevisionRepository(sql, {
    ensureSchema: async () => migrate(), pause: async () => {},
  });
  return {
    db, migrate, repo, sql,
    // Fixtures stand in for Jira's active Atlassian directory users.
    service: createWorkspaceService(repo, { eligibleUser: async () => true }),
    confirmations: createConfirmationStore(sql),
  };
}
