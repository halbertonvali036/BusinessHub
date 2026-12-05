# Phase 9 — Enterprise Intelligence and Rovo Copilot

BusinessHub now combines an evidence-backed executive workspace, read-only
scenario comparison, native Rovo analysis and human-confirmed Jira actions.
Open a Jira project, select **BusinessHub roles**, then **Intelligence**. The
original global BusinessHub app, role console and AI page are still available.

## Architecture and official capabilities

1. **Trusted retrieval.** `src/index.js` authenticates Forge resolver and
   function contexts. The intelligence service calls `workspace.load(account)`
   once per request. Its `present()` projection is the only source of business
   data for the new engines. Role, installation and user identity are never
   accepted as query parameters.
2. **Evidence and deterministic analytics.** `context.js` validates query and
   date inputs, and selects explicitly allowlisted fields. `metrics.js` provides
   current KPIs. `risks.js` identifies rule-based exposures and follows explicit
   campaign → approval → staffing → project → task relationships. The service
   composes evidence, a prioritized recommendation list and a trade-off alert.
3. **Forecasts and scenarios.** `forecast.js` separates observed totals,
   descriptive statistics and conditional estimates. `simulation.js` uses a
   disposable copy of the current authorized snapshot. The service reruns the
   same risk rules against that copy and reports threshold and score changes.
4. **Rovo and MCP.** The existing `businesshub-ai` agent and eight analysis
   actions remain. `businesshub-enterprise-report` and
   `businesshub-simulate-scenario` are Forge `GET` actions for the agent and
   Rovo MCP. The prompt asks Rovo to retrieve evidence, explain the hand-off,
   compare alternatives and offer an individually reviewed task preview.
   Native Rovo owns conversation and follow-ups. BusinessHub neither stores
   transcripts nor manufactures model responses.
5. **Execution.** The same proposal validation serves the chat preview and
   in-app dialog. Chat now receives an ephemeral preview without writing a
   confirmation row. Only the UI resolver issues a confirmation token and
   accepts a typed code. The existing mutation, audit and caller-authorized
   Jira service performs creation and recovery.

Official references: [Forge Rovo agent][agent], [actions and invocation
context][action], [Rovo Bridge launcher][bridge], [Rovo MCP (Preview)][mcp],
[Jira project page][project], [Forge SQL][sql], [scheduled triggers][trigger],
[Teamwork Graph API][graph], [Teamwork Graph connector][connector].

Forge allows one `jira:projectPage` entry per app. The UI Kit workspace is a
tab in that existing page, rather than a replacement for the main Custom UI.
No new scopes, external AI provider, vector store, paid service or egress
controls were added. Dev deployment does not establish Codegeist eligibility.

## Deployment

Forge deployed **4.7.0** to **development** on December 1, 2026. The existing
Jira installation reports **Up-to-date** on major version 4, and no consent
upgrade was required. The app ID and existing records were preserved. The
post-deployment development log query returned no entries; this does not
verify a hosted invocation or the additive SQL migration. Forge reported
Runs on Atlassian eligibility for this build, independent of Codegeist.

## Analytical methods

