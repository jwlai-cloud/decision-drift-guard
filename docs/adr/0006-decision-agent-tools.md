# 0006. Decision agent tools

Date: 2026-11-12
Status: Accepted

## Context

The Decision agent (hub ADR 0008) needs tools to find and read decisions, and to act on a conflict. The shared runtime is not merged yet, but its tool contract is published (hub `packages/shared/agent/README.md`).

## Decision

- Eight tools in `src/agent/tools.js`, as plain objects in the contract's shape. They move onto the runtime when it is vendored.
  - Read: `search_decisions` (CQL), `get_decision_page`, `list_guardrails`, `get_work_item` (with its last 10 changes).
  - Write: `add_comment`, `create_decision_draft` (an unpublished child page), `assign_work_item` (exception runs only, and only to the decision page owner, #54).
  - Irreversible: `notify_decision_owner` (an @mention, which sends a notification).
- A decision is **superseded** when its page has the label `superseded` or `decision-superseded`. Labels are visible, editable by anyone with page access, and searchable with CQL. We didn't use page properties, which need a macro, or titles, which people rename.
- **No duplicate writes on retry:** before a comment or draft, the tool looks for a Jira issue property on the work item named after the run's idempotency key. If it's there, the tool returns what was written before. If not, it writes and then stores the property. This is check-then-write, so two copies of one step running at the same time could both write. The runtime only re-runs a step after a crash.
- **Only the owner gets notified:** `notify_decision_owner` checks the account against the page's owner (or author) in code, not on the model's word.
- All calls use `asApp()` until the runtime confirms the user's context survives in queue jobs.

## Consequences

- The owner on a decision page is its Confluence owner (`ownerId`), falling back to the author. Teams that track an owner some other way need a new rule.
- Results stay under the runtime's 8 KB limit: page text is cut to 6,000 characters, work item text to 3,500, and `list_guardrails` returns the first 12 guardrails with the total.
