# 0013: Decision quotes follow page access; superseded decisions don't flag work

Date: 10 Dec 2026. Status: accepted. Issues: #74, #75, #76.

## Context

Guardrails are read as the app from a Jira project property, so the issue panel, the conflict comment and the project page could show a decision's quote to someone who can't open the decision page. The automatic check also counted every active guardrail, even from a page labelled superseded, while the Decision agent already skipped superseded decisions.

## Decision

- The issue panel shows a guardrail's quote, page title and the check's reason only when the viewer can open the decision page. It asks Confluence once, as the viewer, with a CQL search for the page ID. If that check fails, or the guardrail has no page, they are hidden.
- The guardrail's rule stays visible to everyone who can see the work item or the project. A person who can edit the page confirmed the rule as a short summary for the project, and without it a flag can't be acted on. A rule can still restate a restricted decision, so `PRIVACY.md` warns against guardrails from restricted pages.
- The conflict comment is posted as the app and seen by everyone on the work item, so it never quotes the decision. It keeps the rule, a link to the page and the work item's own words.
- The project page shows the check's reason only for pages the viewer can open.
- Before a check, one CQL search, as the app, finds which guardrail pages carry the `superseded` or `decision-superseded` label, the same labels `get_decision_page` reads. Those guardrails are left out of the check and of the state hash, so the work item is checked again without them. If the search fails, every guardrail is kept, but no comment is posted for that check, because a comment can't be taken back.
- `manage:jira-configuration` stays. Jira's "Create project" operation requires it (the granular alternative is in beta), and Load demo data creates the demo project.

## Consequences

- Extra Confluence searches, no extra model calls: each panel load and each check runs the superseded search (it is part of the work item's state), and a panel showing a guardrail adds the page access search. The project page runs both once.
- The quotes still sit in the `ddg-guardrails` project property, readable by project users through the Jira REST API (`PRIVACY.md`).
- An open flag from a guardrail whose page becomes superseded leaves the project page at once, and leaves the work item at its next check. Exceptions already requested stay listed, as history.
- Confluence's search index can lag a label change by up to a minute or so.
