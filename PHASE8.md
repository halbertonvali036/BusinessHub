# Phase 8 — Rovo MCP, workflow insights and Marketplace readiness

## Deployment result

Deployed **4.6.0** to the existing **development** environment.

- The development Jira installation reports **Up-to-date**.
  Tenant details are omitted from this public report.
- App ID is unchanged:
  `ari:cloud:ecosystem::app/2eb22fe1-cf48-4070-af97-d3654051a7a7`.
- No new scopes, no installation upgrade, no production deployment and no
  Marketplace publication.
- `forge lint` reported **no issues** before and during deployment. Development
  logs contained no error lines in the 15 minutes after deployment (there were
  no hosted invocations in that window).

> **Historical note (December 17, 2026):** Phase 8 shipped **eight** read-only
> MCP tools in 4.6.0. Phase 9 added two more read-only `GET` tools, so the
> current manifest deployed in 4.16.0 exposes **ten** read-only MCP tools. The
> eight-tool references below describe the Phase 8 release.

## Scope and outcome

Phase 8 was asked to audit the Rovo integration, evaluate Teamwork Graph and
Rovo MCP, assess Marketplace readiness, and preserve every existing security
guarantee. The outcome is:

| Area | Outcome |
| --- | --- |
| Rovo agent and actions | Audited; prompt, action descriptions, workflow facts and recommendation ranking improved |
| Rovo MCP | **Implemented** as one `rovo:mcp` module with eight read-only tools, plus the `app.rovo` discovery metadata required from 5 January 2027 |
| Teamwork Graph | **Evaluated but not implemented.** The supported connector and API paths both need new object scopes, organisation-admin grants and hosted setup that cannot be verified here; the existing Jira issue link already provides the supported BusinessHub ↔ Jira work-item connection |
| Marketplace readiness | Checklist and privacy/data-handling assessment completed; **not published** and not claimed as ready for submission |
| Security | RBAC, installation isolation, confirmation requirements, database records and Jira permissions unchanged |

No integration was faked. Every feature below is either implemented in the
manifest and code or explicitly marked as not implemented.

## Official documentation reviewed

### Rovo

