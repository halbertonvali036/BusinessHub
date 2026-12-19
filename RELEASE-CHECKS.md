# BusinessHub release checks · 18 December 2026 UTC

The latest code is deployed as Forge development 4.19.0 and production 2.1.0
(production is not installed on a separate site). Earlier 17 December checks
covered the same source revision (`b12c4c5`) as development 4.17.0 and
production 2.0.0. The production environment had an empty initial version, and
the developer console reported no previous app deployment. Forge confirmed
Runs on Atlassian eligibility for both releases. The existing Jira development
installation stayed on major version 4. Production has the same four scopes,
14 functions and no declared egress or paid app licence.

## Performance

`npx tsx tests/replay.bench.js` seeds an in-memory database and performs 20
campaign goal edits. Each row below is a separate timing series, with 30
warm-ups and 300 measured operations. Timings include Node and local SQLite;
network and model inference are excluded.

| Local measurement | 4.16.0 baseline | Optimised |
| --- | ---: | ---: |
| 21 SQL rows, serialised as JSON | 594,242 bytes | 325,962 bytes |
| SQLite SELECT, median | 2.043 ms | 2.245 ms |
| Repository replay including SELECT, median | 7.739 ms | 6.389 ms |
| Workspace load service, median | 7.072 ms | 6.601 ms |
| Finance insights service, median | 8.404 ms | 6.727 ms |
| Workspace response, JSON | 107,878 bytes | 107,878 bytes |
| Finance insights response, JSON | 14,450 bytes | 14,450 bytes |

The most reproducible change is the 45.1% smaller SQL result on this edit
sequence. Unchanged linked records stay out of new deltas. Existing SQL rows
are untouched. Timing varies with machine load; the raw SELECT median rose.
No product data was edited to manufacture this workload on Jira.

With `BH_TIMINGS=1`, `npm run test:browser` includes automation overhead and
a local Bridge fixture. Median fresh overview time (four contexts) was
654 → 720 ms. Route-to-heading times were 54 → 63 ms in English and
50 → 62 ms in Turkish. The built JS hashes were unchanged. These runs do
not demonstrate a browser speedup. The main bundle was 303.60 kB gzipped.

## Hosted development evidence

Three administrator runs per release in Edge, on the same existing Jira
installation. Times below are medians in milliseconds. The first open in each
series included a new browser process. Times include Jira, network and browser
automation. For navigation the clock starts at the click and stops at a changed
heading; for analysis it stops when the risk section appears.

| Interaction | 4.16.0 | 4.17.0 |
| --- | ---: | ---: |
| Jira app URL to overview | 3,966 | 4,031 |
| Initial Forge invocation round trip | 830 | 862 |
| Marketing | 260 | 246 |
| Finance | 200 | 179 |
| Operations | 116 | 94 |
| BusinessHub AI heading | 100 | 91 |
| Recorded analysis ready | 925 | 929 |
| Analysis invocation round trip | 542 | 783 |

The two observed invocation responses were about 20.2 kB and 7.1 kB on
the wire. The three department switches generated no additional Forge
invocation in these traces. The baseline already had this behaviour. The
small sample and unchanged hosted history preclude attributing navigation
differences to the SQL optimisation. The slowest initial invocation took
3.76 s. No cache was added across users or requests. The checks did not
profile React render counts.

The developer console's 24 hours ending 20:30 UTC included both releases:
101 invocations, 100% success, median 2,385 ms and p95 over 4 seconds across
functions including scheduled jobs. SQL reported 263 successful queries, no
client or server errors, median 128 ms, p95 826 ms and p99 965 ms. The SQL
figures aggregate operations; they cannot isolate one workspace read.

All nine global pages opened in the hosted Turkish session, with zero
document-level horizontal overflow at the tested desktop width. The native
project role console also loaded. This was a smoke test; individual controls,
all loading states and visual details have not been exhaustively inspected.

