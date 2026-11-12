# 0007: Guardrails are retired, not deleted

Date: 2026-11-12. Status: accepted.

## Context

Issue #4 asks for a way to retire or delete a guardrail from the UI. A guardrail can be referenced by past checks, comments on work items and "not a conflict" rulings.

## Decision

- The UI offers **Retire** only. A retired guardrail keeps its record with `status: 'retired'`, in both the Jira project property and the Confluence-side entity.
- Retire lives in the Create guardrails modal, next to the page's existing guardrails. The resolver only retires a guardrail whose `pageId` matches the page the modal was opened on.
- Scope filtering already drops anything that is not `active`, and the check hash covers the guardrails in scope. So the next time a flagged work item's panel opens, it rechecks without the retired guardrail.

## Consequences

- Old checks and comments that point to a retired guardrail still resolve.
- There is no delete and no un-retire. To bring a guardrail back, confirm it again from the page; it gets a new ID.
- Anyone who can open the modal on the page can retire its guardrails, the same as saving them. The write runs as the app first, so this includes guardrails scoped to a Jira project the person cannot see. Accepted: the decision page owns its guardrails.
- The project property has no lock. A retire and a save or "not a conflict" ruling in the same second can undo each other. Accepted for the MVP; retire again if it happens.
- A flagged work item only clears when its panel is next opened or the item is edited. Nothing rechecks open flags in the background.
