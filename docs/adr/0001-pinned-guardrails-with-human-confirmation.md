# 0001. Check work only against pinned guardrails a human has confirmed

Date: 2026-11-11
Status: Accepted

## Context

Checking work against whole decision pages gives vague, noisy results, and the Grill review named false positives as the biggest risk. Decision pages also mix context, options and the actual decision.

## Decision

- A **guardrail** is one short rule with: text, source page ID, exact source quote, scope (Jira project, components, labels), status (`active`, `superseded`, `retired`) and dismiss reasons.
- Guardrails are proposed by `claude-opus-5` from a page, then confirmed, edited or dropped by a human. Only `active` guardrails are checked.
- The model must return the exact quote. If the quote is not found verbatim on the page, the proposal is dropped.
- Guardrails are stored in Forge Custom Entities, indexed by project and by source page.

## Alternatives considered

- **Check against whole pages.** More recall, far more noise, and no clear evidence to show.
- **Guardrails written by hand only.** Accurate but slow to set up; kills the "under a minute" demo moment.

## Consequences

- Adds a confirm step, which is also the trust story in the pitch.
- When a decision page changes, its guardrails are marked "needs review" rather than updated silently.
