# Phase 11 — Demo coherence, budget clarity and layout polish

## Release summary

Phase 11 fixes the ten defects reported after the Phase 10 release and turns
the opt-in demo into a complete, internally consistent fictional company,
**Inception Technologies**. It also adds an administrator-controlled merge path
for populated development installations and hardens campaign ownership, date
and budget validation so the browser and the resolver apply the same rules.

The release keeps the existing Forge app ID
(`ari:cloud:ecosystem::app/2eb22fe1-cf48-4070-af97-d3654051a7a7`), SQL database,
role model, Jira scopes, Rovo agent and MCP tools. No production deployment,
Marketplace publication or paid service was used.

- **Automated tests:** 109/109 passing.
- **Built-frontend integration test:** 1/1 passing.
- **Frontend:** TypeScript and Vite build clean.
- **Dependencies:** `npm audit --omit=dev` reports 0 vulnerabilities in both
  projects.
- **Forge CLI:** clean lint; **4.14.0** deployed to the existing Jira
  **development** installation. See [Deployment status](#deployment-status).

---

## What was wrong and what changed

### 1. Large empty area under Recommendations on the AI page

**Root cause.** The two-column layout used a CSS grid without an alignment
override. Grid items default to `align-items: stretch`, so the shorter
recorded-analysis column was stretched to the height of the much taller Rovo
column. The `Card` surface therefore painted a large empty rectangle below the
final Recommendations list.

**Fix.** `AiPage` now uses `items-start` on the asymmetric two-column grid, so
each column keeps its natural height. The same safeguard was applied to the
asymmetric workflow list/detail grid and to the seven Overview chart rows that
mix a two-thirds chart card with a sidebar card. Stat-card rows keep equal
height because that is intentional. The change is layout-only and does not hide
or truncate any content.

### 2. Campaign owner selector

**Root cause.** The create form offered every Marketing employee who was not
currently on leave. That included people in `onboarding`, and it did not match
the resolver's narrower rule. If every Marketing person was unavailable the
select simply rendered empty with no explanation.

**Fix.**

- A shared `eligibleCampaignOwners` selector returns only **active** Marketing
  employees. The create form uses it, so the list cannot drift from the server.
- The resolver now requires an **active** Marketing owner for a new campaign or
  an owner change. A historical campaign can still be edited when its owner
  later goes on leave; the check only runs when the owner actually changes.
- When no eligible person exists, the form shows a clear empty state explaining
  that an active Marketing employee is required, instead of an empty dropdown.
- The saved owner is already displayed in Marketing and Workflow views; the
  regression test verifies the stored owner ID after creation.

### 3. Campaign dates

**Root cause.** Validation only checked `end < start`. A new or edited campaign
could therefore be saved with a deadline in the past, which made active and
planned work look permanently late.

**Fix.**

- Creation rejects an end date before today.
- Editing rejects a **changed** end date before today unless the campaign is
  already completed. Unchanged past dates do not block editing other fields of
  a campaign that overran, and completed campaigns keep their historical dates.
- An end date equal to the start date is allowed (one-day campaign); an end date
  before the start date is rejected.
- The create and edit dialogs apply the same rules before dispatch, with EN/TR
  messages from the shared catalogue.
- The resolver remains authoritative, so a direct API call cannot bypass the
  rule.

### 4. “Kalan Pazarlama bütçesini ($0) aşıyor.”

**Root cause.** The form compared the proposed budget with
`department.budget - department.spent`, while Finance reserved budget using
`spent + approved campaign requests + pending unlinked expenses`. In the demo
month, Marketing had spend left by the first calculation but almost nothing
left once approved campaigns were reserved, so the form and the server
disagreed.

**Fix.**

- The form now uses the same `committedBudget` selector as Finance. It shows
  three figures before submit: annual budget, already committed and available to
  commit.
- The budget field hint repeats the available amount, and an explicit guidance
  message appears when nothing is available.
- The server budget control is unchanged and was not bypassed. The regression
  test approves a $12,000 request inside the remaining envelope and then proves
  that the next $11,000 request is still rejected with `BUDGET_LIMIT`.
- Approved campaign reservations and pending expenses are counted once, so a
  request cannot be deducted twice.

### 5–6. Inception Technologies demo company and connected dataset

The seed now describes one fictional company rather than unrelated sample rows.

**Roster.** Exactly 35 employees, seven per department, using the requested
names, roles and departments. IDs are stable (`EMP-001`…`EMP-035`). Emails use
the reserved `inception.example` domain with transliterated names and a numeric
suffix; phones use the reserved `+1 202-555-01xx` range. Statuses include active,
onboarding and on-leave people. Demo people are workspace records only; they are
never mapped to Atlassian accounts, roles or directory users, and no email,
invite or SMS is sent.

**Annual budgets.** HR $80,000, Marketing $120,000, Sales & CRM $100,000,
Finance $50,000, Operations $150,000 — **$500,000** in total.

**Record counts.**

| Collection | Count |
| --- | ---: |
| Employees | 35 (7 per department) |
| Campaigns | 10 |
| Budget requests | 12 (9 campaign, 3 expense) |
| Cross-department workflows | 8 |
| Customers | 25 |
| Leads | 12 |
| Opportunities / deals | 20 |
| Projects | 10 |
| Operational tasks | 50 |
| Financial transactions | 146 (132 recurring + 14 hand-written) |
| Leave requests | 15 (5 approved, 5 pending, 5 rejected) |
| Vacancies / candidates | 5 / 8 |

**Consistency checks.**

- Every campaign owner is an active Marketing employee.
- Every campaign, request, workflow, project, task, deal, lead, customer,
  vacancy and candidate reference resolves to a record in the same seed.
- Every in-flight workflow has a delivery project; completed and rejected work
  retains its audit events.
- `department.spent` equals the sum of posted expense transactions for that
  department: HR $55,200, Marketing $40,300, Sales $30,000, Finance $31,200,
  Operations $85,000 — $241,700 in total.
- Approved campaign requests total $55,500 and each amount equals its
  campaign's budget.
- Committed budget: HR $67,700 (remaining $12,300), Marketing $104,800
  (remaining $15,200), Sales $30,000 (remaining $70,000), Finance $31,200
  (remaining $18,800), Operations $106,000 (remaining $44,000).
- The whole seed serialises to about 103 KB, well below the 600,000-byte
  repository write cap.
- Demo tasks carry `jiraSynced: false` and `jiraState: 'unlinked'`. The seed
  never invents a Jira issue key. A real issue is created only through the
  authorised, explicitly confirmed Operations/AI workflow.
- Planned scenarios include completed, active, pending approval, approved,
  paused, draft and rejected campaigns; completed, active, planning and blocked
  projects; and a compliance task that is deliberately overdue.

### 7. Demo initialisation and safe merge

**Initialisation.** `SEED_DEMO` is available from **Settings → Workspace data** to
Jira administrators. It succeeds only on a genuinely empty workspace (no
employees, campaigns, transactions and no department budget) and never replaces
an existing demo. A second request returns the current demo revision without
writing again.

**Merge.** `MERGE_DEMO` first checks whether the installation is still empty. If
it is, the merge seeds the complete demo, including the five department
envelopes, so an administrator who chooses the merge button on a fresh or reset
workspace still gets the full $500,000 dataset. This check runs before the
`meta.demoMergedAt` marker, so a previous merge does not block repopulating an
emptied installation. On a populated installation it adds only the Inception
Technologies records whose IDs are missing. It never edits, replaces or deletes a
user record, skips a demo person whose email is already in use, and records
`meta.demoMergedAt`. A department that has never had a budget, posted spend or
expense request receives its demo envelope so merged campaigns and requests
reconcile; a department with any of those values stays unchanged. A second merge
on a populated installation returns the same revision with no new records. Both
commands are administrator-only and installation-isolated by the existing SQL
revision store. The Settings dialog explains the behaviour and shows the merge
timestamp.

### 8. AI readiness

The demo now gives the deterministic AI layer enough connected records to
produce meaningful KPIs, risks, workflow bottlenecks, scenarios, forecasts and
executive sections without inventing data. Existing permission-aware retrieval
tests cover all eight roles. Jira task creation still requires the prepared
proposal and an explicit confirmation code; MCP and chat cannot authorise a
write. The scheduled risk monitor keeps its bounded ledger, so the same alert
cannot be delivered twice. Forecasts and recommendations remain labelled as
such, separate from recorded facts and verified calculations.

### 9. Tests

| Suite | Result |
| --- | --- |
| Backend, security, intelligence, i18n, demo and Phase 11 tests | 109/109 |
| Built frontend through the Bridge fixture | 1/1 |
| TypeScript (`tsc --noEmit`) | Clean |
| Vite production build | Clean |
| `npm audit --omit=dev` (root and frontend) | 0 vulnerabilities |

Phase 11 adds tests for the exact roster and budgets, record counts, referential
integrity, duplicate IDs, department spend reconciliation, owner eligibility,
server-side owner enforcement, past and reversed campaign dates, completed
history, committed-budget arithmetic, budget-limit enforcement, empty-only
initialisation, merge-on-empty seeding, idempotent merge, merge non-overwrite,
admin-only merge and demo AI grounding.

The browser fixture still covers EN/TR, light/dark and the existing viewport
matrix through the built frontend.

### 10. Final report

This document, plus the updated README, is the Phase 11 report.

---

## Deployment status

Forge deployed **4.14.0** to the existing Jira **development** environment on
**December 8, 2026** at 02:05 local time (2026-12-07T22:05:33Z). `forge lint`
reported **No issues found**, and Forge accepted the deployment in the
`default` environment under the existing app ID
`ari:cloud:ecosystem::app/2eb22fe1-cf48-4070-af97-d3654051a7a7`.

`forge install list` reports the existing Jira development installation as major
version **4**, **Up-to-date**. Under this repository's publication policy the
installation ID and tenant hostname are omitted from the public report; they
identify the installation but do not grant access. No manifest scopes, modules,
permissions or egress rules changed in Phase 11, so no reinstall or upgrade was
required. The existing Forge SQL database, revisions, roles and all user records
are untouched by a deploy; the new demo merge is an opt-in administrator
action.

This phase produced five successful development deployments: 4.10.0, 4.11.0,
4.12.0, 4.13.0 and the current **4.14.0**. 4.12.0 added the empty-workspace branch
to `MERGE_DEMO` so the authorised merge installs the complete demo, including the
five department envelopes, on a fresh installation. 4.13.0 runs that emptiness
check before the idempotency marker and in the service short-circuit, so a
development installation that was reset to empty can still be repopulated with
the same administrator button. 4.14.0 also installs a demo envelope for a
department that has never had a budget, spend or expense request, while leaving
every department that has any of those values untouched. All deployments used
the same app ID and the same installation.

After the 4.11.0 deploy, `forge logs` showed the hourly risk scan completing with
`0 new alerts`, confirming that the scheduled trigger runs on the new version
without replaying an existing alert.

No production deployment or Marketplace publication was performed.

### Hosted versus mocked verification

- **Verified locally:** resolver logic, SQLite revision store, RBAC, validation,
  demo seed integrity, i18n catalogue, TypeScript and Vite build, and the
  built-frontend Bridge integration test in Chromium.
- **Verified on the Forge platform:** lint, packaging, upload, manifest
  validation, deployment success, Runs on Atlassian eligibility, the existing
  installation's Up-to-date status and a successful scheduled risk scan.
- **Not verified against the live site UI in this session:** hosted rendering,
  native Rovo chat and live Jira issue creation. These require opening the Jira
  site as a signed-in user; the manual steps below cover them.
- **Mocked:** the browser fixture substitutes only the Atlassian host transport;
  application code and the built bundle are the real artefacts.

### Deployment commands used

```bash
forge login
forge whoami
forge lint
forge deploy --non-interactive -e development
forge install list
```

This Forge CLI (16.0.0) accepts `-e/--environment` for `deploy`; the short
`--e` form is not valid. No `forge install --upgrade` was necessary because the
manifest did not change.

---

## Activating the demo on the hosted development installation

The merge must be triggered by a signed-in Jira administrator. There is no
Forge CLI command that invokes an app resolver, and no web trigger was added:
both would bypass the server-side role check that protects the workspace. The
exact path is:

1. Sign in to the development Jira site as a user holding **Administer Jira**
   (the account that installed the app).
2. Open **Apps → BusinessHub** from the Jira top navigation. The app is the
   global page titled **BusinessHub**.
3. Use the profile button at the bottom of the left sidebar, or
   **Profile menu → Profile & workspace settings**, to open **Settings**.
4. In **Workspace data**, choose **Merge missing demo records**.
5. In the confirmation dialog **Merge fictional demo records?**, choose
   **Merge demo records**.

The button is only rendered for an administrator. On an empty installation the
merge seeds the complete dataset including the five department budgets; on a
populated installation it adds only missing records and leaves existing records
and budgets untouched. The card then shows **Demo records merged** with a
timestamp, and the sidebar and page data refresh on the next load.

The activation was **not** executed from this session because it requires that
interactive Jira session. Everything up to and including the deployed 4.14.0
bundle is verified; the click itself and the hosted counts below remain manual.

After activation, record these hosted values:

- Employees: **35** total, **7** per department.
- Departments: HR **$80,000**, Marketing **$120,000**, Sales **$100,000**,
  Finance **$50,000**, Operations **$150,000**, total **$500,000**.
- Marketing: committed **$104,800**, available **$15,200**.
- Campaigns **10**, customers **25**, deals **20**, transactions **146**,
  projects **10**, tasks **50**, leave requests **15**, budget requests **12**,
  workflows **8**.
- Every campaign owner resolves to an active Marketing employee.
- AI responses cite the fictional demo workspace and contain no invented Jira
  issue keys.

---

## Manual test steps

Use the existing development site and both an administrator and a Finance
account where a step requires approval.

1. **Fresh installation.** Install or open an empty workspace. Open
   **Settings → Workspace data** and confirm the empty/demo choice is clear. Load
   the demo. Verify 35 employees, seven per department, $500,000 total budget and
   the Inception Technologies label.
2. **Repeat initialisation.** Load the demo again. Confirm no duplicate records
   and no new revision.
3. **Merge on a populated workspace.** In a populated development workspace,
   choose **Merge missing demo records**. Confirm existing records are unchanged,
   the merge timestamp appears, and a second merge adds nothing.
4. **Campaign owner.** Open **Workflows → New campaign**. Confirm only active
   Marketing people appear, save a campaign and verify the owner is displayed.
   Temporarily move all Marketing people off active status and confirm the
   explanatory empty state.
5. **Dates.** Try a campaign ending yesterday and a reversed window; both must be
   rejected in EN and TR. Confirm a one-day campaign is accepted and a completed
   historical campaign can still be edited.
6. **Budget.** Open the campaign form and compare **Marketing budget**, **Already
   committed** and **Available to commit** with Finance. Submit a request within
   the available amount. As Finance, approve it, then confirm a request larger
   than the new remaining amount is rejected.
7. **AI layout.** Open the AI page at desktop, tablet and phone widths in EN and
   TR, light and dark. Confirm no empty panel appears under Recommendations and
   the Rovo column scrolls independently.
8. **Workflows and Overview.** Check the list/detail and chart rows for the same
   stretch problem.
9. **AI grounding.** Ask for KPIs, risks, workflows, scenarios, forecast and an
   executive report. Confirm permission filtering, fictional-data labelling and
   no invented Jira keys. Prepare a task, confirm that no issue exists before the
   explicit confirmation, then create one and verify the link.
10. **Scheduled risks.** Run the trigger twice and confirm the same alert is not
    delivered twice.

---

## Source publication

The sanitized source is published in the public repository
[`halbertonvali036/BusinessHub`](https://github.com/halbertonvali036/BusinessHub)
on the `main` branch. The publication includes the Custom UI frontend, Forge
resolvers and manifest, demo dataset, tests, README and all phase reports.

The publication audit checked the working tree and commit history for provider
token formats, private keys, credential assignments, authenticated URLs,
environment files and personal contact data. No credentials were found. All
fixture addresses use reserved `.example` domains, and the five unpushed Phase 11
commits were rewritten to a GitHub noreply author before publication. Tenant
hostnames and installation identifiers are omitted from this report. No
force-push was used.
