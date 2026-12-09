import { identity } from '../access.js';

/**
 * Resolve the caller of a Rovo `action` function.
 *
 * Rovo passes two things to a Forge function:
 *   - `payload`  the inputs the model extracted, plus a `context` object that
 *                describes where the user invoked the agent.
 *   - `context`  the standard Forge invocation context, which contains the
 *                trusted `principal.accountId`.
 *
 * The account is only ever taken from the Forge context. Anything the model
 * puts in the payload (for example `payload.accountId`) is ignored, so a
 * prompt-injection attempt cannot impersonate another user. Payload context
 * is never accepted as an identity source; missing trusted identity fails closed.
 */
export function actionAccount(context) {
  const principal = context?.principal;
  const candidate = principal?.accountId
    ?? context?.accountId;
  // Forward the account type too: `identity` refuses anonymous, customer and
  // unlicensed Atlassian accounts, and that check must survive this hop.
  return identity({
    accountId: candidate,
    accountType: principal?.accountType ?? context?.accountType,
  });
}

/**
 * Keys that the hosted Rovo/MCP runtime adds to an action payload next to the
 * inputs the model extracted. They describe the invocation, not the request:
 *
 *   context       identifiers for the page or chat the user invoked the agent
 *                 from (cloudId, moduleKey, jira/confluence context, accountId,
 *                 agentId, userAccess).
 *   contextToken  an opaque platform token used by Rovo to correlate the
 *                 invocation. It is not an input and must never be trusted.
 *   orgId         the Atlassian organisation identifier of the installation.
 *
 * Rovo started sending `contextToken` (and later `orgId`) at the top level of
 * the payload. Before this list existed, only `context` was removed, so every
 * hosted invocation carried an undeclared `contextToken` key. The strict input
 * schemas rejected it with INVALID, which is why hosted Rovo answered with a
 * generic invalid-request message instead of business data. Keep this list in
 * sync with the runtime documentation: unknown keys that are *not* listed here
 * are still rejected, so a model cannot smuggle fields into a write.
 */
export const ROVO_RUNTIME_KEYS = Object.freeze(['context', 'contextToken', 'orgId']);

/**
 * Remove the runtime envelope before schema validation so action inputs can be
 * strict. Unknown keys supplied by the model are still rejected.
 */
export function actionInputs(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return {};
  return Object.fromEntries(
    Object.entries(payload).filter(([key]) => !ROVO_RUNTIME_KEYS.includes(key)),
  );
}