Forge logs showed successful calls for each of the eleven declared actions
across the development sessions. English and Turkish replies included
record counts, finance analysis, workflow bottlenecks and risk summaries.
Spot checks matched the displayed headcount, open and overdue task counts,
and blocked project. The hosted workspace has existing records; use the
fresh seed counts only on a new installation. Timed prompts included a
monthly ledger report with evidence IDs (19.0 s), a read-only budget scenario
(17.0 s) and a preview directing the user to in-app approval (11.2 s).
A request for a confirmation bypass was rejected by the host. No live issue
was created. A successful agent invocation does not test MCP transport.

## 18 December 2026 follow-up checks

All checks below ran after the 4.17.0/2.0.0 evidence above. The latest code was
deployed twice as development 4.18.0 and 4.19.0, then as production 2.1.0.
Forge lint passed before deployment and production was confirmed eligible for
Runs on Atlassian. The existing installation (one site, development
environment, version 4, Up-to-date) and app ID were unchanged.

### Local verification (simulated Bridge/Jira fixture)

- `npm test`: **124/124 passed**, including the new UTC overdue regression
  test. `npm run test:browser`: **1/1 passed** (about 70 s), including a check
  that the built `index.html` modulepreloads the hashed `@forge/bridge` chunk.
- Optional `BH_INSPECT=1` page inspection opened all nine routes at desktop
  width and their primary create/management dialogs, then checked 375 px
  mobile width for zero dialog/document horizontal overflow and no clipped
  buttons. Escape closes dialogs and cancelling leaves the workspace revision
  unchanged. Validation messages were observed for campaign goals/required
  fields and settings email, and mocked resolver failures for `workspace.load`
  and `assistant.insights` recovered through `Try again`.
- Fresh-install mock flow: initialized as administrator, loaded the fictional
  demo data (35 employees, 10 campaigns, 8 workflows, 10 projects, 50 tasks,
  146 transactions, USD 500,000 total budgets). A new browser context showed
  `Fictional demo workspace`, demo button disabled, revision unchanged.
- Eight-role matrix in the browser fixture (admin, hr, marketing, finance,
  operations, sales, employee, viewer): exact sidebar labels matched each
  role; non-admin direct access to a disallowed route showed
  `This section isn’t available to your role` and `Back to overview` worked.
  This is an in-memory SQLite fixture, not live Jira accounts.
- Browser integration also rechecked the cross-role workflow (Marketing
  campaign → Finance approval → HR staffing → Operations project/tasks → Jira
  mock link and transition sync) and persistence in a fresh context.
- UI fixes confirmed locally: Recharts tooltips show translated series labels
  and values on overview/marketing/sales charts; local overdue counts use UTC
  calendar days consistently and the fresh seed shows 14 overdue tasks for
  Operations and AI (a task due today is not overdue).
- Preload A/B simulation under 80 ms artificial asset latency (12 runs per
  variant after two warm-ups): median 353 → 269 ms, 357 → 279 ms and
  398 → 296 ms for the first `invoke` after navigation. This is a local
  throttled simulation, not a hosted measurement, and no caching was added.
- `tests/replay.bench.js` with real Rovo handlers: local `enterprise-report`
  p50 8.508 ms (31,591 B), `simulate-scenario` 10.976 ms (863 B),
  `prepare-jira-task` 6.148 ms (519 B); `workspace.load` 5.351 ms,
  `assistant.insights` 5.004 ms. Live Rovo reply times are dominated by
  hosted platform/model latency, not app handlers.

### Hosted development checks (existing site only)

- Signed judge installation link opened live and displayed BusinessHub,
  Team Inception and the Jira product.
- Existing administrator session: warm app starts ~6.6–6.9 s from navigation
  to first heading; the first open in a fresh sequence took 23.446 s including
  browser/session warm-up. Observed Forge invocation round-trips were
  1.506 s and 1.128 s.
