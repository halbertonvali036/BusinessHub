# Phase 12 — Hosted Rovo payload envelope fix

## Release summary

Phase 12 fixes the live defect reported after the 4.14.0 demo activation: the
hosted **BusinessHub AI** Rovo agent could not retrieve any business data and
replied with a generic invalid-request message ("Geçersiz istek") for questions
such as an executive business summary.

The root cause was in BusinessHub, not in Rovo or the demo dataset. Rovo adds a
platform envelope (`context`, `contextToken`, `orgId`) to every action payload.
BusinessHub removed only `context` before validating the model-extracted inputs,
so the undeclared `contextToken` (and later `orgId`) key failed the strict input
schema on **every** action and the action returned `INVALID` without business
data. The resolver wrapper only logged unexpected failures, so the rejection was
invisible in `forge logs`.

Release **4.15.0** keeps the existing Forge app ID
(`ari:cloud:ecosystem::app/2eb22fe1-cf48-4070-af97-d3654051a7a7`), SQL database,
role model, Jira scopes, Rovo agent, MCP tools and demo dataset. No business
record was modified, no RBAC rule was relaxed and no database was reset.

- **Automated tests:** 122/122 passing (12 new hosted-Rovo regressions).
- **Built-frontend integration test:** 1/1 passing.
- **Frontend:** TypeScript check and Vite build clean.
- **Dependencies:** `npm audit` reports 0 vulnerabilities in both projects.
- **Forge CLI:** clean lint; **4.15.0** deployed to the existing Jira
  **development** installation. See [Deployment status](#deployment-status).

> **Dependency audit correction (December 17, 2026):** The 4.15.0 `npm audit`
> result reported below was stale. An audit of the deployed 4.15.0 tree found
> moderate advisories through `@forge/bridge` 7.4.0 and `semver` 6.3.1.
> Release **4.16.0** updates both npm projects to `@forge/bridge` 7.5.1, adds a
> `semver@6` override to 6.3.2, and reports 0 vulnerabilities in both projects.
> The 4.16.0 deployment keeps the same Forge app ID, manifest, scopes and
> development installation.

---

## Root cause

### Observed hosted payload

Rovo calls a Forge `action` function with `(payload, context)`. The payload
contains the inputs the model extracted **plus** runtime metadata. The shape
reported for hosted invocations (Atlassian developer community, September 2025
and November 2026) is:

```json
{
  "department": "finance",
  "context": {
    "cloudId": "…",
    "moduleKey": "businesshub-enterprise-report",
    "agentId": "…",
    "accountId": "…",
    "userAccess": { "enabled": false, "hasAccess": true }
  },
  "contextToken": "…",
  "orgId": "…"
}
```

`contextToken` and `orgId` are siblings of the action inputs. They are not inputs
and are not declared in `manifest.yml`.

### What the code did

`actionInputs()` removed only `context`:

```js
const { context: _runtimeContext, ...inputs } = payload;
```

The remaining `contextToken`/`orgId` keys reached the strict zod schemas:

- `agent.action()` validated zero-input actions with `z.strictObject({})`.
- `intelligence.retrieve()` validated report parameters with `z.strictObject`.
- `agent.previewTask()` validated the task proposal with a strict object.

Strict objects reject unknown keys. Every hosted action therefore threw
`WorkspaceError('INVALID')` before reading the workspace. Reproduced locally
against the seeded Inception demo dataset:

```text
business-overview:    INVALID | Invalid AI assistant request. Check the supplied values.
enterprise-report:    INVALID | Invalid intelligence parameters.
prepare-jira-task:    INVALID | Invalid AI assistant request. Check the supplied values.
```

The previous wrapper returned the `WorkspaceError` quietly and only logged
non-`WorkspaceError` failures, so `forge logs` showed scheduled maintenance and
risk-scan lines only. The demo dataset itself was healthy: the same actions
returned 35 employees, 10 campaigns, 50 tasks, 146 transactions and 8 workflows
once the envelope was removed.

### Why the message was generic

Rovo received `{ ok: false, code: "INVALID", message: "Invalid AI assistant
request…" }` for a request the user could not correct. The hosted assistant
rendered that as a generic invalid-request reply in the user's language instead
of naming the failing action or field.

---

## What changed

### 1. Runtime envelope allowlist (`src/backend/agent/context.js`)

`ROVO_RUNTIME_KEYS` documents and removes the three keys the platform adds:
`context`, `contextToken`, `orgId`. `actionInputs()` now filters them before any
schema sees the payload. Nothing else is stripped: model-invented fields such as
`accountId` are still rejected, so a prompt-injection attempt cannot add a field
to a write.

### 2. Testable hosted wrapper (`src/backend/agent/rovo.js`)

The inline `rovoAction()` in `src/index.js` moved to `createRovoActions()`. It:

- resolves identity **only** from the trusted Forge function context
  (`principal.accountId`), never from `payload`;
- strips the envelope and normalises obvious model artefacts: blank optional
  strings, capitalised enum values (`Finance`, `Budget`, `High`), numeric
  strings for `value` and `"true"`/`"false"` for `createJiraIssue`;
- keeps `create-jira-task` unreachable from chat and previews only for
  `prepare-jira-task` (no confirmation credentials leave the app);
- logs one structured `businesshub.rovo.action` line per outcome so hosted
  invocations can be verified in `forge logs`;
- converts failures into diagnostics with the action key, error code, failing
  fields and hints, and an incident code for unexpected faults. Payload values
  and SQL parameters are never logged.

### 3. Field-level validation diagnostics (`src/backend/errors.js`)

`describeIssues()` reads both zod `path` and unknown-key `keys`, so a rejection
names the exact field (`entityId`, `value`, `accountId`). Resolver-facing
messages stay stable, which keeps the existing Turkish UI translations working.

### 4. Workspace language for Rovo answers (`src/backend/agent/service.js`)

Read actions and the executive report now build their rule-based labels with the
workspace language, matching the in-app AI page. Turkish workspaces receive
Turkish notes and recommendations; recorded names, keys and figures are never
translated. The agent prompt still chooses the answer language.

### 5. Explicit action input schemas (`manifest.yml`)

The eight zero-argument actions now declare `inputs: {}` explicitly, matching the
documented action schema and producing a stable tool definition for Rovo chat and
Rovo MCP. Existing action keys, verbs (`GET`), descriptions, functions and scopes
are unchanged.

---

## Security preserved

- Identity still comes from `Forge context.principal.accountId`; the payload
  `context.accountId` is ignored and covered by a regression test.
- Missing or non-human identities still fail closed with `FORBIDDEN`.
- Role projection, restricted sections, revision checks, confirmation codes and
  the audit trail are unchanged.
- Snapshot, scenario and forecast logic still runs on the caller's authorized
  projection; no new read or write path was introduced.
- `rovo:mcp` still exposes only the ten read-only tools; prepare and create stay
  outside MCP.

---

## Regression coverage (`tests/rovo.test.js`)

The suite builds the real Inception demo dataset in SQLite and calls the exact
exported wrapper with hosted Rovo payloads (`context`, `contextToken`, `orgId`,
including a spoofed account ID):

1. Envelope keys are removed; model-supplied identity is not.
2. All eight read actions return demo facts and the revision they read.
3. Enterprise report accepts capitalised enums and blank optional strings.
4. Scenario comparison accepts a hosted payload and a numeric string.
5. Task preparation returns a preview and no confirmation credentials.
6. `create-jira-task` is refused from chat and creates nothing.
7. Authorization still comes from the function context; Sales/Marketing stay
   restricted.
8. Invalid requests name the action and fields instead of a generic error.
9. Unexpected faults return a traceable incident code without leaking details.
10. MCP-style calls work without a chat `context` object.
11. English and Turkish workspaces return the same facts in their language.
12. Input normalisation only reshapes obvious model artefacts.

`tests/manifest.test.js` additionally checks that every action declares a valid
input map and that the zero-argument actions are explicit.

---

## Test and build results

```text
npm test                      122/122 passing
npm run test:browser            1/1 passing
npm --prefix static/hello-world run typecheck   clean
npm --prefix static/hello-world run build       clean
npx forge lint                 No issues found
npm audit (root)               0 vulnerabilities (4.15.0 claim was stale; 0 in 4.16.0)
npm audit (static/hello-world) 0 vulnerabilities (4.15.0 claim was stale; 0 in 4.16.0)
```

The browser test uses the freshly built Custom UI and the existing Bridge fixture;
it verifies a cross-role workflow save and reload without touching hosted data.

---

## Deployment status

- **Version:** 4.15.0
- **Environment:** `development`
- **Installation:** the existing Jira development installation used in Phase 11;
  its hostname and installation ID are deliberately omitted from this public
  report, per [PUBLICATION.md](PUBLICATION.md)
- **Deployed at:** 2026-12-09T08:29Z
- **Manifest validation:** passed during `forge deploy` (version passed the hosted
  validator with the explicit `inputs: {}` maps)
- **Scopes:** unchanged, so no reinstall or upgrade prompt was required

### Hosted verification status

Code-level reproduction, the full test suite, lint, build and deployment all pass.
A final confirmation inside hosted Rovo requires a signed-in Jira session; the
repository cannot drive the Rovo chat UI from the CLI. `forge logs` shows no
action invocations yet, which is expected until the manual test below runs.

#### Manual verification steps

1. Open your Jira development site and sign in as a Jira administrator who is a
   BusinessHub administrator and is covered by the demo installation.
2. Open **Rovo chat**, choose **BusinessHub AI** and start a new conversation.
3. Send: `Give me an executive summary of business health`.
4. Expected: the answer quotes the seeded Inception Technologies figures with a
   revision and risk counts; it does not say "Geçersiz istek" / "Invalid
   request".
5. Send the Turkish equivalent: `Bana işletme sağlığının yönetici özetini ver`.
   Expected: a Turkish answer with the same recorded figures.
6. Ask for each remaining action: budgets (`Which budgets are at risk?`), sales
   (`What is our pipeline?`), people (`Who is overloaded?`), delivery
   (`What is overdue?`), workflows (`Which workflow stage is the bottleneck?`)
   and a scenario (`What if we add 50,000 USD to the Finance budget?`).
7. Run `npx forge logs --since 15m -e development -n 200` in the app directory.
   Each call should log one line similar to:

   ```text
   INFO … {"event":"businesshub.rovo.action","action":"executive-report","outcome":"ok"}
   ```

   A malformed request logs `"outcome":"invalid-input"` with `code` and `fields`;
   an unexpected fault logs `"outcome":"failed"` with an `incident` code that
   matches the message shown to the user.

If a request is still rejected, the log line now identifies the action, the code,
the payload keys and the failing fields, which is enough to file a precise
regression.
