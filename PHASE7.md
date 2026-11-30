# Phase 7 — Security, performance and final audit

## Deployment result

Deployed **4.5.0** to the existing **development** environment.

- The development Jira installation is **Up-to-date**.
  Tenant details are omitted from this public report.
- App ID is unchanged:
  `ari:cloud:ecosystem::app/2eb22fe1-cf48-4070-af97-d3654051a7a7`.
- No new scopes, no installation upgrade, no production deployment, no database
  reset and no Marketplace publication.
- `forge lint` reported **no issues** before and during deployment. Development
  logs contained no error lines before or after deployment (there were also no
  hosted invocations to observe in that window).

## Findings and fixes

The audit was read-first across every backend module, the Custom UI pages and
services, the resolver wrappers, the Rovo action layer and the UI Kit console.
No exploitable SQL injection, stored XSS, cross-installation read, resolver
authorization bypass or role-preview write bypass was found. The following
issues were found and fixed.

| # | Finding | Impact | Fix |
| --- | --- | --- | --- |
| 1 | `identity()` used an account-type denylist that omitted `app` | Defence-in-depth gap: an app/system identity carrying a plausible account ID was not explicitly refused | `app` added to the refused account types; regression test covers anonymous, customer, unlicensed, app and missing identity |
| 2 | A workspace already above the 600 kB write cap could never shrink | Once over the limit, even deletes were rejected, leaving the installation unable to recover | `repository.commit` now allows an over-capacity write only when the new aggregate is strictly smaller than the stored one; growth remains rejected. Covered by an over-limit delete-recovery test |
| 3 | The AI confirmation field used the real code as its placeholder | The deliberate "type the code back" confirmation could be satisfied by copying a pre-filled hint | Placeholder replaced with neutral text; the code is still shown once for the user to read |
| 4 | A failed post-create refresh was reported as a failed task creation | Users could believe a task was not created after it had been committed | Creation success is committed to UI state first; a later refresh failure shows an informational toast instead |
| 5 | Several UI/comments claimed local/demo behaviour that no longer exists | Misleading product behaviour ("no request leaves your browser", "demo data stored locally", "local rules only", "Phase 2") | Corrected in `CreateCampaignModal`, `EmployeeProfileModal`, `ErrorBoundary`, Settings integrations, `forge.ts`, `insights.ts`, `format.ts`, `repository.ts`, `LeaveRequestModal` and seed copy |
| 6 | `hooks/useMediaQuery.ts` was unused | Dead code in the source tree | Removed |

An additional non-functional improvement: a retried idempotent request now
performs **one** state read instead of two by looking up the request key before
loading the workspace.

## Controls verified as already correct

- **RBAC for all eight roles** is enforced in `present()` and again in
  `service.mutate`; role projection removes people, finance, sales, workflow,
  project and task data per role. Employee/Viewer receive only overview,
  settings and AI navigation.
- **Installation isolation** is inherent to per-installation Forge SQL; tests
  run two independent databases and confirm tokens, members and data do not
  cross.
- **Validation** uses strict Zod schemas, rejects unknown envelope/command
  fields, bounds payloads to 32 KiB, and validates money to exact cents, dates,
  IDs, enums and array sizes.
- **SQL** is parameterized throughout; the only interpolated value is the
  constant replay interval. Request fingerprints and revision primary keys give
  idempotency and optimistic concurrency.
- **Privilege escalation** is blocked: self-role changes are refused, the last
  administrator cannot be removed, role/department changes are admin-only, and
  organization settings are admin-only while personal preferences remain self
  service.
- **Role preview** is an in-memory projection; it never writes a membership and
  cannot call `roles.save`, Jira or Rovo. The UI Kit console disables those
  controls while previewing.
- **Rovo prompt injection**: identity comes only from trusted function context;
  payload account IDs and payload `context` are ignored; action keys are fixed
  per function; chat cannot call `create-jira-task`; record text is data, not
  instructions.
- **Jira**: every request is `asUser()`, project permissions are checked,
  creation is reserved with a marker before POST, duplicate issues are blocked,
  ambiguous creation is recovered by marker or acknowledged ID, and only
  definitive 4xx rejections permit a new attempt. Jira IDs/keys are removed from
  ordinary role snapshots.
- **Financial calculations** are done in integer cents; approvals reserve
  budget exactly once; posting is one-time; concurrent decisions are settled by
  the revision check.
- **Storage and replay limits**: a full state is at most 600 kB, deltas over
  96 kB become checkpoints, and `load` starts at the newest checkpoint, so the
  worst-case response stays under Forge SQL's 4 MiB cap.

## Performance measurements

Measured locally against the same in-process SQLite adapter used by the test
suite, with the fictional seed loaded (18 employees, 10 campaigns, 18 tasks,
5 notifications). These are code-path measurements, not hosted Forge SQL
latency.

