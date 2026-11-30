import { migrationRunner } from '@forge/sql';
import { confirmationTable, revisionTable } from './schema.js';

// Add new numbered migrations; never edit a migration already deployed.
export async function migrate() {
  await migrationRunner.enqueue('v001_create_businesshub_revision', revisionTable).run();
  // Phase 4 is additive: the existing revision table and its rows are untouched.
  await migrationRunner.enqueue('v002_create_businesshub_agent_confirmation', confirmationTable).run();
}
