# Decision Drift Guard privacy policy

Decision Drift Guard is a Forge app built by an individual developer for Atlassian Codegeist 2026. This page says what data it keeps, where, and for how long.

Last updated: 10 December 2026.

## Where data goes

- All data stays inside Atlassian. The app declares no external egress and sends nothing to servers outside Atlassian.
- Data is stored in Forge hosted storage for your site's installation, and in Jira and Confluence themselves.
- The developer cannot read your site's data. The developer sees only Forge logs (see "Logs" below).
- Some features send text to Forge LLMs, Atlassian's hosted AI models:
  - **Create guardrails:** the decision page's title and text (up to 60,000 characters), and the Jira project keys you can pick from.
  - **The check on each work item change:** the work item's summary and description, and the guardrails in scope with their quotes and up to five "not a conflict" reasons.
  - **The Decision agent:** the work item's text, the guardrails, and the decision pages and search results it reads.
  - **Review guardrails:** the changed decision page's text (up to 6,000 characters) and its guardrails.
- The **Decision Check** Rovo agent runs in Rovo, Atlassian's own chat. Its actions only read Jira and Confluence, as the person chatting.

## What Decision Drift Guard stores

- **Guardrails:** the rule, the exact quote, the decision page's ID, title and link, the Jira project, components and labels it applies to, its status, and "not a conflict" rulings (the work item key, the reason, and the account ID of who gave it; the last 10 are kept). A copy is kept in a Jira project property, `ddg-guardrails`, which people who can read the project can also read through the Jira API.
- **Check results** for each work item: the result, the guardrail it matched, a short quote from the work item, the model's reason, and when it was checked.
- **Agent runs:** the goal, the account ID of who started it, the full message history (including the Jira and Confluence text the agent read, up to 8,000 characters per read), each proposed change, and who approved or rejected it and when.
- **Exceptions and verdicts:** the proposed exception page's ID, title and link, and the agent's verdict with its reason.
- **Model answer cache:** recent model answers, keyed by a hash of the text sent, so the same text is not paid for twice.
- **Markers:** one record per write the agent makes, stored as a Jira issue property, so a write is never made twice.

## What the app writes to your site

- A comment on a work item when it newly conflicts with a guardrail. It quotes the guardrail, the decision and the work item, and links the page.
- With a person's approval for each step: a "Proposed exception" page under the decision page, a comment on the work item, a mention of the decision's owner, and assigning the work item to that owner.
- **Load demo data** (site admins only): a Confluence space with three decision pages and a Jira project, DDGD, with three work items.

## How long it keeps data

| Data | Kept |
|---|---|
| Guardrails, check results, exceptions, verdicts, agent runs and message histories, model answer cache | Until the app is uninstalled |
| Agent trace events | 90 days |
| Approval, rejection and cancel records | 30 days |
| Daily model-call counter | 2 days |
| Review lock | 10 minutes |

Retiring a guardrail marks it retired. It is not deleted.

Comments, pages, project and issue properties written to Jira and Confluence are part of your site. They stay after uninstall until you delete them.

After the app is uninstalled, Atlassian handles its Forge storage under the Forge data retention rules.

## Logs

Forge logs can include work item keys, project keys, page IDs, agent run IDs, and the account ID of the person who approved a change. They do not include work item or page text. Atlassian sets how long Forge logs are kept.

## Inbound data

- The app reacts to Jira work item created and updated events, and Confluence page updated events.
- A test web trigger answers only requests that carry the app's secret token. In production no token is set, so it answers nothing.

## Contact

Questions about this policy: see the support contact on the app's Marketplace listing.
