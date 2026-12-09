import { WorkspaceError } from '../errors.js';
import { actionAccount, actionInputs } from './context.js';

/**
 * Hosted Rovo / Rovo MCP action wrapper.
 *
 * Every action declared in `manifest.yml` points at one of the functions this
 * module creates. Keeping the wrapper here (instead of inside `src/index.js`)
 * means the exact hosted code path can be exercised by tests without a Forge
 * runtime, including the payload envelope Rovo really sends.
 *
 * Responsibilities, in order:
 *   1. Resolve the caller from the trusted Forge function context only.
 *   2. Remove the runtime envelope and normalise the model-extracted inputs.
 *   3. Dispatch to the permission-filtered intelligence/agent services.
 *   4. Convert failures into a diagnostic envelope the model can act on.
 *
 * Security rules that must not change:
 *   - Identity never comes from `payload` (not even `payload.context`).
 *   - Only read actions are declared in the manifest; task creation stays behind
 *     the in-app confirmation dialog.
 *   - Unknown request fields are still rejected by the strict input schemas.
 */

export const ROVO_ACTION_KEYS = Object.freeze([
  'business-overview',
  'enterprise-report',
  'simulate-scenario',
  'financial-analysis',
  'delivery-risks',
  'workload-analysis',
  'campaign-analysis',
  'sales-analysis',
  'workflow-analysis',
  'executive-report',
  'prepare-jira-task',
  'create-jira-task',
]);

/** Human-facing names matching the manifest, used only in error text. */
const ACTION_LABELS = Object.freeze({
  'business-overview': 'Business overview',
  'enterprise-report': 'Enterprise evidence report',
  'simulate-scenario': 'Compare a business scenario',
  'financial-analysis': 'Financial analysis',
  'delivery-risks': 'Delivery risks',
  'workload-analysis': 'Workload analysis',
  'campaign-analysis': 'Campaign analysis',
  'sales-analysis': 'Sales analysis',
  'workflow-analysis': 'Workflow analysis',
  'executive-report': 'Executive report',
  'prepare-jira-task': 'Prepare a delivery task',
  'create-jira-task': 'Create a delivery task',
});

const TASK_INSTRUCTION = 'Show this proposal. To create it, open BusinessHub Intelligence in the '
  + 'project role console or BusinessHub AI, enter the proposal, and review and confirm it there. '
  + 'Nothing has been created.';

// A plain decimal number written as text, for example "50000" or "-12.5".
// Rovo's model occasionally returns a number input as a string even though the
// manifest declares `type: number`. Converting only a strict decimal string
// keeps every non-numeric value rejected by the schema.
const DECIMAL_TEXT = /^-?\d+(?:\.\d+)?$/;

/** True for the blank strings a language model leaves for unused inputs. */
const blank = (value) => typeof value === 'string' && value.trim() === '';

/**
 * Build the validated-input candidate for one action.
 *
 * The functions below deliberately do not validate themselves: they only remove
 * runtime noise and normalise obvious model artefacts (blank optional strings,
 * capitalised enums, numeric strings). The zod schemas in agent/service.js and
 * intelligence/context.js remain the single source of truth for what is valid,
 * and still reject unknown fields.
 */
export function normalizeActionInputs(key, payload) {
  const inputs = {};
  for (const [name, value] of Object.entries(actionInputs(payload))) {
    if (value === null || value === undefined || blank(value)) continue;
    inputs[name] = typeof value === 'string' ? value.trim() : value;
  }

  if (key === 'enterprise-report') {
    // The Gherkin-style enums in the manifest are lower case; models sometimes
    // echo the user's capitalisation ("Finance", "Weekly").
    if (typeof inputs.department === 'string') inputs.department = inputs.department.toLowerCase();
    if (typeof inputs.period === 'string') inputs.period = inputs.period.toLowerCase();
  }

  if (key === 'simulate-scenario') {
    if (typeof inputs.kind === 'string') inputs.kind = inputs.kind.toLowerCase();
    if (typeof inputs.value === 'string' && DECIMAL_TEXT.test(inputs.value)) {
      inputs.value = Number(inputs.value);
    }
  }

  if (key === 'prepare-jira-task') {
    if (typeof inputs.priority === 'string') inputs.priority = inputs.priority.toLowerCase();
    if (typeof inputs.createJiraIssue === 'string' && /^(true|false)$/i.test(inputs.createJiraIssue)) {
      inputs.createJiraIssue = /^true$/i.test(inputs.createJiraIssue);
    }
    if (inputs.createJiraIssue === 0 || inputs.createJiraIssue === 1) {
      inputs.createJiraIssue = inputs.createJiraIssue === 1;
    }
  }

  return inputs;
}

