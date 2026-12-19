# BusinessHub

**One workspace. Every department. Smarter decisions.**

BusinessHub is a Forge app for Jira Cloud that brings People & Culture, Marketing,
Finance, Sales, Operations and delivery into a single permission-aware workspace.
It combines a cross-department operating model, real Jira work-item integration,
deterministic business analytics and a grounded Rovo agent.

Built by **Team Inception** for **Codegeist 2026 — Apps for Business Teams**.

- **Current development version:** 4.21.0
- **Forge production version:** 2.3.0 (same source, separate version history)
- **Platform:** Atlassian Forge, Jira Cloud
- **Runtime:** Node.js 24.x Forge runtime, Custom UI frontend
- **Data:** Forge SQL, one database per installation
- **AI:** Rovo agent plus ten read-only Rovo MCP tools

[Judge installation and testing guide](JUDGES.md)
· [Evaluation privacy policy](PRIVACY.md)

---

## Why BusinessHub

Most business teams run on disconnected tools and spreadsheets. A campaign is
approved in one place, staffed in another, delivered in a third, and reported on
somewhere else. BusinessHub models the whole hand-off inside Jira:

1. Marketing creates a campaign and requests a budget.
2. Finance approves or rejects the request.
3. HR assigns an eligible delivery team.
4. Operations plans the project and creates tasks, optionally linked to Jira issues.
5. Delivery status, spend, workload and risks roll up into one recorded view.

Every role sees only the records it is allowed to see. Every write is validated,
revision-checked, idempotent and audited. The AI layer reads the same
permission-filtered facts as the UI — it does not invent business data.

---

## Features

### Cross-department workspace

- Unified campaigns, workflows, projects, tasks, budgets and people records.
- Department envelopes for HR, Marketing, Finance, Sales and Operations.
- Campaign → budget request → HR staffing → operations plan → delivery flow.
- Tasks with owners, priorities, due dates, labels, comments and status history.
- Fictional Inception Technologies workspace with 35 people and a connected
  campaign, budget, workflow, customer, deal, project and ledger dataset for
  evaluation without touching real data.
- English and Turkish across the workspace, with an account-level language
  preference shared by the topbar, Settings and the native project console.

### Role-based access control

Eight roles: **Admin, HR, Marketing, Finance, Sales, Operations, Employee,
Viewer**.

- Server-side role checks on every read and write.
- Projections remove HR records, customer data, financial fields, workflows,
  projects and tasks a role may not see.
- Monetary values are zeroed only after the role check, never used as facts for
  a role that cannot read them.
- Self-demotion and removal of the last administrator are blocked.
- All access changes are audited.

### Jira work-item integration

- Connect a BusinessHub project to an existing Jira project and issue type.
- Create a Jira issue from a BusinessHub task using the signed-in user's own
  Jira permissions.
- Duplicate creation is prevented by a durable per-task intent and a random
  correlation label.
- Ambiguous Jira responses are recovered by marker or acknowledged ID; the app
  never silently resends.
- Read live Jira status, refresh it, or apply an available Jira transition.
- Jira IDs, keys and cached status are returned only by the caller-authorised
  Jira resolver.

### AI and Rovo

- **Recorded analysis:** facts, risks and rule-based recommendations computed
  deterministically from the caller's projected workspace.
- **Workflow bottlenecks:** per-stage active counts, average/longest days in
  stage and the workflows waiting there.
- **Next actions:** a server-ranked top-three list, not model-generated ranking.
- **Rovo agent:** `BusinessHub AI` answers questions through eleven declared
  actions, quotes recorded values and labels any model judgement.
- **Rovo MCP:** ten read-only tools exposed to Rovo Studio custom agents and
  opt-in third-party MCP clients.
- **Confirmation-only writes:** a task can only be created through the in-app
  preview and confirmation code. Chat and MCP cannot authorise a write.

### Operations and audit

An hourly Forge trigger checks recorded risks across approvals, budgets,
delivery, workflows, leave, campaigns and the sales pipeline. BusinessHub
shows in-app alerts to administrators and the relevant department role,
subject to personal notification preferences. An ongoing risk produces at
most one alert per rule per fixed seven-day UTC window.

- Revision-based storage with optimistic concurrency.
- Account-scoped idempotency keys for safe transport retries.
- Audit pagination and periodic compaction without deleting audit history.
- Bounded workspace size and replay window for predictable storage behaviour.

---

## Architecture

