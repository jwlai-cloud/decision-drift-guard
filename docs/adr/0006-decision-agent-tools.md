# 0006. Decision agent tools

Date: 2026-11-12
Status: Accepted

## Context

The Decision agent (hub ADR 0008) needs tools to find and read decisions, and to act on a conflict. The shared runtime is not merged yet, but its tool contract is published (hub `packages/shared/agent/README.md`).

## Decision

- Eight tools in `src/agent/tools.js`, as plain objects in the contract's shape. They move onto the runtime when it is vendored.
  - Read: `search_decisions` (CQL), `get_decision_page`, `list_guardrails`, `get_work_item` (with its last 10 changes).
  - Write: `add_comment`, `create_decision_draft` (an unpublished child page), `assign_work_item`.
  - Irreversible: `notify_decision_owner` (an @mention, which sends a notification).
- A decision is **superseded** when its page has the label `superseded` or `decision-superseded`. Labels are visible, editable by anyone with page access, and searchable with CQL. We didn't use page properties, which need a macro, or titles, which people rename.
- **No duplicate comments on retry:** each comment carries the run's idempotency key as a comment property. A retried call finds it and returns the existing comment.
- **Drafts:** no duplicate check yet. A retry after a crash mid-call can leave a second draft, because drafts are not searchable.
- All calls use `asApp()` until the runtime confirms the user's context survives in queue jobs.

## Consequences

- The owner on a decision page is its Confluence owner (`ownerId`), falling back to the author. Teams that track an owner some other way need a new rule.
- Tool results are cut to about 6,000 characters of page or work item text, under the runtime's 8 KB limit.