/**
 * A short, non-identifying description of an unexpected error.
 *
 * Forge SQL exceptions can embed bound parameter values in their message, so the
 * message itself is never logged. The error name and the first stack frame are
 * enough to locate a coding fault without risking business data in the logs.
 */
function describeUnexpected(error) {
  const frame = typeof error?.stack === 'string'
    ? error.stack.split('\n').find((line) => /^\s+at /.test(line))?.trim() ?? null
    : null;
  return { name: error?.name ?? typeof error, at: frame };
}

/**
 * Build the response for a rejected action.
 *
 * `WorkspaceError` messages are written for people and are safe to return. When
 * the zod schemas attach `fields` and `hints`, they are included so the model can
 * retry with a corrected request instead of telling the user "Invalid request".
 */
function rejected(key, error) {
  const label = ACTION_LABELS[key] ?? key;
  const fields = Array.isArray(error.fields) ? error.fields : [];
  const hints = Array.isArray(error.hints) ? error.hints : [];
  const guidance = [
    fields.length > 0 ? `Fields to check: ${fields.join(', ')}.` : '',
    ...hints,
  ].filter(Boolean).join(' ');
  return {
    ok: false,
    action: key,
    code: error.code,
    message: `${label}: ${error.message}${guidance ? ` ${guidance}` : ''}`,
    ...(fields.length > 0 ? { fields } : {}),
  };
}

/**
 * Create the map of action key → Forge handler.
 *
 * `isConsentError` lets callers rethrow the Forge SDK signal that asks the user
 * for OAuth consent (`NeedsAuthenticationError`). It is a predicate rather than
 * a direct import so this module stays runnable in plain Node tests.
 */
export function createRovoActions({
  agent, intelligence, isConsentError = () => false, logger = console,
}) {
  async function execute(key, payload, context) {
    // The only identity source. A missing trusted principal fails closed.
    const account = actionAccount(context);

    // Chat can never authorize a write. The manifest does not expose this key,
    // so this guard only protects a future wiring mistake or a forged caller.
    if (key === 'create-jira-task') {
      throw new WorkspaceError('FORBIDDEN',
        'Confirm task creation in the BusinessHub AI page. Chat cannot authorize a write.');
    }

    const inputs = normalizeActionInputs(key, payload);

    if (key === 'enterprise-report') return intelligence.report(account, inputs);
    if (key === 'simulate-scenario') return intelligence.scenario(account, inputs);
    if (key === 'prepare-jira-task') {
      // Preview only: the confirmation code is issued by the in-app resolver,
      // never returned to Rovo chat or an MCP client.
      return { preview: await agent.previewTask(account, inputs), instruction: TASK_INSTRUCTION };
    }
    return agent.action(key, account, inputs);
  }

  function handler(key) {
    return async (payload, context) => {
      const incident = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      try {
        const data = await execute(key, payload, context);
        // A single structured log line proves in `forge logs` that Rovo reached
        // this function and which action ran. No identifiers or values.
        logger.info?.(JSON.stringify({
          event: 'businesshub.rovo.action', action: key, outcome: 'ok',
        }));
        return { ok: true, action: key, data };
      } catch (error) {
        // Forge must handle the consent signal itself so it can prompt the user.
        if (isConsentError(error)) throw error;
        if (error instanceof WorkspaceError) {
          logger.warn?.(JSON.stringify({
            event: 'businesshub.rovo.action',
            action: key,
            outcome: error.code === 'INVALID' ? 'invalid-input' : 'rejected',
            code: error.code,
            fields: Array.isArray(error.fields) ? error.fields : [],
            payloadKeys: Object.keys(payload && typeof payload === 'object' ? payload : {}).slice(0, 20),
          }));
          return rejected(key, error);
        }
        logger.error?.(JSON.stringify({
          event: 'businesshub.rovo.action',
          action: key,
          outcome: 'failed',
          code: 'UNAVAILABLE',
          incident,
          payloadKeys: Object.keys(payload && typeof payload === 'object' ? payload : {}).slice(0, 20),
          error: describeUnexpected(error),
        }));
        return {
          ok: false,
          action: key,
          code: 'UNAVAILABLE',
          incident,
          message: `${ACTION_LABELS[key] ?? key} could not run (incident ${incident}). `
            + 'Ask a BusinessHub administrator to check the Forge logs for this incident code.',
        };
      }
    };
  }

  return Object.fromEntries(ROVO_ACTION_KEYS.map((key) => [key, handler(key)]));
}
