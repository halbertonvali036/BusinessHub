# Phase 10 — Multilingual workspace and final development release

## Release summary

BusinessHub now saves an English or Turkish language preference per account.
The setting is shared by the Jira global page and the BusinessHub roles project
page, including its native Intelligence tab. Phase 10 also adds scheduled
in-app risk alerts, extends the fictional Finance ledger, and removes
demo-specific claims from the live Overview insight rules.

Forge deployed **4.9.0** on December 5, 2026 to the existing Jira
**development** installation. `forge install list` reported the existing
major-version 4 installation as **Up-to-date**. Forge accepted both hosted
resources and registered the scheduled triggers. It reported the deployed
version as eligible for **Runs on Atlassian**.

The release retains the existing SQL database, role model, Jira scopes and
read-only MCP tools. The demo seed is opt-in and will not replace existing
business records. No production deployment or Marketplace publication was
performed.

### Internationalization

- English is the default; use **EN / TR** in the topbar, **Settings → Language**,
  or the language selector in the native project console. The next workspace
  load or new session reads the saved account preference. Custom UI also sets
  the document language for assistive technology.
- The shared catalogue under `static/hello-world/src/i18n/` covers navigation,
  the nine routes, shared controls, validation and common resolver errors,
  system notifications, workflow UI and new system-generated workflow notes,
  recorded AI analysis, executive report sections, and the role and
  Intelligence console UI. It has **1,800 distinct entries** at this release
  snapshot, including **154 resolver-message entries**. A test checks literal
  translation lookups and catalogue interpolation placeholders.
- Dates, numbers and money use `en-US` or `tr-TR` formatting where presented
  by BusinessHub. Date-only deadlines retain the same calendar day. USD
  amounts remain USD. User-authored records, names, notes, issue keys and
  identifiers keep their original values.
- The documented `rovo.open({ prompt })` interface carries an explicit English
  or Turkish response instruction. When opened directly in Jira, the agent
  follows the user's message language. The deterministic BusinessHub AI
  executive report uses the workspace language; the Rovo and MCP machine
  contracts retain their original structure and evidence.
- Catalogue coverage is not a promise that every possible hosted string is
  translated. Browser/Jira controls follow the host locale. Archived notes
  whose authorship is unknown, machine-readable JSON, and some previously
  recorded evidence or external status labels can remain in source language.
  Unknown UI strings fall back
  to their English source text.

### Monitoring and demo

- Forge runs an hourly scan using its [scheduled trigger module][scheduled].
  Eight deterministic rules check budget approval age and utilisation,
  overdue work, blocked projects, stagnant workflows, leave age, exhausted
  active-campaign budgets, and deals past their forecast close date.
- Each alert carries a department and a count. The workspace projection
  exposes it only to administrators and that department role, respecting
  notification preferences. A bounded ledger stored in the same SQL
  revision as the alert prevents repeat delivery for the same rule within a
  fixed seven-day UTC window, even after the feed rolls over. Read markers
  stay personal; the scan does not send email or create Jira issues.
- The fictional workspace spans all five departments, hiring and leave,
  marketing campaigns, finance, CRM, delivery and workflow hand-offs.
  New seeds include 72 posted ledger rows covering 12 complete prior calendar
  months. This supplies meaningful chart history and forecast inputs; the
  forecast still suppresses projections when its validation fails. An
  installation with existing records is neither reseeded nor backfilled.
- The Overview now derives insight details from visible data rather than
  inserting fictional company or campaign names. The AI page ignores late
  responses from superseded analysis requests and retains the question if
  launching Rovo fails.

## Verification

| Check | Result and boundary |
| --- | --- |
| Root automated suite | **99/99** passed: all 93 existing tests, including the 50 intelligence evaluations, plus six Phase 10 cases. Uses local SQLite and test doubles for Forge/Jira. |
| Built frontend browser regression | **1/1** passed in Edge with a mocked Forge Bridge. Exercises Marketing → Finance → HR → Operations → Jira, confirms shared reload and role restrictions, and checks English and Turkish headings and horizontal overflow for all nine pages in light and dark at 375, 768, 1440 and 1920 px. Also checks persistence from a fresh browser context and the Turkish Rovo launch prompt. |
| Frontend TypeScript and Vite | Passed. Main bundle: about 1,030 kB uncompressed, 293 kB gzip. |
| Forge lint | Passed with no issues. |
| Dependency and source audit | `npm audit` reports zero known vulnerabilities in both npm projects. Tracked history and the Phase 10 working tree had no matches for the checked private-key and common provider-token patterns. Builds and dependencies remain Git-ignored. |
| GitHub | Public `halbertonvali036/BusinessHub`, default branch `main`. The audited Phase 10 release is committed locally; GitHub `main` does not yet contain it. |
| Hosted Jira and Forge SQL | Forge CLI confirmed the development installation. The post-deployment Forge log query returned no entries at verification time; SQL maintenance and risk scan execution are still unverified on the tenant. An unauthenticated Jira identity request returned `401`. |
| Hosted Rovo, MCP and UI Kit | Manifest, tool inventory, native interaction, evidence and Jira confirmation tested locally. An unauthenticated request to the documented MCP URL returned `404`; it does not verify OAuth, site enablement or tool execution. A signed-in session is required for the hosted checks below. |

## Teamwork Graph and Codegeist

