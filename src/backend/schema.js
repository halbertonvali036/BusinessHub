/**
 * Short-lived, single-account confirmation records for actions proposed by the
 * Rovo agent (or the in-app AI page). A row is created by "prepare" and read
 * back by "confirm"; the payload is never accepted from the confirm request, so
 * the created record always matches what the user was shown.
 */
export const confirmationTable = `CREATE TABLE IF NOT EXISTS bh_agent_confirmation (
  token CHAR(64) NOT NULL PRIMARY KEY,
  request_id CHAR(36) NOT NULL,
  code CHAR(8) NOT NULL,
  account_hash CHAR(64) NOT NULL,
  operation VARCHAR(40) NOT NULL,
  payload MEDIUMTEXT NOT NULL,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  consumed_at BIGINT NULL,
  INDEX bh_confirmation_expiry (expires_at)
)`;

export const revisionTable = `CREATE TABLE IF NOT EXISTS bh_revision (
  revision INT UNSIGNED NOT NULL PRIMARY KEY,
  request_key CHAR(64) NOT NULL UNIQUE,
  fingerprint CHAR(64) NOT NULL,
  actor VARCHAR(128) NOT NULL,
  operation VARCHAR(40) NOT NULL,
  subject VARCHAR(128) NOT NULL,
  recorded_at VARCHAR(24) NOT NULL,
  checkpoint TINYINT NOT NULL,
  archived TINYINT NOT NULL DEFAULT 0,
  changes MEDIUMTEXT NOT NULL,
  INDEX bh_checkpoint (checkpoint, revision),
  INDEX bh_archived (archived, revision)
)`;

// One quota row per account per installation; no business data is retained.
export const intelligenceQuotaTable = `CREATE TABLE IF NOT EXISTS bh_intelligence_quota (
  account_hash CHAR(64) NOT NULL PRIMARY KEY,
  window_id BIGINT NOT NULL,
  requests INT NOT NULL
)`;
