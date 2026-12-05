import { migrationRunner } from '@forge/sql';
import { confirmationTable, revisionTable, intelligenceQuotaTable } from './schema.js';

// Add new numbered migrations; never edit a migration already deployed.
export async function migrate() {
  await migrationRunner.enqueue('v001_create_businesshub_revision', revisionTable).run();
  // Phase 4 is additive: the existing revision table and its rows are untouched.
  await migrationRunner.enqueue('v002_create_businesshub_agent_confirmation', confirmationTable).run();
  await ensureIntelligenceSchema();
}

// A first intelligence request can arrive before the hourly migration trigger.
// The idempotent migration runner handles that ordering without an unguarded DDL
// call or a process-global "initialized" flag shared across installations.
export async function ensureIntelligenceSchema() {
  await migrationRunner.enqueue('v003_create_businesshub_intelligence_quota', intelligenceQuotaTable).run();
}