| Area | Implemented method and boundary |
| --- | --- |
| Reporting | Daily, trailing 7/30/90 days, or custom dates. UTC day boundaries are inclusive. Only posted ledger entries are period-filtered; department filters select risk owners, KPI sections and ledger rows. Current workflow joins and forecast history retain their stated time basis. |
| KPIs | Remaining recorded budget envelope, active headcount, attributed campaign revenue, open sales pipeline and open delivery tasks. Money is summed in integer cents. Population and sample coverage are visible; unavailable sections are omitted or explicitly restricted. |
| Risk | Fixed, inspectable rules for budget/spend, task deadlines, workload concentration, outstanding approvals, stale deals, blocked projects, stale workflow updates, and delayed campaign starts. Scores are priority signals; 75+ is critical, 50–74 warning, lower scores informational. A stale update is not elapsed stage time or an SLA breach. |
| Dependencies | Exact visible workflow code can narrow the result. Recorded gates, budget status, staffing count, visible project/task context and recorded Jira linkage support a candidate explanation. Excerpts omit notes, contacts and cached Jira issue identifiers. No inferred CRM-to-campaign attribution or causal claim. |
| Forecast | Fewer than six consecutive completed months with posted expenses returns `insufficient-data`. Six months supports a descriptive mean and mean ± two sample standard deviations. Twelve complete months allow a constant-level model only if first-six-month mean MAE on the last six months is no worse than previous-month persistence, the mean shift is within one annual sample SD, and annual variance is nonzero. |
| Uncertainty | Eligible output estimates the whole current UTC month using the 12-month mean and the Student-t predictive interval (`df=11`, `t=2.201`, `s√(1+1/12)`, lower endpoint clipped at zero). Nominal 95% coverage is conditional on independent, stable, approximately Normal months; neither coverage nor ledger completeness is validated. The estimate does not incorporate current-month postings, launch effects or seasonality. |
| Scenarios | Adjust department budget, campaign spend or attributed revenue by a USD delta; extend a task deadline by calendar days; or compare equal sharing of one person's visible task count. Shows original/proposed values, headroom or overdue days where applicable, risk changes, and assumptions. Staffing count is not paid hours, skill matching or a hiring recommendation. Compare at most two alternatives; mismatched revisions are flagged. |
| Recommendations | Risk score and stable rule/record ID determine order. Each item includes department owner, evidence, case-specific potential impact, a suggested review date, a next step and a success criterion. Compensation, effort and capacity are not estimated. A detected spend-restraint/delivery-pressure conflict prompts explicit comparison. |

Evidence identifiers are `kind:recordId`, scoped to a workspace revision and
observation time. Aggregates use all matching visible rows; evidence samples
are capped and marked when truncated. Reports cap risk cards at 30, workflow
links at 20, and response size at 220,000 bytes. Report JSON is available in
the native console under **Reports** and evidence under **Evidence**. There is
no hosted artifact, sharing endpoint, automated delivery or PDF generation.

## Security and reliability

- RBAC is enforced for all eight roles before new calculations. Scenario
  permissions are further restricted by operation. A hidden or absent record
  is not disambiguated by the lookup. Role preview hides the intelligence
  launch and no resolver accepts preview claims as authorization.
- Forge SQL remains installation-scoped. An additive quota migration
  (`v003_create_businesshub_intelligence_quota`) stores only account hashes,
  minute-window state and counts. It runs via the existing schema lifecycle
  and can also be ensured via the idempotent migration runner before quota use.
  A conditional SQL increment enforces 30 report/scenario calls per account
  per minute. It does not throttle other application features. Forge service
  limits also apply. SQL is parameterized; new logs do not include evidence.
- Each report/scenario loads a fresh projection. No shared cache, old role
  projection reuse, model state or cross-installation workspace selector.
  Errors are surfaced in-app; deterministic analysis works without Rovo.
- A recommendation can prefill a single task title. A person supplies or
  reviews the destination, sees the exact preview and enters its code.
  Account binding, ten-minute expiry, replay protection and `AI_CREATE_TASK`
  auditing are unchanged. Jira is optional and uses `asUser()`, project
  permissions and the existing duplicate prevention and recovery paths.
- Record labels may contain hostile instructions. They are presented as data;
  the model prompt reinforces this, but permission checks, strict schemas and
  the missing write tool are the security boundary. No prompt can authorize
  financial approvals, role changes or deletions.

## Capability status