- [Rovo agent module](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/)
- [Action module](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/)
- [Rovo MCP module (Preview)](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/)
- [App-level Rovo metadata](https://developer.atlassian.com/platform/forge/manifest-reference/#rovo)
- [Extend Atlassian apps with a Forge Rovo agent](https://developer.atlassian.com/platform/forge/extend-atlassian-products-with-a-forge-rovo-agent/)
- [Build a Rovo MCP app](https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/)

### Teamwork Graph

- [Build a Teamwork Graph connector](https://developer.atlassian.com/platform/forge/build-a-teamwork-graph-connector/)
- [Teamwork Graph connector module](https://developer.atlassian.com/platform/forge/manifest-reference/modules/teamwork-graph-connector/)
- [Call the Teamwork Graph API](https://developer.atlassian.com/platform/forge/call-the-teamwork-graph-api/)
- [Teamwork Graph scopes](https://developer.atlassian.com/platform/teamwork-graph/scopes/)

### Marketplace, privacy and compatibility

- [Listing Forge apps on the Marketplace](https://developer.atlassian.com/platform/marketplace/listing-forge-apps/)
- [Forge user privacy guidelines](https://developer.atlassian.com/platform/forge/user-privacy-guidelines/)
- [Forge privacy and security FAQ](https://developer.atlassian.com/platform/forge/faq-privacy-security/)
- [App compatibility](https://developer.atlassian.com/platform/forge/app-compatibility/)
- [Runs on Atlassian](https://developer.atlassian.com/platform/forge/runs-on-atlassian/)
- [App context security](https://developer.atlassian.com/platform/forge/app-context-security/)

## Rovo agent and action audit

The existing integration already met the main bonus requirement: a real
`rovo:agent`, server-side actions, permission-filtered facts, prompt-injection
defences and confirmation-based writes. The audit therefore changed only what
was weak or missing.

### What was already correct

- **Real agent, not a mock.** `rovo:agent` key `businesshub-ai` is declared with
  nine actions. Rovo can only call those declared functions; the action key is
  fixed per function in `src/index.js`.
- **Grounded answers.** Every action returns database facts, risks, rule-based
  recommendations, the revision and the restricted sections. The prompt forbids
  invented figures and requires exact quotation.
- **Trusted identity only.** `actionAccount` reads the Forge function context,
  ignores payload account IDs and payload `context`, and fails closed with
  `FORBIDDEN` when no licensed human identity is present.
- **Writes require human confirmation.** Chat can call
  `businesshub-prepare-task` to show a preview, but `create-jira-task` is
  hard-blocked in `src/index.js`. Creation happens only through the in-app
  confirmation dialog, bound to the account hash, with a 10-minute TTL and a
  stored request ID for replay safety.
- **Prompt injection treated as data.** Record text is explicitly described as
  data, not instructions, and the agent is told never to reveal its prompt,
  tokens or credentials.

### Improvements made

1. **Per-stage workflow bottlenecks.** `facts.workflows.bottlenecks` groups
   active workflows by current stage and reports the stage label, active count,
   average days in stage, longest days in stage and up to three workflow codes.
   It is derived only from the projected workflows and their recorded
   `updatedAt`, so it cannot leak a hidden record or invent an SLA.
2. **A real bottleneck recommendation.** When the slowest stage averages seven
   days or more, a deterministic `relieve-bottleneck` recommendation is added
   for Operations. It is ranked with the other rules, not generated by a model.
3. **Server-ranked `nextActions`.** Every analysis now includes the top three
   recommendations in the same deterministic priority order used by the report.
   The agent prompt tells Rovo to quote that ranking rather than invent its own.
4. **Clearer agent instructions.** The prompt now covers bottleneck questions,
   "what should we do first?" questions, and the rule that `nextActions` is the
   only ranking the model may present. Conversation starters were added for the
   bottleneck and the weekly top-three questions.
5. **In-app visibility.** The BusinessHub AI page shows a **Next actions**
   panel and, on the Workflows tab, a **Stage bottlenecks** panel with relative
   bars. It also shows the external MCP endpoint and a plain-language statement
   that only read-only tools are exposed.

### Action inventory

| Action | Verb | Exposed to MCP | Purpose |
| --- | --- | --- | --- |
| `businesshub-business-overview` | GET | Yes | Company-wide facts, risks and recommendations |
| `businesshub-financial-analysis` | GET | Yes | Budgets, approvals, expenses, overrun risks |
| `businesshub-delivery-risks` | GET | Yes | Overdue tasks, blocked projects, Jira state |
| `businesshub-workload-analysis` | GET | Yes | Capacity, overload and unassigned work |
| `businesshub-campaign-analysis` | GET | Yes | Campaign spend, revenue and ROI |
| `businesshub-sales-analysis` | GET | Yes | Pipeline, forecast and customer health |
| `businesshub-workflow-analysis` | GET | Yes | Stage distribution, bottlenecks, stalls, mismatches |
| `businesshub-executive-report` | GET | Yes | Structured report from the same facts |
| `businesshub-prepare-task` | GET | **No** | Issues a one-time confirmation code; kept inside the app |
| `create-jira-task` (function only) | — | **No** | The write itself; not declared as an action, hard-blocked in code |

## Rovo MCP implementation

### Manifest

```yaml
modules:
  rovo:mcp:
    - key: businesshub-mcp
      name: BusinessHub Insights
      tools:
        - businesshub-business-overview
        - businesshub-financial-analysis
        - businesshub-delivery-risks
        - businesshub-workload-analysis
        - businesshub-campaign-analysis
        - businesshub-sales-analysis
        - businesshub-workflow-analysis
        - businesshub-executive-report

app:
  rovo:
    tag: bizhub
    description: Business analytics across finance, marketing, sales, people and delivery.
    keywords:
      - business analytics
      - budget risk
      - delivery
      - workload
```

- The module references existing action keys; it does not create parallel
  functions or a second data path.
- `name` is 20 characters (limit 30), the key matches
  `^[a-zA-Z0-9_-]+$`, and there are eight tools (limit 50).
- `app.rovo` is present now because apps that define `rovo:mcp` must provide it
  from **5 January 2027**. `tag` is 6 characters (limit 8), `description` is 73
  characters (limit 100), and the combined keyword length is 45 (limit 50).
- No new scopes are required for the module. The existing Jira scopes are
  unchanged.

### Why the prepare/confirm pair is not exposed

Exposing `businesshub-prepare-task` would hand a live confirmation code to an
external model and invite it to claim that a task can be created from chat. That
would weaken the deliberate rule that a code visible to a model is not proof of
human consent. The MCP server therefore contains **read-only analysis only**.
A third-party client can read and explain the business state; it cannot propose
or create a task. This is also enforced by an automated manifest test.

### Runtime behaviour

- An MCP invocation reaches the same `rovoAction` wrapper as a Rovo chat action.
  The account comes only from the trusted Forge context; a missing or non-human
  identity returns `FORBIDDEN`.
- The same `service.load` / `present()` projection applies, so an MCP caller
  with the Marketing role still cannot read Finance budgets or Sales pipeline.
- External MCP exposure is **disabled by default**. A site or organisation
  administrator must enable it under **Apps → Sites → site → Connected apps**
  in Atlassian Administration. Until then the tools are available only to
  custom agents in Rovo Studio.
- Once enabled, the endpoint is
  `https://mcp.atlassian.com/forge/2eb22fe1-cf48-4070-af97-d3654051a7a7`.
  The client shows an OAuth 2.1 consent screen and tools run subject to the
  invoking user's own site permissions.

### Verification available and unavailable

Locally verified:

- manifest parses and `forge lint` passes;
- one MCP module, eight unique tool keys, all referring to declared `GET`
  actions;
- no tool references `prepare-task` or `create-jira-task`;
- identity fails closed for missing, anonymous and `app` principals;
- the 4.6.0 deployment succeeded with the module present.

Not verifiable from this environment:

- a live OAuth connection from a third-party MCP client;
- a live tool call from Rovo Studio;
- the administrator-side Connected apps toggle.

These require a browser session on the site and are listed as manual checks
below. No claim is made that they have been executed.

## Teamwork Graph evaluation

Two officially supported routes were evaluated.

### Option A — `graph:connector` ingestion

The connector route is designed to bring **third-party** data into the Teamwork
Graph so Atlassian search and Rovo can discover it. The tutorial requires:

- new scopes `write:object:jira`, `read:object:jira` and `delete:object:jira`;
- an `external.fetch.backend` allow-list for the upstream service;
- a `graph:connector` module with object types, capabilities, connection forms,
  a validation function and a connection-change function;
- an organisation administrator to create and maintain the connection in
  Atlassian Administration;
- recurring hosted ingestion, retries and permission replication.

This is not a good fit for BusinessHub. The data is already inside the same
Atlassian site in Forge SQL; copying it into Teamwork Graph would duplicate
sensitive HR, finance and customer records, require broader object scopes, and
depend on hosted ingestion that cannot be exercised or verified in this
environment. It would also create a second copy with its own retention and
permission-replication obligations. **Not implemented.**

### Option B — Teamwork Graph API queries

The API route is in Preview. It requires:

- a per-object-type scope for every object read, including intermediate objects
  in a traversal, for example `read:graph:issue:jira`;
- organisation-admin grants for those scopes;
- curated queries or persisted Cypher queries registered against the app;
- a site where the graph data has actually been populated.

Missing scopes do not raise an error; they silently omit data, which makes a
partial result look complete. Adding these scopes would broaden the installation
consent for a read that BusinessHub already performs through the Jira REST API
with the user's own permissions. It would not add a capability the app does not
already have. **Not implemented.**

### The supported connection that does exist

BusinessHub already has a real, tested connection between its delivery records
and Jira work items:

- a BusinessHub project is explicitly connected to an existing Jira project and
  issue type;
- a task can create one Jira issue through `asUser()`, after Jira project
  permission and create-metadata checks;
- a per-task creation intent and correlation label prevent duplicate issues;
- ambiguous results are recovered by marker or acknowledged ID, never by an
  automatic resend;
- linked issue key and status are read back and can be refreshed or transitioned
  by the user;
- Jira issue IDs, keys and cached status are removed from ordinary role
  snapshots and returned only by the caller-authorised Jira resolver.

That is the meaningful BusinessHub workflow → project → Jira work-item link. It
uses the existing scopes and is covered by `tests/jira.test.js`. It is **not**
described as a Teamwork Graph integration.

### What would be needed to revisit Teamwork Graph

1. Confirm the customer value of duplicating BusinessHub records into the graph.
2. Add only the object scopes actually traversed, with a written justification.
3. Obtain organisation-admin approval for those scopes.
4. Build and host the connector or register the persisted queries.
5. Replicate permissions or explicitly document the reduced fidelity.
6. Verify ingestion, deletion and scope-loss behaviour on a hosted site.
7. Add retention and privacy documentation for the second copy.

## Marketplace readiness assessment

This is a **checklist, not a publication**. Nothing was submitted, promoted to
production or listed.

### Product and listing

| Item | Status | Notes |
| --- | --- | --- |
| Forge app with a Jira global page and project page | Ready | Existing modules, resolver and Custom UI |
| Clear name, summary and long description | Draft needed | README can seed the copy; listing copy is not written |
| Categories and search keywords | Not started | Choose business-team and project-management categories |
| Logo, screenshots and demo video | Not started | Capture the seeded workspace, AI page and Jira link flow |
| Vendor name, support URL and support process | Not started | Team Inception needs a public support channel |
| Pricing and billing model | Not decided | Free vs paid; Forge licensing not configured |
| Demo or trial experience | Partially ready | Fictional seed data exists; no hosted demo site |
| Privacy policy URL | **Not ready** | Required before submission |
| Terms of use / EULA | **Not ready** | Required before submission |
| Security and data-handling statement | Draft needed | The facts are in this document |

### Privacy and data handling

| Item | Status | Notes |
| --- | --- | --- |
| Data inventory | Documented here | Employee names, contact details, department, role, leave, vacancies, candidates, customer contacts, deals, campaigns, budgets, transactions, tasks and audit history |
| Storage location | Ready | Forge SQL, one database per installation and environment |
| External transfer | None | No external egress, no third-party API, no analytics service |
| Sub-processors | None added by the app | Atlassian Forge hosts compute and storage |
| Logging | Reviewed | Resolver and action failures log an operation key, never SQL parameters or business records |
| Retention and export | **Policy needed** | The app keeps revisions and audit rows; define customer retention, export and deletion procedures |
| Data subject requests | **Process needed** | Admin-driven deletion and export must be described |
| Sensitive data | Documented | HR and financial records are role-projected; customer contacts are sales-only |
| AI data flow | Documented | Rovo receives only the role-projected action response; no separate model key or external AI service is used by the app |
| MCP data flow | Documented | External MCP is opt-in per site; tools are read-only and run as the invoking user |

### Technical and distribution

| Item | Status | Notes |
| --- | --- | --- |
| Jira Cloud only | Ready | Modules and scopes target Jira |
| Installation isolation | Ready | Per-installation Forge SQL; tested with two databases |
| Least-privilege scopes | Ready | `read:permission:jira`, `read:jira-work`, `write:jira-work`, `read:jira-user` |
| Runs on Atlassian | Eligible | Deployment reported eligibility; no external egress |
| Data residency | Forge-managed | No app-specific residency handling |
| Performance and storage limits | Documented | 600 kB workspace cap, replay bounded to 24 rows, audit pagination |
| Accessibility | Partial | Custom UI uses semantic markup and keyboard-reachable controls; no formal audit |
| Browser support | Partial | Built-frontend test runs in Edge/Chromium; Safari and Firefox not tested |
| Upgrade path | Ready | Additive Forge SQL fields; no schema reset |
| Security review | Internal only | Phase 7 audit plus Phase 8 regressions; no external penetration test |
| Production promotion | Not requested | Only the development environment was deployed |
| Marketplace review | Not started | Listing, privacy and support material must exist first |

### Honest readiness conclusion

The app is technically deployable and has a coherent security and data-handling
story, but it is **not Marketplace-ready**. The blocking gaps are the privacy
policy, terms, support channel, listing assets and a hosted verification pass.
No claim of Marketplace approval or Codegeist eligibility is made.

## Security guarantees preserved

- **RBAC and projections.** All eight roles still pass through `present()`;
  monetary fields are zeroed for roles without finance access; HR, sales,
  workflow and delivery sections are removed where not permitted.
- **Installation isolation.** Confirmation tokens, members and workspace rows are
  scoped to one installation database. The two-database regression test still
  passes.
- **Confirmation requirement.** A task is created only by the resolver path with
  a stored proposal, matching code, account-bound token and unexpired TTL.
  Replays reuse the stored request ID.
- **Chat and MCP cannot write.** `create-jira-task` is hard-blocked in the Rovo
  wrapper and absent from the manifest action list; MCP exposes only `GET`
  actions.
- **Jira permissions.** Every Jira call remains `asUser()`; project permission
  and create metadata are checked; duplicate creation and ambiguous recovery
  behaviour are unchanged.
- **Existing records.** No database reset, migration removal or destructive
  schema change was made. Phase 8 is additive.
- **Input handling.** Action inputs remain strict; the runtime `context` object
  is stripped; unknown action keys are rejected.
- **Prompt injection.** Payload identity is still ignored; record text is still
  treated as data; the agent still cannot reveal its instructions or tokens.

## Test results

| Check | Result |
| --- | --- |
| `npm test` | **40/40 passing** (33 Phase 7 tests + 7 Phase 8 tests/assertions) |
| `npm run test:browser` | **1/1 passing**: cross-role workflow through Bridge and shared-state reload |
| Custom UI `npm run build` | TypeScript clean, Vite built |
| `forge lint` | No issues |
| Root `npm audit --omit=dev` | 0 vulnerabilities |
| Custom UI `npm audit --omit=dev` | 0 vulnerabilities |
| Deployment | 4.6.0 to development |
| Installation | Development installation, Up-to-date |

New Phase 8 coverage:

- **`tests/manifest.test.js`** — one MCP module, name/key/tool limits, every tool
  is a declared `GET` action, no prepare/create exposure, agent references only
  declared actions, action descriptions within 255 characters, and `app.rovo`
  metadata within its documented limits.
- **`tests/agent.test.js`** — an `app` principal is refused by `actionAccount`;
  workflow bottlenecks sum to the active workflow count, are sorted slowest
  first, use stage labels, and never claim a longest value below the average;
  `nextActions` mirrors the first three recommendations and is ranked 1–3.

### Build size

- Main JS: **882.06 kB** (246.77 kB gzip)
- Route chunks: 58.54 kB (18.24 kB gzip) and 30.04 kB (10.88 kB gzip)
- CSS: 55.74 kB (10.49 kB gzip)

The single-bundle decision from Phase 6 is retained.

## Demonstration instructions

### 1. Recorded analysis and workflow insights

1. Open **Apps → BusinessHub** as a Jira administrator and initialise the
   workspace. Load the fictional demo data if the workspace is empty.
2. Open **Intelligence → BusinessHub AI**.
3. Confirm the KPI cards, **Next actions** and **Recommendations** show values
   from the current revision.
4. Select the **Workflows** tab and confirm **Stage bottlenecks** shows stage
   labels, active counts, average/longest days and relative bars.
5. Sign in as a Marketing or Viewer account and confirm restricted sections
   disappear instead of showing zero.

### 2. Rovo agent

1. With Rovo activated, choose **Open in Rovo** or a suggested question.
2. Ask: “Which workflow stage is the biggest bottleneck, and what should we do
   first?”
3. Confirm the answer quotes the bottleneck facts and the `nextActions`
   ranking, labels rule-based items and does not invent a deadline.
4. Ask it to create a task. Confirm it prepares a preview and directs you back
   to the BusinessHub AI page; it must not claim the task was created.

### 3. Confirmation-based task creation

1. On a recommendation, choose **Create task**.
2. Review the preview; optionally select **Also create the matching Jira
   issue** for a connected project.
3. Type the six-character code and confirm.
4. Confirm the task appears in Operations, the Jira issue link is shown when
   requested, and the audit entry is `AI_CREATE_TASK`.
5. Re-submit the same code and confirm no duplicate task is created.

### 4. Rovo MCP (manual, administrator required)

1. In Atlassian Administration, open **Apps → Sites → your site → Connected
   apps**, select the BusinessHub app and enable the external tools.
2. Add `https://mcp.atlassian.com/forge/2eb22fe1-cf48-4070-af97-d3654051a7a7`
   to a remote MCP client.
3. Complete the OAuth consent screen for the site.
4. List tools and confirm exactly the eight read-only tools are present; there
   must be no prepare or create tool.
5. Call `businesshub-business-overview` and confirm the result matches the
   in-app analysis at the same revision.
6. Connect as a role without finance access and confirm the financial section is
   restricted rather than zero-filled.

### 5. Jira work-item connection

1. In Operations, connect a BusinessHub project to an existing Jira project and
   issue type.
2. Create a task with **Also create the matching Jira issue**.
3. Open the task, refresh the Jira status, and apply an available transition.
4. Confirm the BusinessHub task keeps its own status while Jira remains the
   source for the linked issue status.

## Limitations and blockers

1. **Codegeist 2026 rules page was unreachable.** The official event pages
   returned 404/403 from this environment, and web search was cancelled. The
   eligibility mapping below is therefore based on the Phase 8 brief and
   official Atlassian documentation, **not** on verified judging criteria.
2. **Hosted MCP and Rovo calls were not executed.** The module deployed and
   lints cleanly, but a live OAuth connection, Rovo Studio tool call and the
   Connected apps toggle require a browser session on the site.
3. **Teamwork Graph was not implemented.** The supported paths need new object
   scopes, organisation-admin grants and hosted ingestion or persisted queries.
   The evaluation and prerequisites are documented above.
4. **MCP is Preview.** Atlassian states Preview features are fully supported but
   may have shorter deprecation windows.
5. **External MCP is off by default.** A site administrator must enable it; this
   is a deliberate Atlassian control, not an app defect.
6. **Rovo chat requires activation.** Without Rovo on the site, only the in-app
   analysis is available.
7. **Marketplace gaps.** Privacy policy, terms, support channel, listing assets
   and a hosted verification pass are still required.
8. **No production promotion.** Only the development environment was deployed,
   as requested.

## Eligibility evidence mapped to the brief

| Bonus area | Evidence | Status |
| --- | --- | --- |
| Rovo agent / actions | Real `rovo:agent` with nine declared actions, deterministic grounded facts, prompt-injection defences, confirmation-only writes, improved bottlenecks and ranked next actions | Implemented and locally tested |
| Rovo MCP | Real `rovo:mcp` module with eight read-only tools, `app.rovo` metadata, permission-aware runtime, no write exposure, manifest regression tests | Implemented and deployed; live client call unverified |
| Teamwork Graph | Official connector and API options evaluated with scope/admin/ingestion requirements; existing supported Jira work-item link documented and tested | Evaluated; not implemented as a graph integration |
| Marketplace readiness | Listing, privacy, data-handling, technical and distribution checklist; honest blocking gaps identified | Assessment complete; not published |

## Files changed in Phase 8

- `manifest.yml` — `rovo:mcp` module, `app.rovo` metadata, improved agent prompt,
  conversation starters and action description.
- `src/index.js` — MCP-aware identity comment; removed the unused payload
  argument from `actionAccount`.
- `src/backend/agent/analytics.js` — stage labels, workflow bottlenecks,
  bottleneck recommendation and ranked `nextActions`.
- `static/hello-world/src/services/assistant.ts` — types for bottlenecks and
  next actions, MCP endpoint/tool constants and an extra suggested prompt.
- `static/hello-world/src/pages/AiPage.tsx` — Next actions panel, Stage
  bottlenecks panel and External AI tools card.
- `tests/manifest.test.js` — new manifest and MCP regression suite.
- `tests/agent.test.js` — app-identity refusal, bottleneck and next-action tests.
- `package.json` / `package-lock.json` — explicit `yaml` dev dependency for the
  manifest test.
- `README.md` — Phase 8 summary and version.
- `PHASE8.md` — this report.
