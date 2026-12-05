import { hash } from '../access.js';
import { requireThat } from '../errors.js';

/** Installation-local quota. Membership is checked before consumption.
 * A conditional UPDATE admits a request only when its increment committed;
 * delayed invocations cannot reset a newer window or steal its capacity.
 */
export function createIntelligenceQuota(sql, clock = Date.now, ensureReady = async () => {}) {
  return async (account) => {
    await ensureReady();
    const key = hash(account);
    const window = Math.floor(clock() / 60000);
    await sql.prepare(`INSERT INTO bh_intelligence_quota (account_hash, window_id, requests)
      VALUES (?, ?, 0)
      ON DUPLICATE KEY UPDATE
        requests = IF(window_id < VALUES(window_id), 0, requests),
        window_id = GREATEST(window_id, VALUES(window_id))`).bindParams(key, window).execute();
    const result = await sql.prepare(`UPDATE bh_intelligence_quota SET requests = requests + 1
      WHERE account_hash = ? AND window_id = ? AND requests < 30`).bindParams(key, window).execute();
    requireThat(result.rows?.affectedRows === 1, 'Intelligence quota reached (30 requests/minute). Retry next minute.', 'RATE_LIMITED');
  };
}
