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
 * Remove the runtime `context` object before schema validation so action
 * inputs can be strict. Unknown keys supplied by the model are still rejected.
 */
export function actionInputs(payload) {
  if (!payload || typeof payload !== 'object') return {};
  const { context: _runtimeContext, ...inputs } = payload;
  return inputs;
}
