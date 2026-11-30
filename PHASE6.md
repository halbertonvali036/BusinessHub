# Phase 6 — Premium product experience

## Deployment result

Deployed **4.4.0** to the existing **development** environment.

- The development Jira installation remains **Up-to-date**.
  Tenant details are omitted from this public report.
- App ID is unchanged:
  `ari:cloud:ecosystem::app/2eb22fe1-cf48-4070-af97-d3654051a7a7`.
- No new scopes, no installation upgrade, no production deployment and no
  Marketplace publication.
- `forge lint` reported **no issues** and development logs for the last
  10 minutes were empty after deployment.

Final checks: **29/29 backend tests**, **1/1 browser integration test**
(expanded with responsive and theme assertions), frontend TypeScript/Vite
build, and zero production-dependency vulnerabilities in both root and Custom
UI projects.

## Design direction

BusinessHub now has one recognisable enterprise-SaaS identity rather than a
generic dashboard skin:

- Deep navy navigation rail, indigo actions, cool neutral canvas.
- Locally bundled **Inter Variable** (no remote font request inside the Forge
  iframe).
- An original **hub mark**: four department nodes feeding a central hub, drawn
  as inline SVG and reused in the sidebar, splash screen, footer and favicon.
- Restrained depth: 1px borders, low-spread shadows, a single hairline accent
  per KPI card. No oversized hero cards and no decorative gradient walls.
- Light, dark and system themes with a dark rail in both modes so the product
  keeps a consistent silhouette.
- Motion is limited to a 260 ms page rise, a short card stagger, shimmer
  skeletons and hover/focus transitions. `prefers-reduced-motion` disables it.

## Design system

Rebuilt and extended in `src/index.css`, `tailwind.config.js` and
`src/components/ui`:

- Semantic CSS-variable tokens for canvas, surface, raised, sunken, ink, muted,
  line, brand, success, warning, danger, info and sidebar, with alpha support.
- Original `BrandMark` / `BrandName` components.
- Refined `Button`/`IconButton`, `Badge`/`StatusBadge`, `Card`/`CardHeader`,
  `PageHeader`, `EmptyState`, `Input`, `Modal`, `Tabs`, `ProgressBar` and
  `DataTable` styling.
- New `Sparkline` (dependency-free SVG trend) and `Tooltip` (hover and
  focus-visible) components.
- `StatCard` now supports a trend series, delta chip and compact footer, and is
  used consistently across Overview, Workflows, AI and every department page.
- `Skeleton`/`TableSkeleton`/`CardsSkeleton` provide shared loading states.
- Recharts tooltips, axes, grids and legends follow the active theme through
  `useChartTheme`.

## Application shell

`AppShell`, `Sidebar`, `Topbar` and `CommandPalette` were rebuilt:

- Collapsible desktop rail with tooltips when collapsed and an icon-only mode.
  The preference is remembered for the tab in `sessionStorage`; workspace data
  is never written to browser storage.
- Mobile drawer with backdrop, Escape handling and automatic close on
  navigation.
- Sticky top bar with breadcrumbs, search entry point, data-source indicator,
  theme control, notification centre and profile/role menu.
- Global search/command palette on `Ctrl/Cmd+K`, route-aware results and
  keyboard navigation.
- Notification centre reads real in-app notifications, supports mark-one and
  mark-all read, and navigates only to routes the role may open.
- Page transitions and a skip-to-content link; every icon-only control has an
  accessible label.

## Pages

- **Overview** — role-aware KPI set (never zero-filled for restricted data),
  pending-approval banner, revenue/expense chart with 6/12-month range,
  department budget utilisation, pipeline and customer health, headcount and
  leave decisions, campaign budget vs spend, delivery board and live risk rows,
  workflow in focus, activity timeline, deadlines, rule-based business signals,
  and a personal access/theme experience for Employee and Viewer roles.
- **Workflows** — process explainer, live counts, search/filter tabs, workflow
  list and detail. The detail now leads with the signature timeline and then
  exposes only the action the next department owns.
- **Marketing** — campaign KPIs, budget/spend/revenue chart, campaign table,
  calendar, edit/pause/complete/delete flows and linked workflow status.
- **Finance** — approval queue, decision history, ledger, department envelopes,
  organisation summary, expense request and one-time posting confirmation.
- **People & Culture** — directory, employee profile/edit, vacancies,
  candidates, leave decisions and recruitment removal, all with validation and
  confirmations.
- **Sales & CRM** — pipeline KPIs, stage chart, leads, deals, customer health
  and record CRUD.
- **Operations** — projects, task board, Jira connect/issue/transition/sync
  controls, filters and empty states.
