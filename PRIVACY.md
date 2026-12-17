# BusinessHub privacy policy for Codegeist evaluation

Team Inception provides BusinessHub for evaluation on Jira Cloud. Use a
dedicated test site and fictional business records. Do not enter confidential
customer information, real HR case details, passwords or API keys.

## What the app processes

- Atlassian account IDs, app roles, department assignments, profile and display
  preferences, notification read markers and role history support access
  control and personal settings. Jira directory queries may return account
  names and avatars for selection.
- Workspace records can include names, contact details, leave requests,
  staffing, sales and financial records, notes, tasks, comments and links to
  Jira projects and issues. The optional demo records are fictional.
- The app uses revisions, timestamps, actor and record identifiers, request
  fingerprints, account-based usage counters and short-lived task proposals
  to support audit, conflict prevention, rate limits and confirmation.
  Forge diagnostics can include action names, validation field names, outcome
  codes, incident identifiers and platform invocation metadata.

## Where information goes

Workspace data is held in Atlassian Forge SQL, separately for each installation.
BusinessHub checks the signed-in user's role before returning records. Workspace
administrators have broad access. Jira operations use the invoking user's Jira
permissions; linked issues are also subject to Jira's own visibility rules.

BusinessHub declares no external egress or third-party analytics service.
When you use Rovo, Atlassian processes prompts and authorised action results.
If the site permits external MCP connections and a user authorises a client,
that client can receive role-filtered tool results. Review the client's privacy
and retention terms before connecting. The app does not need external MCP
access for ordinary workspace use.

## Retention and requests

Workspace records persist across sessions. Removing a member removes their
current access, preferences and read markers. Audit entries, role history and
references in shared records can remain. Scheduled maintenance compacts older
revision payloads and cleans up expired proposals. A confirmation expires
after ten minutes; expiry does not mean immediate physical deletion. Jira
issues, Rovo conversations and external client copies are managed separately.
Atlassian's [Forge storage retention rules](https://developer.atlassian.com/platform/forge/storage-reference/)
apply after uninstall.

For access, correction, removal or privacy concerns, contact the Jira site
administrator first so they can verify your identity and identify the affected
installation. To reach Team Inception, use
[BusinessHub support](https://github.com/halbertonvali036/BusinessHub/issues)
to request private follow-up. **GitHub issues are public.** Do not include
personal information, site names, screenshots of records or credentials.
