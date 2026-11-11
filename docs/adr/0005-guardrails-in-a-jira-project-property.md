# 0005. Keep guardrails in a Jira project property, because Forge storage is split per product

Date: 2026-11-11
Status: Accepted. Proven on the dev site. Changes the storage part of ADR 0001.

## Context

ADR 0001 put guardrails in Forge Custom Entities. On the dev site the first real check said "no guardrails" even though they had just been saved.

The cause is in the Forge docs: "Data stored by your Forge app for one Atlassian app is not accessible from other Atlassian apps." Our app is installed twice on a site, once for Jira and once for Confluence. Guardrails are written on the Confluence side (the "Create guardrails" action) and read on the Jira side (the trigger and the issue panel). Each side has its own storage. Async queue jobs run on the side that pushed them.

## Decision

- **The shared copy of a guardrail is a Jira project property** named `ddg-guardrails`, one per project, holding all guardrails for that project. Both sides can reach it through the Jira REST API, so nothing leaves Atlassian (ADR 0003 still holds).
- The Confluence side writes it when a guardrail is confirmed. The Jira side reads it for every check and writes "not a conflict" reasons back to it.
- Writes try as the app first, then as the user, in case the app user may not administer the project.
- The Confluence side also keeps the Custom Entity copy. It is only used to show "this page already has N guardrails".
- Checks stay in Jira-side Forge storage. Extraction jobs stay in Confluence-side Forge storage. Neither is shared.
- New scope: `manage:jira-project`.

## Alternatives considered

- **Custom Entities only (ADR 0001).** Does not work across the two products.
- **Confluence page property per decision page.** Lives with the decision, but the Jira side would need a search to find all guardrails for a project.
- **An outside database through `remotes`.** Works, but breaks ADR 0003 and the Runs on Atlassian badge.

## Consequences

- A project property holds at most 32,768 characters, about 40 guardrails per project. Split by page if a team outgrows it.
- Saving is read, change, write with no lock. Two people confirming in the same second can lose one guardrail.
- Project admins can see and edit the property through the Jira API. It is not secret data.
- Any future feature that needs data from both products must use a product API, not Forge storage.