| Operation | n | Mean | p50 | p95 |
| --- | ---: | ---: | ---: | ---: |
| `service.load` (admin, seeded) | 200 | 0.33 ms | 0.29 ms | 0.56 ms |
| `service.mutate` (`RENAME_DEPARTMENT`) | 100 | 1.61 ms | 1.44 ms | 2.58 ms |
| `service.load` after 100 writes | 100 | 0.35 ms | 0.31 ms | 0.61 ms |
| `service.audit` page | 100 | 0.39 ms | 0.35 ms | 0.67 ms |

- Seeded workspace projection: ~43 kB; stored revisions: ~44 kB across two
  rows; the seeded checkpoint is ~2.4 kB and the demo delta ~42 kB.
- Production frontend: **878.1 kB JS (246.0 kB gzip)**, 55.5 kB CSS
  (10.5 kB gzip), locally bundled Inter subsets. The deliberate single bundle
  from Phase 6 is retained because it avoids a request waterfall inside the Jira
  iframe and keeps the browser fixture's bridge-chunk substitution stable.
  Recharts and React remain the dominant weights; tree-shaking already excludes
  the unused seed dataset from the frontend.
- Idempotent retries now use one state read instead of two.

## Test results

| Check | Result |
| --- | --- |
| `npm test` | **33/33 passing** (29 existing + 4 new Phase 7 tests) |
| `npm run test:browser` | **1/1 passing**: cross-role Marketing → Finance → HR → Operations → Jira flow, Rovo launch, 4 widths × 9 routes × 2 themes, no page errors |
| Custom UI `npm run build` | TypeScript clean, Vite built |
| `forge lint` | No issues |
| Root `npm audit --omit=dev` | 0 vulnerabilities |
| Custom UI `npm audit --omit=dev` | 0 vulnerabilities |
| Deployment | 4.5.0 to development |
| Installation | Development installation, Up-to-date |

New automated coverage in `tests/security.test.js`:

- licensed-human identity only (including `app`, customer, anonymous and
  unlicensed refusal);
- over-capacity recovery: growth refused, deletion accepted, checkpoint
  persisted and reloaded;
- admin-only organization settings, personal-preference success, and refusal to
  mark another department's notification;
- per-account idempotency keys, replay without duplicate records, misuse of a
  request ID for a different command, and the same request ID used by another
  role.

## What remains unverified / blockers

Live hosted behaviour cannot be exercised from this environment. The automated
browser test uses a substituted Bridge/Jira/Rovo transport and local SQLite, so
it verifies application code, not Atlassian-hosted rendering or storage.

Manual checks still required on the development Jira site:

1. Open the BusinessHub global page as an administrator, then as Employee and
   Viewer; confirm the hosted UI Kit/Custom UI rendering, light/dark themes and
   375/768/1440/1920 px layouts.
2. Confirm the Forge SQL migration hook ran on the deployed version and that
   existing workspace records are intact.
3. Open a Jira project → **BusinessHub roles**; verify native console loading,
   directory search, Preview as Role read-only behaviour and a real role save.
4. Activate/verify Rovo on the site, then exercise one read action, one prepared
   task and one confirmed task (including the audit entry).
5. Spot-check prompt injection with instruction-like text in a task/campaign
   record and confirm Rovo treats it as data.
6. If a staging dataset can exceed 600 kB, repeat the delete-recovery path
   against hosted Forge SQL; only the local SQLite equivalent was tested.

The 878 kB single-bundle trade-off remains: page-level code splitting was
evaluated but not applied because it would add a request waterfall inside the
iframe and risks the bridge-chunk substitution used by the end-to-end fixture.
No unresolved functional blocker was found in the audited code.

## Files changed in Phase 7

- `src/backend/access.js` — identity account-type hardening.
- `src/backend/repository.js` — over-capacity shrink recovery.
- `src/backend/service.js` — replay read optimization.
- `static/hello-world/src/pages/AiPage.tsx` — confirmation input and post-create
  error handling.
- `static/hello-world/src/pages/SettingsPage.tsx` — accurate Rovo integration
  wording.
- `static/hello-world/src/components/workflow/CreateCampaignModal.tsx`,
  `components/hr/EmployeeProfileModal.tsx`,
  `components/layout/ErrorBoundary.tsx` — accurate user-facing copy.
- `static/hello-world/src/services/{forge,insights,repository}.ts`,
  `utils/format.ts`, `components/hr/LeaveRequestModal.tsx`,
  `data/mockData.ts` — stale comments and seed copy.
- `static/hello-world/src/hooks/useMediaQuery.ts` — removed (unused).
- `tests/security.test.js` — new Phase 7 regression and security tests.
