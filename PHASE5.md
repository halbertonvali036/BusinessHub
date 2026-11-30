# Phase 5 — Role management and experience

## Deployment result

Deployed **4.2.0** to the existing **development** environment.
The development installation on
the development Jira site is **Up-to-date** (tenant details omitted). No installation upgrade or new
scope was required. App ID remains
`ari:cloud:ecosystem::app/2eb22fe1-cf48-4070-af97-d3654051a7a7`.
No production deployment or Marketplace publication occurred.

Final checks: **29 tests passed**, plus **one browser integration test**;
frontend build, native-console JavaScript type check and Forge lint passed.
Root production-dependency audit reported zero vulnerabilities. Development
logs for the past 15 minutes returned no entries; hosted-console and live
directory behavior remain manually unverified.

## Agreed UI scope

The existing application uses Custom UI, while this workspace requires UI Kit
for new UI. The user selected **Add UI Kit console** instead of migrating the
existing frontend. This phase therefore adds **BusinessHub roles**, a native
Jira project-page console. Existing BusinessHub Settings and department screens
remain available; their shared backend now enforces assignment eligibility.

Open a Jira project and choose **BusinessHub roles** in its app navigation.
The console manages the installation-wide BusinessHub workspace, not a separate
workspace for each Jira project.

## Features

- Dedicated administrator, HR, Marketing, Finance, Sales, Operations, Employee
  and Viewer dashboard content, statistics, permissions and navigation.
- Administrator-only Jira directory search (display names), member search
  (account IDs), role and department filters, assignment review/confirmation,
  and user permission summaries.
- Active `atlassian` directory accounts only. Inactive, app and customer accounts
  are excluded. Eligibility is rechecked server-side for assignments from both
  the console and the original Settings interface.
- Department assignments are persisted membership metadata. They do not grant
  access or change employee records. BusinessHub roles remain the authorization
  boundary.
- Detailed before/after role and department history, actor, revision and time
  for the most recent 250 changes since Phase 5. Existing audit metadata remains
  available for earlier operations and after detailed-history rotation.
- Own-role changes are blocked. An explicit last-administrator invariant and
  revision conflict handling prevent concurrent cross-demotions from removing
  all administrators.
- Preview as Role supports all eight roles, including Administrator. A visible
  banner and Exit Preview button identify the mode. Writes, workspace navigation
  and Rovo launches are disabled during preview.

## Security and storage

`roles.*` resolvers use trusted Forge account context. Administration methods
recheck current membership and require the actual administrator role.
Unknown input properties and preview flags in mutation requests are rejected.

Preview calls `present()` using an in-memory copy of the administrator's member
record with the selected role. It never persists a role, targets another person,
or supplies an identity to Jira/Rovo. Existing resolvers always reload the actual
stored role. A preview is a read-only view, not a revocation of the administrator's
real permissions in other tabs.

The console receives dashboard summaries rather than raw HR/finance records.
Department-specific mutations retain existing backend checks. Jira requests use
`asUser()` and existing scopes. Rovo continues to use actual membership and the
existing data projection. No new scopes, external services or database tables.

Membership departments and bounded history are additive JSON fields in existing
SQL revisions; missing fields default safely for older installations. History
survives checkpoint compaction, and command idempotency prevents duplicated
assignment events.

## Testing

- `npm test`: existing SQL/workflow/Jira/Rovo regression tests, eight-role
  dashboard and navigation checks, direct administration and departmental
  mutation denial, preview projection/non-mutation, eligibility, history,
  concurrent admin changes and installation isolation.
- UI Kit component interaction tests run actual component logic with mocked
  Atlassian renderer/Bridge: all eight previews disable writes/launches, Exit
  Preview restores admin controls, user search and assignment require review.
- `npm run test:browser`: existing built Custom UI cross-role workflow, Jira and
  Rovo-launch regression with mocked Atlassian transport.
- Existing frontend TypeScript/Vite build, UI Kit JavaScript type check and
  Forge lint.

These tests use local SQLite and mocked directory/Jira/Rovo transports. They do
not prove hosted UI Kit rendering or real Jira directory visibility. The native
console must also be checked in the installed development environment.

## Known limitations

- New UI is in the scoped console, not an in-place redesign of Settings.
- Employee records do not have a trusted Atlassian account linkage. Employee
  and Viewer dashboards intentionally do not expose other people's tasks or
  HR information; their permitted experiences are personal settings and AI
  access with existing projections.
- Directory search requires the caller's Jira **Browse users and groups**
  permission. Active Atlassian accounts are directory-eligible, not a guarantee
  of Jira project access or a product license. Jira maintains those permissions.
- Directory search uses names; existing member filtering uses account IDs.
- Historical role values before Phase 5 cannot be reconstructed from compacted
  SQL snapshots. Older operation metadata is still in the original audit trail.
- Preview is a generic role view; it does not impersonate a particular employee.

## Manual verification

1. Open **BusinessHub roles** from a Jira project's app navigation as a BusinessHub
   administrator. Confirm the dashboard and navigation match the real role.
2. Search an active Atlassian test user. Review and assign a role and department.
   Confirm the new assignment, permission summary and history entry. Refresh the
   original BusinessHub app as that user.
3. Filter members by role and department; search a known account ID. Verify that
   changing a department alone grants no new permissions.
4. Preview each role. Confirm the read-only banner, restricted metrics, disabled
   navigation/Rovo actions and absence of membership editing. Exit Preview and
   verify the real role and stored revision did not change.
5. As each non-admin role, verify its dashboard and attempt direct admin/preview
   calls: they must return FORBIDDEN. Verify private HR and finance data are absent.
6. Check existing workflows, Jira creation/recovery, Rovo analysis, Settings and
   audit pages. Directory access should fail clearly if Browse users is missing.
7. Verify own-role removal is refused. With two administrators, attempt stale or
   concurrent changes; only one same-revision change may succeed.
