# 0013: Decision quotes follow page access; superseded decisions don't flag work

Date: 10 Dec 2026. Status: accepted. Issues: #74, #75, #76.

## Context

Guardrails are read as the app from a Jira project property, so the issue panel, the conflict comment and the project page could show a decision's quote to someone who can't open the decision page. The automatic check also counted every active guardrail, even from a page labelled superseded, while the Decision agent already skipped superseded decisions.

## Decision

- The issue panel shows a guardrail's quote, page title and the check's reason only when the viewer can open the decision page. It asks Confluence once, as the viewer, with a CQL search for the page ID. If that check fails, the quote is hidden.
- The conflict comment is posted as the app and seen by everyone on the work item, so it never quotes the decision. It keeps the rule, a link to the page and the work item's own words.
- The project page shows the check's reason only for pages the viewer can open.
- Before a check, one CQL search, as the app, finds which guardrail pages carry the `superseded` or `decision-superseded` label, the same labels `get_decision_page` reads. Those guardrails are left out of the check and of the state hash, so the work item is checked again without them. If the search fails, every guardrail is kept.
- `manage:jira-configuration` stays. Jira's "Create project" operation requires it (the granular alternative is in beta), and Load demo data creates the demo project.

## Consequences

- One extra Confluence search per panel load and per check. No extra model calls.
- The quotes still sit in the `ddg-guardrails` project property, readable by project users through the Jira REST API (`PRIVACY.md`).
- A flag from a guardrail whose page becomes superseded leaves the project page at once, and leaves the work item at its next check.