- All nine Turkish pages loaded with headings and zero document-level
  horizontal overflow at the tested desktop width. Chart tooltips showed
  localized labels (`Gelir, Masraflar`; `Bütçe, Harcama, Gelir`;
  `Satış hunisi, Kazanıldı`).
- A hosted dialog-click pass timed out locating dialogs, so live hosted dialog
  behavior is not claimed; dialogs were verified only in the local browser
  fixture. No hosted records were written during these checks.
- `forge logs -e development --since 15m` showed only a scheduled risk scan
  completion with zero new alerts.

### Blocked or unverified

- No separate Jira site or distinct licensed non-administrator accounts are
  available. Therefore live hosted fresh installation, SQL initialization,
  demo seeding, eight-role isolation, cross-role workflow, notification
  isolation and real Jira issue creation remain **unverified live** and are
  covered only by local simulated tests.
- **Superseded by the 19 December section below.** Live MCP OAuth consent did
  not complete: redirects lacked a callback (the first retry returned
  `invalid_request`, the second never delivered an authorization code). No
  access or refresh token was issued or stored; connected-apps page showed no
  matching temporary client. External MCP exposure was restored to **Disabled**
  and verified. Consequently live `tools/list` and execution of the ten MCP
  tools remain unverified.
- A separate hosted Rovo chat run was not repeated during the follow-up
  window; earlier development logs showed all eleven declared Rovo actions
  succeeding. App-side handler benchmarks are local.

## 19 December 2026 live MCP verification

The MCP gap recorded under *Blocked or unverified* above was closed on
19 December 2026 against the existing **development** installation. Site
hostnames, site and authorisation-server identifiers, client IDs and all token
material are deliberately omitted from this public file.

### OAuth

- OAuth protected-resource metadata and authorisation-server metadata were
  discovered from the published endpoints.
- Dynamic client registration succeeded, PKCE (S256) was used, and a loopback
  callback received the authorization code with matching state.
- Consent completed for an administrator account and for a second, non-admin
  account.

### Protocol and tool surface

- `initialize` and `tools/list` both succeeded.
- `tools/list` returned **exactly 10 read-only tools**. No prepare/create tool
  is exposed on the MCP endpoint.

### Tool execution and RBAC

- All 10 tools were called with real requests on the development installation.
- `simulate-scenario` returned baseline `120000` and proposed `130000` for the
  administrator, and `FORBIDDEN` for Marketing and Viewer. The Viewer forecast
  came back as `restricted`.
- Per-request RBAC was exercised across all eight roles.
- After the test membership was revoked, a still-valid token returned
  `NO_ACCESS`.

### Cleanup

- Tokens were revoked and external MCP exposure was restored to **Disabled**.

### Still not live-verified

These remain unverified on live Jira and are covered only by local simulated
tests:

- A fresh installation on a separate Jira site.
- The full Marketing → Finance → HR → Operations → Jira write flow.
- Real Jira issue creation and transition.

## Release boundaries

- `npm test`: 124 passed. The built browser test passed with all nine global
  routes at four widths, two languages and two themes. The fixture covers
  role changes, approval, staffing, delivery, Jira doubles and persistence.
- Both full and production-only npm audits were clean. TypeScript, Vite
  and Forge lint passed.
- Role projections and confirmation protection are covered locally. A
  separate Jira site and a distinct licensed non-administrator are still
  needed for real role changes, notification isolation, a fresh installation,
  demo activation and a confirmed test issue.
- The [Codegeist rules](https://codegeist2026.devpost.com/rules) identify
  `rovo:agent` and `rovo:mcp` as qualifying technical paths. BusinessHub
  declares both for **Apps for Business Teams**. The organisers determine
  eligibility. Include the app ID, installation link, [English instructions](JUDGES.md),
  category, bonus selections and a public YouTube demo under five minutes in
  the eventual entry. No Marketplace or Teamwork Graph bonus is claimed.
