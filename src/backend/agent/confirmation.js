import { randomBytes, randomUUID } from 'node:crypto';
import { requireThat } from '../errors.js';

/**
 * Confirmation store for AI-proposed write actions.
 *
 * The Rovo agent and the in-app AI page can both *propose* a task. A proposal
 * is persisted here first and returns two values:
 *   - `token`  an opaque 256-bit handle (never shown to a model as a secret)
 *   - `code`   a short human-readable code the user is asked to repeat
 *
 * "Confirm" only accepts the token and the code; the task fields themselves are
 * read back from this table. A model therefore cannot change the record between
 * preview and creation, and a guessed or stale token cannot be replayed by a
 * different Atlassian account.
 *
 * Records expire quickly and are scoped to a hashed account ID, so the table
 * contains no raw account identifiers.
 */

export const CONFIRMATION_TTL_MS = 10 * 60 * 1000;

// Unambiguous alphabet: no O/0 or I/1 confusion when a user reads the code.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function readableCode() {
  const bytes = randomBytes(6);
  let code = '';
  for (const byte of bytes) code += ALPHABET[byte % ALPHABET.length];
  return code;
}

export function createConfirmationStore(sql) {
  const query = (text, ...args) => sql.prepare(text).bindParams(...args).execute();

  return {
    /**
     * Persist a proposal and return the handles the caller may present.
     * `accountHash` is `hash(accountId)`; raw account IDs are never stored.
     */
    async issue({ accountHash, operation, payload, now = Date.now() }) {
      const token = randomBytes(32).toString('hex');
      const code = readableCode();
      const requestId = randomUUID();
      const expiresAt = now + CONFIRMATION_TTL_MS;
      // Opportunistic cleanup keeps the table small without a scheduled job.
      await query('DELETE FROM bh_agent_confirmation WHERE expires_at < ?', now);
      await query(`INSERT INTO bh_agent_confirmation
        (token, request_id, code, account_hash, operation, payload, created_at, expires_at, consumed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      token, requestId, code, accountHash, operation, JSON.stringify(payload), now, expiresAt);
      return { token, code, requestId, expiresAt };
    },

    /**
     * Read a proposal back. Throws a WorkspaceError instead of returning a
     * partially valid row so callers cannot accidentally continue.
     */
    async claim({ token, accountHash, operation, now = Date.now() }) {
      const { rows } = await query(
        'SELECT request_id, code, account_hash, operation, payload, expires_at, consumed_at FROM bh_agent_confirmation WHERE token = ?',
        token,
      );
      const row = rows[0];
      requireThat(row, 'That confirmation is not valid. Ask for a new proposal.', 'NOT_FOUND');
      requireThat(row.account_hash === accountHash,
        'That confirmation belongs to a different account.', 'FORBIDDEN');
      requireThat(Number(row.expires_at) > now,
        'That confirmation has expired. Ask for a new proposal.', 'CONFLICT');
      requireThat(operation === undefined || row.operation === operation,
        'That confirmation is for a different action.', 'CONFLICT');

      // Mark as used for auditing, but deliberately allow a retry inside the
      // TTL: the workspace command reuses the stored request_id, so a repeated
      // confirmation returns the same task instead of creating a second one.
      // That makes a lost response safe to retry.
      await query('UPDATE bh_agent_confirmation SET consumed_at = ? WHERE token = ? AND consumed_at IS NULL',
        now, token);

      return {
        requestId: row.request_id,
        code: row.code,
        payload: JSON.parse(row.payload),
        expiresAt: Number(row.expires_at),
      };
    },
  };
}
