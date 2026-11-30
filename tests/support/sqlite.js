import { DatabaseSync } from 'node:sqlite';
import { confirmationTable, revisionTable } from '../../src/backend/schema.js';
import { createRevisionRepository } from '../../src/backend/repository.js';
import { createWorkspaceService } from '../../src/backend/service.js';
import { createConfirmationStore } from '../../src/backend/agent/confirmation.js';

// Run actual parameterized statements and uniqueness constraints. SQLite
// requires an index statement separate from MySQL's inline index declaration.
export function storage(file = ':memory:') {
  const db = new DatabaseSync(file);
  const migrate = () => {
    db.exec(revisionTable.replace(/,\n  INDEX \w+ \(\w+, revision\)/g, ''));
    db.exec('CREATE INDEX IF NOT EXISTS bh_checkpoint ON bh_revision(checkpoint, revision)');
    db.exec('CREATE INDEX IF NOT EXISTS bh_archived ON bh_revision(archived, revision)');
    db.exec(confirmationTable.replace(/,\n  INDEX \w+ \(\w+\)/g, ''));
    db.exec('CREATE INDEX IF NOT EXISTS bh_confirmation_expiry ON bh_agent_confirmation(expires_at)');
  };
  migrate();
  function execute(statement, args = []) {
    const statementHandle = db.prepare(statement);
    return { rows: statement.trimStart().startsWith('SELECT')
      ? statementHandle.all(...args) : statementHandle.run(...args) };
  }
  const sql = {
    executeRaw: async (statement) => execute(statement),
    prepare: (statement) => ({ bindParams: (...args) => ({ execute: async () => execute(statement, args) }) }),
  };
  const repo = createRevisionRepository(sql);
  return {
    db, migrate, repo, sql,
    // Fixtures stand in for Jira's active Atlassian directory users.
    service: createWorkspaceService(repo, { eligibleUser: async () => true }),
    confirmations: createConfirmationStore(sql),
  };
}