```text
┌──────────────────────────────────────────────────────────────────┐
│ Jira Cloud                                                       │
│                                                                  │
│  ┌────────────────────────┐      ┌────────────────────────────┐  │
│  │ Custom UI              │      │ UI Kit role console        │  │
│  │ React + TypeScript     │      │ @forge/react               │  │
│  │ Vite + Tailwind        │      │ Project page               │  │
│  └───────────┬────────────┘      └─────────────┬──────────────┘  │
│              │ @forge/bridge                   │ resolver        │
│              ▼                                 ▼                 │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │ Forge resolver and Rovo action functions                   │  │
│  │ identity → role projection → validation → service          │  │
│  └───────────┬───────────────────────┬────────────────────────┘  │
│              │                       │                           │
│              ▼                       ▼                           │
│  ┌──────────────────────┐   ┌────────────────────────────────┐   │
│  │ Forge SQL            │   │ Jira REST API v3 (asUser)      │   │
│  │ bh_revision          │   │ projects, metadata, issues,    │   │
│  │ bh_agent_confirmation│   │ transitions, permissions       │   │
│  └──────────────────────┘   └────────────────────────────────┘   │
│              │                                                   │
│              ▼                                                   │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │ Rovo                                                       │  │
│  │ rovo:agent actions  •  rovo:mcp read-only tools            │  │
│  └────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────┘
```

### Design principles

- **One authorization path.** Resolver and Rovo/MCP calls both resolve a trusted
  Forge identity, then reuse the same workspace service and projections.
- **One write path.** Business mutations go through `service.mutate`, which
  validates the command, checks the revision and records the audit entry.
- **Deterministic analytics.** Figures come from the database. Rules produce
  risks and recommendations. A language model may explain them, not invent them.
- **Additive storage.** New capabilities extend the revision document instead of
  replacing it, so upgrades do not reset installations.

---

## Technology stack

| Layer | Technology |
| --- | --- |
| Platform | Atlassian Forge |
| Product | Jira Cloud |
| Backend runtime | Node.js 24.x Forge runtime, ES modules |
| Resolver | `@forge/resolver`, `@forge/api` |
| Storage | Forge SQL (`@forge/sql`, MySQL engine) |
| Frontend | React 18, TypeScript, Vite |
| Styling | Tailwind CSS |
| UI Kit console | `@forge/react` |
| Icons and charts | `lucide-react`, Recharts |
| Validation | Zod |
| Tests | Node test runner, `tsx`, Playwright Core |
| AI integration | Rovo agent, Rovo MCP |

---

## Repository structure

```text
BusinessHub/
├── manifest.yml                 Forge modules, actions, scopes and functions
├── src/
│   ├── index.js                 Resolver definitions and Rovo action wrappers
│   ├── backend/
│   │   ├── access.js            Identity, roles and role projections
│   │   ├── service.js           Load, mutate, bootstrap and audit
│   │   ├── repository.js        Forge SQL revision repository
│   │   ├── migrations.js        Schema migrations
│   │   ├── validation.js        Command schemas and business rules
│   │   ├── domain.js            Domain model and invariants
│   │   ├── roles.js             Role console service
│   │   ├── directory.js         Jira user directory
│   │   ├── agent/               Analytics, actions and confirmations
│   │   └── jira/                Jira REST client and integration service
│   └── console/                 UI Kit role console
├── static/hello-world/          Custom UI frontend
│   └── src/
│       ├── pages/               Overview, Finance, Marketing, Sales, HR,
│       │                        Operations, Workflows, Settings, AI
│       ├── components/          Shared UI and domain components
│       ├── services/            Bridge, Jira, assistant and repository clients
│       ├── store/               Reducer and selectors
│       └── data/                Fictional demo data
├── tests/                       Backend, security, Jira, manifest and browser tests
├── PHASE4.md … PHASE8.md        Phase reports and audit evidence
└── README.md
```

---

## Getting started

### Prerequisites