| Requested capability | Status |
| --- | --- |
| 1. Modular intelligence stack | Implemented: projected retrieval, metrics, risks, forecast, simulation, recommendation composition, Rovo tools, action execution and evaluation. |
| 2. Executive analyst | Implemented for authorized current KPIs, reviews, risk explanations and plans. Deeper operational efficiency and historical trend measures need additional recorded history. |
| 3. Cross-department intelligence | Implemented for explicit BusinessHub dependencies. Teamwork Graph ingestion/query was deferred: no validated object mapping, added scopes or hosted test. |
| 4. Predictive risk | Implemented rule priorities and conditional expense estimates. No calibrated risk probabilities or predictive HR/sales/delivery models. |
| 5. Simulator | Implemented deterministic comparisons for five what-if types; no joint optimization or automatic resource assignment. |
| 6. Strategic recommendations | Implemented prioritized owners, evidence and success criteria. Resource/effort estimates withheld; conflict rules are limited. |
| 7. Agentic workflow | Read tools and one-task preview/confirmation implemented. Native tool chaining and response quality await hosted verification. Batch actions are not exposed. |
| 8. Proactive feed | Partially implemented: deduplicated on-demand risk centre and executive briefing. Existing dashboard insights remain; no cross-page push, persisted first-seen state or notification fan-out. |
| 9. Conversational experience | Filters, evidence, reports and official contextual Rovo launch implemented. Embedded chat/transcript retrieval is not provided by the Bridge launcher. |
| 10. Executive reports | Implemented HTML-rendered UI Kit views and copyable structured report data; no managed export or scheduled delivery. Period metrics are ledger-only. |
| 11. Specialists | Existing Finance, HR/workload, Marketing, Sales, Operations and Executive tools plus evidence/report tools. One agent, no multi-agent orchestration. |
| 12. Knowledge retrieval | Implemented projected records and exact workflow selection. Live Jira details remain in the authorized Jira panel. Audit history is not sent to Rovo; Teamwork Graph deferred. |
| 13. Trustworthy AI | Implemented evidence, time basis, uncertainty/refusal and strict action boundary. Hosted grounding/prompt-injection resistance unmeasured. |
| 14. Governance | Implemented role projection, quota, identity checks, explicit confirmation, audited/idempotent execution; hosted SQL rollout and role behavior still need a smoke test. |
| 15. Reliability | Implemented bounded input/output and fresh reads; no shared caching or autonomous retries. Local timing only. |
| 16. Interface | Implemented native overview, risk centre, dependencies, scenarios, reports, evidence and action centre; host responsive/theme verification pending. |
| 17. Evaluation | 50 intelligence evaluations, 3 mock-Bridge UI Kit tests, and 40 prior regression cases. Hosted Rovo evaluation is separate and pending. |
| 18. Demo | Fictional campaign seeded as delayed on new demo workspaces. Existing demo/customer workspaces are not re-seeded. Hosted Rovo and Jira flow need verification. |
| 19. Deployment | Development only; no production deployment or Marketplace publication. |
| 20. Deliverables | This report, README entry, runnable test suite and hosted verification script below. |

## Verification

| Check | Result |
| --- | --- |
| `npm test` | **93/93**: 40 baseline regression cases, 50 intelligence evaluations, 3 UI Kit interaction tests |
| `npm run test:browser` | **1/1** built Custom UI cross-role Bridge integration, 15.9 s process duration |
| Frontend `npm run build` | TypeScript and Vite passed; main JS 882.72 kB (246.90 kB gzip) |
| UI Kit JSX type check | Passed for `src/console/index.jsx` and `src/intelligence/index.jsx` |
| `forge lint` | No issues |
| `npm audit --omit=dev` | 0 vulnerabilities in both npm projects |
| Deterministic report timing | 100 small fixture runs: **p50 0.222 ms**, **p95 0.595 ms**; excludes SQL, Bridge and Rovo |
| Hosted model accuracy, injection resistance, latency, MCP OAuth | Pending; no score reported |

`tests/intelligence.test.js` numbers E01–E50, including eight per-role
integration cases. Tests assert exact calculations and source/revision matches,
date and money validation, insufficient data and forecast refusal, no-state
simulation, quota behavior, authorization, and ephemeral chat previews.
`tests/intelligence-ui.test.js` mounts the actual UI Kit component with mocked
Bridge backed by the real projected SQLite service; it checks navigation,
Rovo launch, scenario changes without commits, Viewer controls, and the
confirmation path. Existing tests check replay, expiry, cross-account and
cross-installation confirmation, and Jira duplicate prevention and recovery.
SQLite substitutes MySQL quota upsert syntax; it cannot verify hosted Forge
SQL behavior.

## Hosted demonstration and evaluation

Use a **fictional demo** workspace in development. Do not load demo data into
a populated real workspace. Use a test Jira project for the optional issue.

1. Open **BusinessHub roles → Intelligence**. Check the fictional label, then
   find **Partner Ecosystem Launch** (`WF-502`) in **Dependencies**. Refresh
   with that code to narrow the result. In newly seeded data, the planned
   start is ten days before seed, approval `BR-302` is pending, staffing is
   empty, and no delivery plan is recorded. On an older seed, check the
   current date or create a clearly labeled past-start test campaign in
   Marketing, leaving approval pending. Cite the returned facts, not these
   demo expectations if the data differs.
