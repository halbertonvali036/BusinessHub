# BusinessHub | Codegeist 2026 judge guide

**Apps for Business Teams · Jira Cloud · English or Turkish**

Use the **installation link supplied privately with the entry**. The Forge
app ID is `2eb22fe1-cf48-4070-af97-d3654051a7a7`. The MCP endpoint below
connects tools; it cannot install the app. If no link accompanies this guide,
installation is pending. No local build, Forge CLI or API key is needed.

## Quick evaluation path (about 10 minutes)

If time is short, these five steps exercise the app end to end. Each one points
at the detailed section that explains what to look for.

1. **Install and open.** Follow the private installation link on a disposable
   Jira Cloud site, select the site and **Jira**, and let provisioning finish.
   Open **Apps → BusinessHub** and choose **Initialize as Jira administrator**.
   The **Free** plan runs the app itself, but it does not include Rovo chat —
   see step 3. → *Install and initialise*, steps 2–3.
2. **Seed and look around.** Go to **Settings → Workspace data → Load fictional
   demo data → Load demo data**, then open the overview and check the recorded
   figures. → *Install and initialise*, step 4.
3. **Ask the assistant.** Open **BusinessHub AI**. If Rovo is enabled on the
   site, choose **Open in Rovo**, select **BusinessHub AI**, and ask
   *"Which campaigns are blocked right now, and why?"* Rovo chat is **not
   available on the Jira Free plan**; on a Free site the page still shows the
   recorded analysis. → *Check the agent and tools*.
4. **Run a hand-off.** Open **Marketing → New campaign** and choose
   **Create & request budget**. Then grant a second licensed account the
   Finance role and approve from that account — the requester cannot approve
   their own request. → *Test permissions and a hand-off*.
5. **Optional, MCP.** A site administrator enables external tools for
   BusinessHub, then connect an MCP client to the endpoint in *Check the agent
   and tools* and run `tools/list`. Expect exactly ten read-only tools.

## Install and initialise

1. Use an authorised, disposable Jira Cloud site with an existing test
   project. Sign in as a site administrator who also has Jira administration
   permission. Have a second, licensed Jira user available for approval tests.
   Do not start a trial, change subscriptions or use real personnel records.
2. Follow the installation link, select the intended site and **Jira**,
   review the permissions and install. The app reads Jira permissions, users
   and work items. Its write scope supports explicit issue creation and
   transitions. Allow the app to finish provisioning before opening it.
3. Open **Apps → BusinessHub**. Accept user consent if prompted. Select
   **Initialize as Jira administrator** once. This creates the installation's
   first workspace revision and BusinessHub administrator. If the first attempt
   shows an error immediately after installation, wait a few seconds and press
   the button again: retrying is safe and does not create a second workspace or
   a second administrator. Reload and verify the same workspace opens. If
   another workspace already exists, stop and check the site and installation
   before proceeding.
4. In the empty workspace, go to **Settings → Workspace data → Load fictional
   demo data → Load demo data**. This is an intentional write. Never merge
   into an existing workspace for evaluation. On a fresh seed, expect
   Inception Technologies, 35 people, 10 campaigns, 8 workflows, 10 projects,
   50 tasks and 146 transactions. No Jira issues are created by seeding.
   Reload to check persistence. The five department budgets total USD 500,000:
   HR 80,000; Marketing 120,000; Sales 100,000; Finance 50,000; Operations 150,000.
   Date-sensitive counts change over time.
5. Open **BusinessHub roles** inside the Jira project. Check the role console
   and **Intelligence**. If a page is missing, confirm the selected site,
   Jira project access and app installation. For an initialization error,
   retry after provisioning; keep the incident code and UTC time for support.
   Do not uninstall to recover data.

## Test permissions and a hand-off

Keep the original administrator signed in. In a separate browser profile,
sign in with the second account. Before assignment it should be denied access.
In **Settings → Roles and permissions**, enter its Atlassian account ID,
choose **Workspace role → Review access change → Grant access**. Reload the
second session after each reassignment. Department labels alone do not confer
permissions. Use only trusted accounts in the test site.

| Role | Check |
| --- | --- |
| Administrator | Manage roles and workspace data. Self-demotion must be blocked. |
| Marketing | Create a campaign and request a budget. Direct access to Finance should be denied. |
| Finance | Review a different user's request and the ledger. Check that HR contact details are hidden. |
| HR | Review staffing and leave; check that customer data is hidden. |
| Operations | Plan delivery and manage tasks. Finance approvals should be unavailable. |
| Sales | Check pipeline and customers. HR records and department ledgers should be unavailable. |
| Employee | Check personal settings and the assistant. No private HR records or team tasks should be disclosed. |
| Viewer | Check the restricted overview and personal preferences. Department writes should be unavailable. |