- Node.js 22 or newer (the Forge runtime is Node.js 24.x).
- npm 10 or newer.
- [Forge CLI](https://developer.atlassian.com/platform/forge/cli-reference/)
  16 or newer.
- A Jira Cloud development site.
- For Rovo: Rovo activated on the site.
- For the browser test: a Chromium-based browser (Microsoft Edge by default).

### 1. Install dependencies

From the repository root:

```bash
npm ci
```

Then install the frontend dependencies:

```bash
cd static/hello-world
npm ci
cd ../..
```

### 2. Build the frontend

The Forge resource points at `static/hello-world/build`:

```bash
cd static/hello-world
npm run build
cd ../..
```

The build runs `tsc --noEmit` and then Vite.

### 3. Run the tests

```bash
npm test
npm run test:browser
```

`npm test` covers the backend, RBAC, security, Jira integration, assistant and
manifest constraints. The browser test uses the built frontend, a local SQLite
adapter and mocked Bridge/Jira transports.

To use a different installed Chromium channel:

```powershell
$env:BUSINESSHUB_BROWSER_CHANNEL = "chrome"
npm run test:browser
```

### 4. Lint the Forge app

```bash
forge lint
```

---

## Forge deployment

> **Important:** `manifest.yml` contains the original app ID
> `ari:cloud:ecosystem::app/2eb22fe1-cf48-4070-af97-d3654051a7a7`. A fork cannot
> deploy to that app ID. To deploy independently, create your own Forge app with
> `forge create` and replace `app.id` in `manifest.yml` with your app ID. Keep
> the module, action and scope structure.

### Log in and select the app

```bash
forge login
```

Run Forge commands from the repository root, where `manifest.yml` lives.

### Deploy to development

```bash
forge deploy --non-interactive -e development
```

### Install on a Jira site

```bash
forge install --non-interactive \
  --site your-site.atlassian.net \
  --product jira \
  --environment development
```

To upgrade an existing installation after adding scopes or permissions:

```bash
forge install --non-interactive --upgrade \
  --site your-site.atlassian.net \
  --product jira \
  --environment development
```

### Initialise the workspace

1. Open **Apps → BusinessHub** in Jira as a Jira administrator.
2. Select **Initialize as Jira administrator** and accept any consent prompt.
3. Open **Settings → Roles and permissions** and assign roles.
4. Leave the workspace empty, or load the fictional demo data **before** adding
   real records.

On a workspace that already contains development records, use **Settings →
Workspace data → Merge missing demo records**. The merge adds only the Inception
Technologies records that are missing. It never overwrites, replaces or deletes
an existing record, and repeating it is safe. On a still-empty workspace the same
merge installs the complete demo including the five department budgets. Both
demo actions require a Jira administrator and are scoped to the current
installation.

The initial administrator can act across departments, but may not decide their
own budget request. Use a separate Finance account to test the approval hand-off.

### Scopes

| Scope | Purpose |
| --- | --- |
| `read:permission:jira` | Verify Jira administration and project permissions |
| `read:jira-work` | Read projects, issue metadata, issues and transitions |
| `write:jira-work` | Create issues and apply transitions |
| `read:jira-user` | Find and validate eligible Jira assignees |

No external egress, third-party API, analytics service or model API key is used.

---

## Rovo agent and Rovo MCP

### Enterprise Intelligence (Phase 9)

In a Jira project, open **BusinessHub roles → Intelligence**. The native
workspace brings together record-backed KPIs, a risk centre, cross-department
dependencies, an interactive two-scenario comparison, period ledger reports,
source evidence and individually reviewed task creation.

- The Forge resolver reads the caller's authorized SQL snapshot once per
  request. Reports carry evidence IDs, a revision, UTC dates and coverage
  limits. Scenario arithmetic operates on a disposable copy.
- Risk scores prioritize review. Expense estimates require twelve complete
  months and a holdout check; otherwise the report provides a descriptive
  baseline or refuses an estimate. No calibrated probability is claimed.
- The [official Rovo launcher](https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/rovo/)
  opens native chat with a contextual prompt. The in-app outputs are
  deterministic; native Rovo owns the model response and follow-ups.
- The same evidence and scenarios can be requested through supported
  [Rovo actions](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/)
  and [Rovo MCP](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/).
  Jira creation is still opt-in and requires the in-app code.

See [Phase 9](PHASE9.md) for the methods, security controls, **50 intelligence
evaluations**, limits and the fictional delayed-campaign demonstration.

### Rovo agent

`rovo:agent` key `businesshub-ai` exposes eleven actions:

- Business overview
- Financial analysis
- Delivery risks
- Workload analysis
- Campaign analysis
- Sales analysis
- Workflow analysis
- Executive report
- Enterprise evidence report
- Compare a business scenario
- Prepare a delivery task

The agent is instructed to quote recorded values, separate facts from rule-based
recommendations, respect restricted sections and never claim that chat created a
task. Task creation requires the in-app confirmation dialog.

#### Hosted request envelope

Rovo and Rovo MCP add a runtime envelope to the action payload next to the
model-extracted inputs: `context` (cloud, module, page and agent identifiers),
`contextToken` and `orgId`. The backend removes exactly those three keys before
strict validation and never uses them for identity. Any other undeclared key is
still rejected, so a prompt cannot smuggle a field into an action.

Every invocation logs one structured line, for example
`{"event":"businesshub.rovo.action","action":"executive-report","outcome":"ok"}`.
Rejected requests log `"outcome":"invalid-input"` with the error code and failing
field names; unexpected faults log `"outcome":"failed"` with an incident code
that also appears in the reply. See [Phase 12](PHASE12.md) for the 4.14.0
regression that this envelope handling fixes.

### Rovo MCP

`rovo:mcp` exposes ten **read-only** analysis and simulation tools. The prepare and create
actions are deliberately excluded from MCP. Rovo chat receives only a task
preview; confirmation credentials are returned through the in-app resolver.

- Module: `businesshub-mcp`
- Server name: `BusinessHub Insights`
- Endpoint:
  `https://mcp.atlassian.com/forge/2eb22fe1-cf48-4070-af97-d3654051a7a7`

External MCP access is disabled by default. A site or organisation administrator
must enable it under **Apps → Sites → your site → Connected apps** in Atlassian
Administration. Tools then run subject to the invoking user's own permissions.

### Analytics model

The original analysis actions return:

- `facts` — values read from the caller's projected workspace;
- `risks` — deterministic rules with severity and source;
- `recommendations` — deterministic actions with priority, rationale and owner;
- `nextActions` — the top three recommendations in server order;
- `revision` — the workspace revision the facts came from;
- `restricted` — sections the caller's role cannot read.

No business figure is generated by a language model.

---

## Security and data model

### Storage

The workspace is a bounded document model stored in `bh_revision`. Each commit
is one revision containing the changed collections and audit metadata. A unique
revision primary key makes competing writes conflict rather than overwrite each
other. Each installation and environment has its own Forge SQL database.

- Maximum encoded workspace: 600 kB.
- Replay is bounded to 24 rows; older changes are compacted into checkpoints.
- Audit rows and idempotency keys are retained.
- Money is stored as integer USD cents; no currency conversion is performed.

### Authorization

- Every request resolves identity from the trusted Forge context.
- No client supplies an installation ID or acting identity.
- Role assignments are read before each operation.
- `present()` removes records and fields the role cannot read.
- Command validation uses strict Zod schemas and rejects unknown fields.
- Role changes, organization settings and budget decisions are checked again in
  the mutation service.

### Confirmation-based task creation

1. The app prepares a proposal and stores the exact task fields server-side.
2. The user sees a preview and a six-character code.
3. Confirming requires the matching code and an account-bound token.
4. The token expires after 10 minutes.
5. A retry reuses the stored request ID and does not create a second task.

Chat can prepare a task preview; MCP exposes analysis only. Neither can
authorise the write.

### Jira permissions

All Jira calls use `api.asUser()`. Project permission and create metadata are
checked before creation. A definitive 4xx rejection permits a corrected attempt;
an uncertain result is recovered by correlation label or acknowledged issue ID.
The app never automatically resends an unconfirmed creation.

---

## Codegeist 2026

**Event:** Codegeist 2026 — Apps for Business Teams  
**Team:** Inception  
**Project:** BusinessHub

The project was built in phases:

| Phase | Focus |
| --- | --- |
| 1–3 | Domain model, Forge SQL persistence, RBAC and Custom UI |
| 4 | Rovo agent, grounded analytics and confirmation-based task creation |
| 5 | UI Kit role console and administration |
| 6 | Premium product experience and responsive Custom UI |
| 7 | Security, performance and final audit |
| 8 | Rovo MCP, workflow insights and Marketplace readiness |
| 9 | Enterprise risk, evidence, scenarios, forecasting and confirmed actions |
| 10 | English/Turkish, scheduled risk alerts, demo ledger and final development verification |
| 11 | Inception Technologies demo, budget clarity, layout polish and validation hardening |
| 12 | Hosted Rovo payload envelope fix and action diagnostics |

Phase reports with evidence, test results and limitations:

- [Phase 4 — BusinessHub AI](PHASE4.md)
- [Phase 5 — Role console](PHASE5.md)
- [Phase 6 — Product experience](PHASE6.md)
- [Phase 7 — Security and final audit](PHASE7.md)
- [Phase 8 — Rovo MCP and Marketplace readiness](PHASE8.md)
- [Phase 9 — Enterprise Intelligence and Rovo Copilot](PHASE9.md)
- [Phase 10 — Multilingual workspace and final development release](PHASE10.md)
- [Phase 11 — Demo coherence, budget clarity and layout polish](PHASE11.md)
- [Phase 12 — Hosted Rovo payload envelope fix](PHASE12.md)

### Current status

As of 19 December 2026 UTC.

- **4.21.0** on the Jira development installation and **2.3.0** in the
  production environment, from the same source, both including the first-install
  fix below. Both passed `forge lint` and both were confirmed eligible for Runs
  on Atlassian, with no major version bump and no new scopes.
- **130/130** automated tests and **1/1** built-frontend integration test cover
  role projections, command authorization, the cross-department hand-off, Jira
  doubles, UTC overdue rules, EN/TR copy and recovery from resolver failures —
  all local, against a simulated Bridge/Jira fixture rather than hosted Jira.
- **Live on Jira Cloud (development installation):** all eight workspace roles
  verified with a real administrator and a real second non-administrator
  account, both in the UI and through MCP. Access is denied before a role is
  assigned, and again after the membership is revoked.
- **Live MCP:** OAuth 2.1 with dynamic client registration and PKCE;
  `initialize` and `tools/list` both succeeded, returning exactly ten
  read-only tools and no write tool; all ten were called with real requests;
  `simulate-scenario` was allowed for the administrator and returned
  `FORBIDDEN` for Marketing and Viewer; a revoked membership returned
  `NO_ACCESS`. Tokens were revoked afterwards and external MCP access was
  returned to **Disabled**.
- **Live Rovo:** Forge logs show all eleven agent actions succeeding in hosted
  chat sessions, and the preview action returns no confirmation code.
- **Fresh installation verified live:** production 2.2.0 was installed with the
  signed link on a separate Jira Cloud site on the Free plan. Administrator
  initialisation and the demo data load both succeeded (35 employees,
  10 campaigns, 10 projects visible). The first initialisation attempt showed a
  transient error and the second succeeded; retrying was safe and created no
  second workspace. **Fixed in 4.21.0 and production 2.3.0** — a brand-new
  installation now creates its schema on the first read, so the setup screen
  appears directly instead of a storage error. The fresh-site evidence above was
  recorded on 2.2.0, before that fix.
- **Fixed in 4.20.0:** the Turkish percentage caption no longer prints a double
  percent sign, and roles that may not see campaign money now read
  "budget restricted" instead of a zero budget.
- **Not yet verified live:** the full Marketing → Finance → HR → Operations →
  Jira write flow.
- **Not yet verified live:** real Jira issue creation and transition.
  These two are covered by the automated tests above; see
  [Release checks](RELEASE-CHECKS.md) for the full distinction between local
  and hosted evidence.
- Not published to the Atlassian Marketplace. Teamwork Graph is not integrated;
  see [Phase 10](PHASE10.md#teamwork-graph-and-codegeist) for the decision and
  bonus criteria.

---

## Known limitations

- Designed for a small, single-customer installation; benchmark before larger
  rollouts.
- Custom UI is tested on Chromium-based browsers; Safari and Firefox are not
  covered by the automated browser test.
- Jira issue creation supports standard fields and transitions only. Custom
  required fields without defaults or transition screens with required inputs
  must be completed in Jira.
- Jira status is the source for linked issues; changes to other task fields after
  creation are not mirrored.
- Rovo chat requires Rovo activation. Rovo MCP is a Preview capability and
  external access is off until an administrator enables it.
- Teamwork Graph is not integrated.
- Marketplace publication requires a privacy policy, terms, support channel,
  listing assets and a hosted verification pass.

---

## Contributing

This repository is a Codegeist project. Issues and pull requests are welcome.

Before opening a pull request:

```bash
npm ci
cd static/hello-world && npm ci && npm run build
cd ../..
npm test
npm run test:browser
forge lint
```

For new interface copy, keep the English source string and its Turkish entry
in sync. Use named placeholders for values and keep user-authored record text
as data. The catalogue tests check literal lookups and placeholder parity.

Please do not commit real customer data, credentials or environment files.

---

## License

MIT. See [LICENSE](LICENSE).