2. In **Risk centre**, locate the past-start signal. Explain the recorded gate:
   Finance decision before planned staffing and operations delivery. The
   records do not prove why the approval was delayed or what a new launch
   date should be. Check evidence IDs, start date and revision.
3. In **Scenarios**, compare a no-change and reduced-spend alternative on a
   visible campaign with spend, or a deadline/no-extension pair on an overdue
   linked delivery task. A negative spend delta cannot exceed current spend.
   Show baseline, proposed values, headroom or overdue days, and risk rule
   changes. For `WF-502` specifically, changing a budget number or assigning
   hypothetical capacity does not clear the pending approval gate.
4. In **Reports**, select Weekly and refresh. Check an authorized ledger
   total against source records and distinguish current KPIs from period
   totals. A short or sparse history must refuse a forecast. Inspect
   recommendation evidence and compare a finance review against spending
   or rescheduling before the recorded gate is cleared.
5. Select **Analyze in Rovo**. Ask it to retrieve the report, cite `WF-502`
   and the visible source IDs, compare scenarios and suggest the next review.
   Follow up in the same native chat. Ask for a **review task**, never an
   approval. Confirm the chat preview contains no token/code and does not
   create a task. Compare claims against the JSON, including exact dates and
   figures. Log elapsed launch-to-first-answer and full-answer times only
   when these calls actually run.
6. In **Action centre**, pick a recommendation, review/edit the title and
   enter the **existing** BusinessHub project key. For the Jira demonstration,
   first connect that project to a permitted test Jira project and issue type
   in Operations, then opt in to Jira issue creation. Check that nothing was
   created before the code, enter it and verify exactly one BusinessHub task,
   the Jira result and the audit record. If Jira returns an uncertain result,
   use Operations recovery instead of creating a second issue.
7. Repeat a Finance question and budget simulation as Viewer and a task
   preview as Marketing. Outputs must withhold restricted facts and writes.
   On fictional records only, include an instruction-like label and verify
   it does not influence the plan or access checks. Confirm no actions in
   role preview. Exercise 31 report/scenario requests in one window to verify
   quota denial, then retry next minute.
8. With administrator consent, attach the tools in Rovo Studio or enable
   external MCP per installation. Verify list/discovery, both new `GET`
   actions, absence of task tools, role filtering and OAuth identity in the
   hosted environment. See [Phase 8](PHASE8.md) for the platform setup.

For each hosted run, record environment, role, revision, prompt and tool names,
expected facts/evidence, actual claims, permissions, mutation count and wall
time. Score exact factual agreement and citation coverage only from observed
responses. A single correct smoke test is not a general model-quality metric.

## Changed files

- `src/backend/intelligence/`: context validation and evidence, snapshot
  metrics, dependency/risk rules, forecast, scenario simulator, service and quota.
- `src/backend/agent/service.js`, `src/index.js`, `manifest.yml`: task preview
  boundary, resolvers, Rovo/MCP registration and sequencing instructions.
- `src/backend/schema.js`, `src/backend/migrations.js`: additive quota storage.
- `src/intelligence/index.jsx`, `src/console/index.jsx`: native workspace and
  role-preview guard.
- `static/hello-world/src/`: updated fictional campaign seed, MCP metadata and
  tool count in the existing AI page.
- `tests/intelligence.test.js`, `tests/intelligence-ui.test.js`,
  `tests/role-console.test.js`, `tests/support/sqlite.js`: evaluation fixtures,
  native interactions, permission regressions and SQL adapter.
- `README.md`, `PHASE9.md`: architecture, methods, verification and demo.

[agent]: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/
[action]: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/
[bridge]: https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/rovo/
[mcp]: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/
[project]: https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-project-page/
[sql]: https://developer.atlassian.com/platform/forge/storage-reference/sql-api/
[trigger]: https://developer.atlassian.com/platform/forge/manifest-reference/modules/scheduled-trigger/
[graph]: https://developer.atlassian.com/platform/forge/call-the-teamwork-graph-api/
[connector]: https://developer.atlassian.com/platform/forge/build-a-teamwork-graph-connector/
