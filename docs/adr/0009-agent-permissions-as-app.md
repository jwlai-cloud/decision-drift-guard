# 0009: The Decision agent acts as the app; people's rights are checked in the resolvers

Date: 2026-11-12. Status: accepted.

## Context

The agent's tools run in queued steps, where Forge has no user session. Acting as the person who started the run needs impersonation scopes, which this app does not declare: it is the Marketplace entry. Tools therefore call Jira and Confluence as the app. Without other checks, anyone who can see a work item could get the app to write or read beyond their own rights (independent review of PR 27).

## Decision

- Tools use `ctx.asApp()` only. The manifest declares no impersonation.
- Starting a run and approving or rejecting a step need "Edit work items" on that work item. The resolvers check this with the person's own session (`mypermissions`).
- Only the person who started a run may approve its steps (the runtime's default), and only they see its timeline. Others see that a run is open.
- Write tools reject any work item or decision page outside the run's scope: the work item the panel is on, and for the exception flow, the conflicting guardrail's page.
- `startedBy` always comes from the resolver's `context.accountId`.
- **Page allowlist.** When a run starts, the resolver searches Confluence with the person's own session (plain `asUser()`, no impersonation). It covers pages with a decision label (`adr`, `decision`, `decision-record`, `superseded`, `decision-superseded`) and all pages in the spaces of the project's guardrail pages. The page IDs it finds are stored on the run as `allowedPages`, up to 500. `search_decisions` drops results outside the list, and `get_decision_page` refuses them. A real run without a list gets no pages. The exception flow refuses to start if the person cannot open the conflicting decision page.

## Consequences

- No one can get the agent to read a Confluence page they cannot open themselves.
- Limits: the list is fixed when the run starts. Only the first 500 pages count. A decision page outside the guardrail spaces with no decision label is not searched.
- Work item reads are not limited: the run reads only its own work item, which the person can already edit.
- Writes show the app as the author in Jira and Confluence. The run's trace keeps who approved each write.
