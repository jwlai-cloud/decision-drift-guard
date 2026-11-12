# 0009: The Decision agent acts as the app; people's rights are checked in the resolvers

Date: 2026-11-12. Status: partly superseded by ADR 0010 (tools act as the user again). The resolver checks below stay.

## Context

The agent's tools run in queued steps, where Forge has no user session. Acting as the person who started the run needs impersonation scopes, which this app does not declare: it is the Marketplace entry. Tools therefore call Jira and Confluence as the app. Without other checks, anyone who can see a work item could get the app to write or read beyond their own rights (independent review of PR 27).

## Decision

- Tools use `ctx.asApp()` only. The manifest declares no impersonation.
- Starting a run and approving or rejecting a step need "Edit work items" on that work item. The resolvers check this with the person's own session (`mypermissions`).
- Only the person who started a run may approve its steps (the runtime's default), and only they see its timeline. Others see that a run is open.
- Write tools reject any work item or decision page outside the run's scope: the work item the panel is on, and for the exception flow, the conflicting guardrail's page.
- `startedBy` always comes from the resolver's `context.accountId`.

## Consequences

- An editor of a work item can have the agent read Confluence decision pages they cannot open themselves. Those pages' text can show up in their own timeline. Accepted: decision pages are meant to be widely read, and only the starter sees the timeline.
- Writes show the app as the author in Jira and Confluence. The run's trace keeps who approved each write.