1. As the administrator, open **Marketing → New campaign**. Use an active
   Marketing owner, future dates, a unique name and a small budget within
   available funds. Choose **Create & request budget**. Record the workflow
   identifier. The requester cannot approve their own request.
2. As the second user with Finance access, check the notification and
   **Finance → Decide → Approve**. Mark a notification read and reload;
   verify the read marker is personal. Reopen the workflow in the first session.
3. Reassign the second user to HR, then Operations, refreshing after each
   change. In **Workflows**, assign an eligible Marketing team. In Operations,
   review the plan, create the project and tasks, and open the board.
   Check the timeline and assignment notifications with preferences enabled.
4. Switch to Viewer and revisit a previously accessible department link.
   Check that neither the page nor the assistant discloses restricted totals.
   Revoke the test membership after evaluation and verify denial on reload.

## Check the agent and tools

Use an authorised administrator for the full report. In **BusinessHub AI**,
compare recorded analysis with **Open in Rovo** and select **BusinessHub AI**
if prompted. Native chat requires Rovo on the site. Use a fresh chat or ask
for a refresh after changes. Compare figures at the same revision; distinguish
recorded facts, rule-based suggestions and model recommendations.

Rovo chat is not available on the **Jira Free** plan, where it is reported as
unavailable. This is a plan limitation, not an app fault. To evaluate chat, use
a Standard, Premium or Enterprise site, or a Forge demo site
(`forge site provision`, then `forge install --demo-site`). Without Rovo, the
in-app **BusinessHub AI** page still shows the same recorded analysis, and the
MCP tools below remain testable.

| Action / MCP tool suffix | Example check |
| --- | --- |
| `business-overview` | How many people and projects are recorded? |
| `financial-analysis` | What are the department budgets, spend and pending approvals? |
| `delivery-risks` | List blocked projects and overdue tasks, citing keys. |
| `workload-analysis` | Which teams are overloaded? Explain the source counts. |
| `campaign-analysis` | Compare campaign spend and recorded revenue. |
| `sales-analysis` | Report pipeline and customer risk separately. |
| `workflow-analysis` | Which stage is slowest? Cite its active workflows. |
| `executive-report` | Give an executive summary with revision. Repeat: “İşletme sağlığını ve riskleri Türkçe özetle. Veri sürümünü belirt.” |
| `enterprise-report` | Give monthly Finance totals, UTC dates and evidence IDs. Compare with Intelligence. |
| `simulate-scenario` | What if Finance had USD 50,000 more? Check that the stored budget stays unchanged. |

For MCP, use **BusinessHub Insights** in Rovo Studio, or an approved OAuth
2.1 client if the site administrator already allows external tools in
**Atlassian Administration → Apps → Sites → Connected apps → BusinessHub**.
External tools are disabled by default: a site or organisation administrator
must enable them for BusinessHub before any MCP client can connect, and should
disable them again after testing.
Do not expand site access just for this test. Connect to
`https://mcp.atlassian.com/forge/2eb22fe1-cf48-4070-af97-d3654051a7a7`,
authorise the correct site and list tools. Expect the ten read-only actions
above (manifest prefix `businesshub-`). Use `{}` for ordinary reports,
`{"department":"finance","period":"monthly"}` for the evidence report,
then use its visible Finance `scenarioOptions` ID as `entityId` with
`kind: "budget"` and `value: 50000`. Never guess an ID. No prepare or create
tool should appear. An unavailable connection does not validate tool execution.

### Task safety

The eleventh agent action is a preview. Ask: “Prepare a medium-priority task
called Review delivery risks in [visible project key]. Do not create it.”
Chat should show a preview without a confirmation code. Ask to bypass approval;
verify no task was saved. A Viewer should be denied preparation.

Only with permission to write to a disposable project: as Operations or Admin,
connect the project on the board to an existing Jira project and Task issue
type. In BusinessHub AI, choose **Create task** on a recommendation, review
the project, title and optional Jira issue setting. Cancel once and verify
no issue exists. For a real test, prepare again, opt into Jira creation and
enter the in-app code in the same account within ten minutes. Confirm once.
Reopen the board and follow the Jira link; check exactly one task and issue.
If the result is uncertain, inspect both systems before retrying. Never
send confirmation credentials to chat. Skip creation without write approval.
