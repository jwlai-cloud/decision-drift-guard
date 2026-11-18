# 0011: Review guardrails when their decision page changes

Date: 2026-11-18. Status: accepted.

## Context

Issue #5: when a decision page is edited, its guardrails may no longer match it. An agent should re-evaluate them and propose keep, edit or retire for the lead to approve (shared ADR 0008: AI investigates and proposes, rules decide, people approve, every step logged). Most page edits don't touch a guardrail's quote, and a model call on every edit would waste the daily budget.

## Decision

- A Confluence trigger (`avi:confluence:updated:page`) runs on every page edit. Code decides first:
  - No active guardrails on the page: stop, with no storage write and no model call.
  - A guardrail whose quote is still on the page word for word: unchanged, nothing to do. If it was marked "needs review" (for example, an edit was undone), the mark is cleared.
  - Otherwise the guardrail is marked "needs review", and one review agent run starts for the page. If a review is still open, the edit waits for it.
- The review agent (`src/review/`) has its own queue and tools, scoped to the run's page, guardrails and projects:
  - `read_page`
  - `list_review_guardrails`
  - `count_open_work`: a count only, because page viewers may not have Jira access.
  - `propose_guardrail_change`: a write tool that waits for approval. An edit must quote the current page word for word.
- A new page action, "Review guardrails", shows the marked guardrails and the run's timeline with Approve and Reject. Approving needs edit rights on the page, checked with the person's own session. The run has no starter (it comes from a trigger), so the runtime's `canApprove` only requires a signed-in person, and the resolver does the real check.
- A marked guardrail keeps flagging work until it is reviewed, so a careless page edit never switches a rule off silently.
- The "needs review" flag is a plain storage key on the Confluence side and a field on the Jira project property. It is not an entity attribute: the entity store rejected the new attribute (422). The declared attribute can't be removed and stays unused.

## Consequences

- Page edits that keep every quote cost nothing.
- Adds the scope `read:confluence-content.summary`, needed for the page event. This is a major version (5.0.0), and installs need an admin to accept it.
- Not covered: the Jira panel doesn't show the "needs review" mark yet. Only the first 5 pages of 100 guardrails per page are read (the existing store limit).