Atlassian's [Teamwork Graph API][graph-api] is in Preview. Curated queries are
available to the authenticated user with granular object scopes. The
[connector path][graph-connector] ingests supported object types and needs
organization-admin configuration, source permission replication and deletion
propagation to safely expose private records. The existing Jira integration
already handles BusinessHub delivery links under caller permissions. A
separate graph data path with new privileges and unverified field mappings
would not improve this release enough to justify adding it.

For [Codegeist 2026][rules], the intended category is **Apps for Business
Teams**. The manifest implements the technical criteria for **Best Agents**
(`rovo:agent`) and **Best app with Atlassian MCP** (`rovo:mcp`); capture hosted
evidence before claiming either was demonstrated. The submission does not
currently support the Teamwork Graph or Marketplace bonus. Event eligibility
and award decisions rest with the organizers. Devpost requires judge access,
installation instructions, and a public video under five minutes. The standard
[Forge sharing link][distribution] requires a production release and enabling
sharing in Developer Console; judge distribution remains outside this
development-only deployment. Submission closes December 22, 2026 at noon
Pacific.

## Hosted manual smoke test

Run against the existing development site. Keep the site's URL and any
installation identifier out of the public repository.

1. **Installation and SQL:** From the app root, run `forge install list`. Open
   **Jira → Apps → BusinessHub** with an existing BusinessHub administrator.
   Verify known records and the latest audit revision are still visible.
   Run `forge logs -e development --since 2h -n 40` and look for
   `BusinessHub SQL maintenance completed.` and
   `BusinessHub scheduled risk scan completed (…)`. Forge starts recreated
   schedules after deployment; check after a scheduled invocation. On a
   completely empty development workspace only, use **Settings → Workspace
   data → Load fictional demo data**. Skip this on the existing populated site.
2. **Language and layout:** In the topbar select **TR**. Visit Overview,
   Workflows, People & Culture, Marketing, Sales & CRM, Finance, Operations,
   BusinessHub AI and Settings. Toggle the theme, narrow the browser to phone
   width, and open the notification bell and a form. Check headings, keyboard
   focus, filters, chart labels, dates and USD formatting. Reopen BusinessHub
   in a fresh session under the same user and verify Turkish persists.
   Use **Ayarlar → Dil → English** to return to English.
3. **Native console:** Open a Jira project and select **BusinessHub roles** in
   the project navigation. Switch to Turkish and open **İş analitiği**.
   Refresh the report, compare two read-only scenarios, and inspect the
   evidence revision. Return to the global page and check the same account
   language. Repeat with a viewer to verify restricted Finance data and
   task-creation controls remain unavailable.
4. **Risk alerts and workflow:** On the fictional workspace, leave a delivery
   task overdue and a budget approval pending for at least 48 hours. After
   the scheduled run, open the bell as Operations and Finance separately.
   Verify that each sees only its department's new alerts, then verify a
   viewer sees neither. Mark an alert read, reopen the session, and check
   that the next run in the same weekly window does not create a duplicate.
   Turn off **Settings → Notifications → Proactive risk alerts** and verify
   the alerts are hidden. Use a separate fictional campaign to exercise
   Marketing submission → Finance approval (a different user) → HR
   staffing → Operations delivery and watch the recorded hand-offs.
5. **Hosted Rovo:** On a site with Rovo enabled, open **BusinessHub AI** and
   ask for the business health summary in English, then in Turkish. Compare
   cited revision, evidence IDs, amounts and dates with the in-app report.
   Ask for private finance figures with a viewer, and check that access is
   denied. Ask Rovo to create a task; it should offer a preview or direct
   you to the app and make no write.
6. **Confirmed Jira write:** Sign in as Operations or an administrator with
   Jira Create Issues permission on a disposable development project.
   In **Operations**, connect an existing Jira project to a BusinessHub
   project and choose a standard issue type. In **BusinessHub AI**, prepare
   one task with Jira creation enabled. Confirm that dismissing the
   preview changes nothing. Prepare again, type the displayed code, confirm
   once, and check the returned Jira key and the `AI_CREATE_TASK` audit
   operation. If Jira's result is uncertain, use **Find created issue** rather
   than creating another issue. Confirm one linked issue exists.
7. **MCP:** In **Rovo Studio**, create or edit an agent, choose **Tools → Add
   tools → Connected apps → BusinessHub**, and add the enterprise report.
   Invoke it and compare the resulting evidence to the current BusinessHub
   report. For an external client only, have a site or organization admin
   enable the tool in **Atlassian Administration → Apps → Sites → Connected
   apps → BusinessHub**, then configure
   `https://mcp.atlassian.com/forge/2eb22fe1-cf48-4070-af97-d3654051a7a7`.
   Complete OAuth for that site, list tools, and invoke a read-only report.
   Confirm that confirmation and write tools are absent.

[scheduled]: https://developer.atlassian.com/platform/forge/manifest-reference/modules/scheduled-trigger/
[graph-api]: https://developer.atlassian.com/platform/teamwork-graph/call-the-teamwork-graph-api/
[graph-connector]: https://developer.atlassian.com/platform/teamwork-graph/connector-requirements-and-best-practices/
[rules]: https://codegeist2026.devpost.com/rules
[distribution]: https://developer.atlassian.com/platform/forge/distribute-your-apps/#start-sharing-your-app
