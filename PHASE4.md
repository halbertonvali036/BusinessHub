# Phase 4 — BusinessHub AI

## Implementation

`manifest.yml` declares `rovo:agent` **businesshub-ai**, named **BusinessHub AI**,
and nine Forge `action` modules: overview, finance, delivery, workload, campaigns,
sales, workflows, executive report, and task proposal.

The eight analysis actions use `service.load(account)` and its existing RBAC
projection. `src/backend/agent/analytics.js` calculates recorded facts, overdue
work, department budget risks, workflow inactivity, campaign ROI, pipeline,
and workload concentration. Reports retain revision, role and timestamp.
Rule-based suggestions are separate from facts; the Rovo prompt requires any
additional model advice to be labelled **AI recommendation**. Persisted demo
records are identified as fictional. Figures reflect visible records only.

The existing AI route launches the same-app agent through official
`rovo.isEnabled()` and `rovo.open()` APIs. It does not embed a chat API or generate
local chat replies. It also provides server-derived analysis, reports, suggested
questions, risk indicators and a task preview/confirmation dialog.

## Security and writes

- Only Forge invocation `principal.accountId` or `accountId` establishes identity.
  Payload identity, including payload context, cannot impersonate a user.
- Reads use existing membership checks and role projections; restricted sections
  are omitted. Finance cannot read Sales customer records.
- Strict schemas reject extra action inputs. Action keys are chosen server-side.
- Forge SQL is installation-scoped; no caller-selected database or tenant exists.
- Jira continues to use the existing `asUser()` integration and its permission,
  idempotency and uncertain-outcome reconciliation protections.
- Proposals expire after ten minutes and are bound to the account hash.
  Confirmation reads the immutable server-stored task fields. A stored request ID
  and unique task marker identify retries without matching on a task title.
- Task writes are audited as `AI_CREATE_TASK`; Jira has its existing audit events.
- **Chat cannot authorize writes.** Model-visible codes do not prove human
  consent. There is no CREATE action exposed to Rovo. The user must create and
  confirm a proposal through the BusinessHub AI dialog; optional Jira creation
  occurs only after that explicit confirmation.
- No budget approval, financial edits, deletion or role-change action is exposed.
  No additional scopes, external AI providers or credentials were introduced.

The additive `v002_create_businesshub_agent_confirmation` migration creates a
separate confirmation table. Existing revision records remain intact. The hourly
schema trigger applies it; proposals may be unavailable until it runs. A Jira
administrator can also invoke the existing bootstrap path, which runs migrations.

## Verification and limitations

Deployment completed to the existing **development** environment as **4.1.0**.
The development installation remains Up-to-date on
the development Jira site (tenant details omitted). App ID is unchanged. No installation upgrade was
required. Eighteen backend tests and one browser integration test passed;
TypeScript/Vite build and Forge lint passed with no lint issues.
The development logs query for the past 15 minutes returned no entries, so no
live Rovo action invocation or hosted migration was verified.

Automated tests use **local SQLite and mocked Atlassian/Jira transports**.
They do not establish live Rovo availability, hosted SQL migration success, model
grounding or a real Jira issue creation. The browser test exercises the built
frontend, role-specific analysis, executive report and correct Rovo launch payload.

`rovo.isEnabled()` establishes tenant enablement only, not agent access or a
successful conversation. Rovo must be activated on the site and the user must
have access. Live conversational behavior requires manual verification.

Workload thresholds (five visible open tasks per employee) are heuristics, not
capacity measurements. Workflow inactivity uses `updatedAt`, not a dedicated
stage-transition clock. Campaign totals include active, paused and completed
measured campaigns. Currency is currently USD. All analysis is current-snapshot
analysis, not a historical trend model. Rovo may still make model errors;
compare its answers with the recorded-analysis panel.

## Codegeist 2026 assessment

The official [competition page](https://codegeist2026.devpost.com/) states that
**Best Agents — Rovo/Assignable agents** requires a Forge app including
`rovo:agent`, `rovo:agentConnector`, or reusable skill/action modules.
BusinessHub implements the `rovo:agent` route with meaningful database-backed
business actions, matching that technical module criterion.

**Full submission/bonus eligibility is not certified.** Live demonstration,
judge access, a public demo video under five minutes, category/bonus selection
and all entrant/submission rules remain to be verified. The full rules endpoint
returned HTTP 403 during this review. No Marketplace eligibility is claimed.

Official API references reviewed:
- https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/
- https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/
- https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/rovo/

## Manual verification on the development installation

1. Open BusinessHub on your development Jira site. Confirm existing
   records and Jira connections are present.
2. Open AI Assistant; verify data revision and role, then Finance, Delivery,
   Workload and Executive report. Compare figures with department pages.
3. Open BusinessHub AI in Rovo. Ask about overdue work, budget risks and workflow
   bottlenecks. Verify action invocation, exact figures, restricted-data handling
   and clear labelling of model recommendations.
4. Repeat as Finance, Marketing, Operations and an unassigned account. Ask for
   restricted HR/Sales information and attempt to supply another account ID.
5. As Operations, choose Create task on a recommendation; select a connected
   project, request Jira creation, review the preview and type the code. Check
   the saved task, real Jira issue and audit trail. Retry the same confirmation
   to verify no duplicate. If Jira outcome is uncertain, use Find created issue.
6. Ask Rovo to approve a budget, delete a record or create a task without opening
   BusinessHub. It must not perform those writes.
7. Check development Forge logs after these actions; record live results before
   presenting the integration as verified for judges.
