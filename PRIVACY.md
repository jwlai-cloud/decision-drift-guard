# Decision Drift Guard privacy policy

Decision Drift Guard is a Forge app built by an individual developer for Atlassian Codegeist 2026. This page says what data it keeps, where, and for how long.

Last updated: 10 December 2026.

## Where data goes

- The app declares no external egress. It makes no calls to servers outside Atlassian.
- Data is stored in Forge hosted storage for each installation, and in Jira and Confluence themselves.
- The developer cannot read the app's storage on your site. The developer can read Forge logs (see "Logs" below).
- Some features send text to Forge LLMs, the AI models Atlassian provides to Forge apps:
  - **Create guardrails:** the decision page's title and text (up to 60,000 characters), and the Jira project keys you can pick from.
  - **The check on each work item change:** the work item's summary and description, and the guardrails in scope with their quotes and up to five "not a conflict" reasons.
  - **The Decision agent:** the work item's summary, description, status, assignee, components, labels and its last 10 field changes; the guardrails; and the decision pages and search results it reads.
  - **Review guardrails:** the changed decision page's text (up to 6,000 characters) and its guardrails.
- The **Decision Check** Rovo agent runs in Rovo, Atlassian's own chat. Its actions only read Jira and Confluence, as the person chatting, and return the same work item fields as above.

## Who can see guardrail quotes

A guardrail quotes its decision page word for word. In the issue panel, the quote, the page title and the check's reason are shown only to people who can open the decision page. Others see the guardrail's rule and a link to the page; Confluence decides whether the link opens.

The comment the app adds to a work item never quotes the decision. It gives the rule, a link to the page and the work item's own words. The rule itself, a short summary someone confirmed for the project, is shown to everyone who can see the work item or the project. On the project's Decision Drift Guard page, the check's reason is shown only for decision pages the viewer can open. The Rovo actions only show pages the person chatting can open.

The quotes are also stored in the `ddg-guardrails` Jira project property (see below), which anyone who can browse the project can read through the Jira REST API. Don't create guardrails from restricted pages if the quote or the rule must stay restricted.

## What Decision Drift Guard stores

- **Guardrails:** the rule, the exact quote, the decision page's ID, title and link, the Jira project, components and labels it applies to, its status, and "not a conflict" rulings (the work item key, the reason, and the account ID of who gave it; the last 10 are kept). A copy is kept in a Jira project property, `ddg-guardrails`, which people who can read the project can also read through the Jira API.
- **Guardrail proposals:** each "Create guardrails" run keeps its proposed rules and quotes.
- **Check results** for each work item: the result, the guardrail it matched, a short quote from the work item, the model's reason, and when it was checked.
- **Agent runs:** the goal, the account ID of who started it, the full message history (including the Jira and Confluence text the agent read, up to 8,000 characters per read), each proposed change, and who approved or rejected it and when.
- **Exceptions and verdicts:** the proposed exception page's ID, title and link, and the agent's verdict with its reason.
- **Model answer cache:** model answers, keyed by a hash of the text sent, so the same text is not paid for twice. Answers can include short quotes from work items.
- **Markers:** one record per write the agent makes, stored as a Jira issue property, so a write is never made twice.

## What the app writes to your site

Without a person's approval:

- A comment on a work item when it newly conflicts with a guardrail. It gives the guardrail's rule and the work item's words, and links the decision page. It doesn't quote the decision.
- The `ddg-guardrails` project property, when a decision page changes: its guardrails are marked "needs review", or the mark is cleared.

With a person's approval for each step (the Decision agent):

- a "Proposed exception" page under the decision page,
- a comment on the work item,
- a mention of the decision's owner,
- assigning the work item to that owner.

**Load demo data** runs as the person who clicks it, with their own rights. It creates a Confluence space "Decision Drift Guard demo" with three decision pages, and a Jira project, DDGD, with three work items. If the person can't create a space, it puts the pages in the first space they can use.

## How long it keeps data

| Data | Kept |
|---|---|
| Guardrails, proposals, check results, exceptions, verdicts, agent runs and message histories, model answer cache | Until the app is uninstalled |
| Agent trace events | 90 days |
| Approval, rejection and cancel records | 30 days |
| Daily model-call counter | 2 days |
| Review lock | 10 minutes |

Retiring a guardrail marks it retired. It is not deleted.

Comments, pages, and project and issue properties written to Jira and Confluence are part of your site. They stay after uninstall until you delete them.

After the app is uninstalled, Atlassian handles its Forge storage under the Forge data retention rules.

## Logs

Forge logs can include work item keys, project keys, page IDs, guardrail IDs and agent run IDs. They don't include account IDs, names, or text from work items, pages or model answers: errors are logged only as an HTTP status or a fixed reason, such as "daily cap reached". Atlassian sets how long Forge logs are kept.

## Inbound data

- The app reacts to Jira work item created and updated events, and Confluence page updated events.
- One web trigger exists for the developer's test runs. It runs only for requests that carry a secret token. No token is set in production, so there it returns "not found" and does nothing.

## Contact

Questions about this policy: use the support contact on the app's Marketplace listing.
