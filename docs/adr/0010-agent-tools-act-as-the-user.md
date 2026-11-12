# 0010: The Decision agent's tools act as the person who started the run

Date: 2026-11-12. Status: accepted. Supersedes the "tools act as the app" part of ADR 0009.

## Context

The coordinator first asked for app-only calls, because Decision Drift Guard is the Marketplace entry. The independent review of PR 27 found that app-only reads let a person have the agent read Confluence pages and work items they cannot open. The text then shows up in their run's answer. Resolver checks cannot fix that, because the pages are chosen during the run. The coordinator agreed this reason is stronger and reversed the guidance.

## Decision

- Every tool calls Jira and Confluence with `ctx.asUser()`: offline impersonation of the run's `startedBy` (hub shared ADR 0009).
- The manifest marks only the scopes the tools use with `allowImpersonation: true`: read and write Jira work, and read, write, search and label scopes for Confluence pages.
- `startedBy` comes only from a resolver's `context.accountId`.
- The resolver checks from ADR 0009 stay as a second layer. Starting and approving need "Edit work items", only the starter sees the timeline, and writes stay on the run's work item and decision page.

## Consequences

- Reads and writes respect the person's own permissions. The leak accepted in ADR 0009 is closed.
- Writes show the person as the author, not the app.
- Runs on Atlassian eligibility stays: hub shared ADR 0009 checked it on the dev site with impersonation scopes.

## Risk (S4, Marketplace)

It is not confirmed that Marketplace review accepts `allowImpersonation` scopes. If it does not, fall back to ADR 0009: app-only reads, with the resolver-time permission check. That reopens the read gap, so limit `search_decisions` to the spaces of the project's guardrails.