- **Settings** — profile, organisation, appearance, notifications, departments,
  integrations, workspace data, admin role console link and the existing
  Preview as Role flow.
- **BusinessHub AI** — real recorded analysis and real Rovo launcher only;
  Rovo availability is detected at runtime, suggestions map to analysis focus,
  errors have retry controls, and the two-phase task proposal requires a
  confirmation code.

## Signature workflow timeline

`WorkflowTimeline` derives its stages from persisted records rather than a
decorative status:

**Marketing → Finance → HR → Operations → Jira delivery**

Each stage shows its state (complete, in progress, waiting, blocked), owner,
recorded detail, date, and a blocker when one exists. The detail view adds
approval owners and the permitted Finance/HR/Operations action; the Overview
uses a compact rail for the workflow in focus. Rejected budgets show Finance as
the failed stage; completed workflows mark all five stages complete.

## Responsive and accessibility results

The browser integration test now checks:

- **375, 768, 1440 and 1920 px** viewports inside the simulated Jira iframe.
- All nine routes at every width.
- Horizontal overflow `<= 1px` in **both light and dark** themes.
- No page errors during the cross-role Marketing → Finance → HR → Operations →
  Jira flow, Rovo launch, or the route sweep.

Also implemented: semantic landmarks and headings, visible focus rings, skip
link, labelled icon buttons, `aria-current`, `aria-pressed`, `aria-selected`,
`aria-sort`, progressbar values, alert/live regions, keyboard-operable rows and
tabs, contrast-checked status tones, and reduced-motion support.

## Performance

- The dashboard no longer mounts a chart per KPI; sparklines are lightweight
  inline SVG.
- Memoised selectors keep Overview recomputation tied to workspace changes.
- Production assets: `877.8 kB` JS (`245.9 kB` gzip) plus `55.5 kB` CSS
  (`10.5 kB` gzip) and locally hosted font subsets. The build intentionally
  keeps one application bundle to avoid a request waterfall inside the Forge
  iframe; this remains the main optimisation trade-off.
- No new runtime dependencies beyond the bundled font. Recharts, lucide-react
  and React versions are unchanged.

## Preserved functionality and security

- Forge SQL schema, migrations, RBAC projections, audit trail, idempotency and
  revision handling are unchanged.
- Role management console (`src/console/index.jsx`) and Preview as Role are
  untouched and still covered by the existing component tests.
- Employee/Viewer projections still omit people, customer and finance data;
  dashboards render only authorized figures.
- The only AI write path remains two-phase task creation with a server-issued
  confirmation code and audit entry.
- Jira requests remain `asUser()` scoped; Rovo actions and the agent definition
  are unchanged.
- Stored database records and the installation were not replaced or reseeded.
- No external paid service was added.

## Verification

| Check | Result |
| --- | --- |
| `npm test` | 29/29 passing |
| `npm run test:browser` | 1/1 passing, now with 4-width × 9-route × 2-theme overflow assertions |
| Custom UI `npm run build` | TypeScript clean, Vite built |
| `forge lint -e development` | No issues |
| Root `npm audit --omit=dev` | 0 vulnerabilities |
| Custom UI `npm audit --omit=dev` | 0 vulnerabilities |
| Deployment | 4.4.0 to development |
| Installation | Development installation, Up-to-date |
| Development logs | Empty after deploy |

## Limitations and manual verification

- Hosted visual rendering in the real Jira iframe could not be inspected from
  this environment. The automated browser harness uses mocked Bridge/Jira/Rovo
  transports. Please open the development app at 375/768/1440/1920 px in both
  themes on the site for a final visual check.
- Rovo chat availability remains a site configuration property. The page shows
  a real enabled/unavailable state; opening the agent requires Rovo activation.
- The scoped UI Kit role console is unchanged by this phase and still needs
  hosted verification of directory search and native rendering.
- Forge SQL migrations and hosted data remain unverified in this environment;
  local SQLite regression coverage is complete.
- Sidebar collapse persistence is per tab (`sessionStorage`); this is deliberate
  so the app continues to avoid durable browser storage of workspace state.

### Suggested manual pass

1. Sign in as an administrator and open **BusinessHub** from Jira.
2. Check Overview KPI counts against Finance/Marketing/Operations, then switch
   light/dark and collapse the sidebar.
3. Open **Cross-Dept Workflows**, select the newest workflow and read the five
   timeline stages; confirm only the owning department sees its action.
4. Open **BusinessHub AI**, switch focus tabs, open Rovo, and run the task
   proposal through preview → code → created.
5. Repeat the route sweep as Employee and Viewer to confirm restricted sections
   are absent or blocked.
6. Open a Jira project → **BusinessHub roles** and confirm the native console
   still loads and Preview as Role remains read-only.
