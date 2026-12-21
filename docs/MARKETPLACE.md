# Marketplace listing

Text to paste into the Marketplace listing form for Decision Drift Guard (#8), and the steps to submit it (#9). Character limits are in brackets; every field here is under its limit.

The Codegeist "Best Marketplace published app" bonus needs a listing that is published or submitted for review, with a link to the review ticket. Submit early: review takes one to three weeks, and partner verification adds two to three business days before review starts.

## Before you submit (the developer, in order)

1. **Partner account.** Create the Marketplace partner profile with your personal account, not a work one. At least one contact must be registered in the Atlassian Developer Community. Partner verification starts as a separate ticket.
2. **Support email.** Use a shared or alias address, not your personal inbox, for example a new Gmail alias. Put it in the listing and the partner profile.
3. **Security contact.** The same address works. It needs an account in Atlassian's security ticket system (AMS), which Atlassian invites you to.
4. **Two apps (ADR 0014).** Submitting an app to the Marketplace stops its sharing link, so the listing uses a separate copy of the app:
   - **Judging app** `4694d8f2-a1b7-480d-a197-9d3bc0d2a535`: the ID in `manifest.yml`. Production version 2.1.0 since 21 Dec, `DDG_DAILY_CAP` 50 for recording and judging, no `EVAL_TOKEN` and installed on `one-atlas-vzzq` for the demo video. Its sharing link goes to the judges. **Never submit it to the Marketplace.**
   - **Marketplace copy** `e80eb114-fb46-4647-ba19-9e3c822fb324`: `COPY_ID` in `scripts/deploy-marketplace.sh`. Production 2.0.0 since 21 Dec, `DDG_DAILY_CAP` 20, no `EVAL_TOKEN`, not installed on any site. The listing text below describes this app, so it says 20. Every step below is for this app.
   - Register the copy once, in a terminal, because it asks you to accept the Atlassian Developer Terms: `scripts/deploy-marketplace.sh register`. Put the printed ID in `COPY_ID`.
   - Deploy it: `scripts/deploy-marketplace.sh forge variables set -e production DDG_DAILY_CAP 20`, then `scripts/deploy-marketplace.sh`. Redeploy the copy the same way after each production deploy of the judging app.
5. **Sharing on, for the copy.** In the developer console, open the copy (not the judging app), then **Distribution**: turn on sharing and answer the privacy questions from "Privacy & Security tab" below.
6. **Assets.** Logo (144×144 PNG), banner (1120×548) and up to three highlight screenshots (1840×900) from the list below. Free apps may skip them, but listings without them look unfinished.
7. **Fill the form** for the copy from the sections below, accept the Marketplace Partner Agreement, and submit.
8. **Save the ticket.** Copy the ECOHELP ticket link into the Devpost form and `docs/PROGRESS.md`, and take a screenshot of its status page: judges probably can't open the ticket.

## Listing fields

**App name** [60]: Decision Drift Guard

**Tagline** [130]:
> Check every Jira work item against your team's decisions in Confluence, and see the exact quote when work goes against one.

**Summary** [250]:
> Turn Confluence decision pages into guardrails. Every new or changed Jira work item is checked against them. A conflict shows the decision's exact words next to the work item's, with a link to the page and two ways out.

**Highlight 1**
- Title [50]: Turn decisions into guardrails
- Summary [220]: On any Confluence decision page, click Create guardrails. AI proposes rules, each quoting the page word for word. A person confirms each one and picks the Jira project it applies to.
- Screenshot: the Create guardrails modal with two proposals and their "From the page" quotes (demo beat 3).

**Highlight 2**
- Title [50]: Catch drift when the work is written
- Summary [220]: When a work item is created or changed, it is checked against the guardrails in scope. A conflict shows "The decision says" and, below it, "This work item says", with a link to the decision.
- Screenshot: the issue panel with both quotes, one above the other (demo beat 5).

**Highlight 3**
- Title [50]: Change the work, or record an exception
- Summary [220]: The Decision agent drafts an exception page under the decision and tells its owner. Nothing changes until a person approves each step, and every change is read back. Or rule "not a conflict" with a reason.
- Screenshot: the agent timeline with an Approve button (demo beat 6).

**More details** [1,000]:
> Teams write decisions down in Confluence, then stop reading them. Months later, a work item does the opposite, and the drift is found in code review or production.
>
> Decision Drift Guard keeps decisions in front of the work:
> - Guardrails are made from your own decision pages, and a person confirms each one.
> - Every new or changed work item in scope is checked. Decisions labelled superseded are skipped.
> - "Not a conflict" rulings, with reasons, are used in later checks.
> - A project page lists guardrails, conflicts, exceptions and rulings.
> - When a decision page changes, its guardrails are marked for review.
> - The Decision Check Rovo agent answers "does this work item go against a decision?" in chat.
>
> Runs on Atlassian: the app uses Forge LLMs, Atlassian's hosted models, and sends no data outside Atlassian. The agent changes nothing without a person's approval.
>
> Try it: in Confluence, open Apps → Decision Drift Guard and click Load demo data.

**Release summary** [80]: First release: guardrails from decisions, checks on every work item change

**Release notes** [1,000]:
> First Marketplace release.
> - Create guardrails from a Confluence decision page, each confirmed by a person.
> - Automatic check of new and changed Jira work items, with a comment on new conflicts.
> - Issue panel with both quotes, one above the other, and the Decision agent for checks and exceptions.
> - Review guardrails when a decision page changes.
> - Project overview page.
> - Decision Check Rovo agent and a reusable "check against decisions" skill.
> - Load demo data, for trying the app on an empty site.
> - AI use is capped at 20 model calls per install per day. Rovo chat uses your site's Rovo.

**Categories** (2): Project management; Documentation. Pick the closest current names in the form.

**Keywords** (4): architecture decision records, ADR, guardrails, decision tracking

**Pricing:** Free.

**Hosting:** Cloud, Forge. Products: Jira and Confluence.

## Links

| Field | Value |
|---|---|
| Privacy policy | https://github.com/jwlai-cloud/decision-drift-guard/blob/main/PRIVACY.md |
| Documentation | https://github.com/jwlai-cloud/decision-drift-guard#readme |
| Issue tracker | https://github.com/jwlai-cloud/decision-drift-guard/issues |
| Support | Your support email from "Before you submit". Response target: within 2 business days, best effort (solo developer). |
| EULA | Atlassian's standard Marketplace terms. |

## Privacy & Security tab

Answers from the code as of 10 Dec 2026 (see `PRIVACY.md`). Check "verify" items in the form's help text before you answer.

**Data storage and processing**

| Question | Answer |
|---|---|
| Stores End-User Data outside Atlassian? | No |
| Processes End-User Data outside Atlassian or the user's browser? | No. Model calls go to Forge LLMs, which Atlassian hosts. |
| Logs End-User Data? | Only identifiers of site content: work item keys, project keys, page IDs and guardrail IDs. No account IDs, names, or text from work items, pages or model answers. Errors are logged as an HTTP status or a fixed reason. |
| Stores or processes End-User Data in logs outside Atlassian? | No. Only Forge logs. |
| Stores End-User Data after uninstall? | Yes. Forge hosted storage is kept and deleted by Atlassian under the Forge data retention rules; give the days the form's help text states for Forge. Comments, pages, and project and issue properties written to Jira and Confluence stay as site content until the customer deletes them. |
| Custom retention period? | No. The app's own periods are fixed (see the table in `PRIVACY.md`). |
| Full-disk encryption outside Atlassian? | Not applicable: nothing is stored outside Atlassian. |
| Accesses personal access tokens, passwords or other shared secrets? | No customer secrets. The app reads one secret of its own, the developer's test-run token, which is not set in production. |

**Data residency**

| Question | Answer |
|---|---|
| Supports data residency? | Yes, stores data only in Atlassian products that support residency, including Forge. Verify: whether Forge LLM processing counts. |
| Supports migrating in-scope data? | Yes, through Forge hosted storage. Verify in the form's help text. |

**Third parties**

| Question | Answer |
|---|---|
| Exposes remote REST APIs? | Yes, one Forge web trigger for the developer's test runs. It runs only with a secret token in a request header. No token is set in production, so there it returns 404 and does nothing. |
| Shares End-User Data with third parties or sub-processors? | No |
| Shares logs with End-User Data with third parties? | No |

**Privacy laws**

| Question | Answer |
|---|---|
| GDPR data controller? | No |
| GDPR data processor? | Not applicable: End-User Data stays in Atlassian. The developer can read only Forge logs, which hold work item keys, project keys and page IDs, but no account IDs. Verify against the form's definition. |
| CCPA business / service provider? | No / Not applicable |
| DPA for customers? | No |
| Transfers EEA data outside the EEA? | No. Verify: where Forge LLMs process data. |
| Privacy-enhancing technologies? | No |

**Security**

| Question | Answer |
|---|---|
| Security contact | Your support email |
| Security policy link | https://github.com/jwlai-cloud/decision-drift-guard/blob/main/PRIVACY.md (no separate policy) |
| CAIQ Lite completed? | No |
| Compliance certifications? | None |

### Scope justifications

The form asks why each scope is needed. Paste one line per scope:

- `storage:app`: keeps guardrails, check results, agent runs and approvals in Forge hosted storage.
- `read:jira-work`: reads a work item's summary, description, status, assignee, components, labels and recent change history to check it against guardrails, and reads the project for the overview page.
- `write:jira-work`: adds a comment when a work item conflicts with a decision, and, after a person approves, adds agent comments, assigns the work item to the decision's owner, and records each write as an issue property so it is never made twice.
- `manage:jira-project`: the app keeps its guardrails in a Jira project property, `ddg-guardrails`, so the Jira and Confluence sides share one copy. Jira's "Set project property" operation requires this scope.
- `manage:jira-configuration`: Load demo data creates the demo project DDGD. Jira's "Create project" operation (`POST /rest/api/3/project`) requires this scope; its only alternative is a pair of granular scopes still in beta. It runs as the person who clicks it, so it works only for a Jira admin. No other code uses it.
- `read:page:confluence`: reads decision pages to propose guardrails, to check whether a decision is current or superseded, and to review guardrails when a page changes.
- `read:confluence-content.summary`: reads page titles and summaries to list decision pages and show their titles next to guardrails.
- `read:label:confluence`: reads labels that mark decision pages and their status.
- `write:label:confluence`: labels the proposed exception page "proposed-exception", and labels the demo decision pages.
- `search:confluence`: the Decision agent and the Rovo actions search decision pages by the words a work item uses.
- `write:page:confluence`: after a person approves, publishes a "Proposed exception" page under the decision page. Load demo data creates the demo decision pages.
- `read:space:confluence`: Load demo data looks up the demo space, or the first space the person can use.
- `write:space:confluence`: Load demo data creates the demo space "Decision Drift Guard demo", as the person who clicks it and with their rights.

## Open before review

- **Guardrail quotes in the Jira project property.** The app's screens and comments now show a decision quote only to people who can open the decision page (#74). The `ddg-guardrails` project property still holds the quotes, and anyone who can browse the project can read it through the Jira REST API. `PRIVACY.md` says so.
- **`manage:jira-configuration` is for Load demo data only (#76).** Jira requires it to create the demo project. To drop it, Load demo data would ask people to create project DDGD themselves. Dropping a scope later is a major version, so decide before the production deploy.
- **Demo-only scopes.** Several scopes serve Load demo data. The reason: judges and new users need a working example on an empty site (ADR 0003).
- **Model cost.** Forge LLM use is billed to the developer for every install, with no free allowance. The cap is 20 calls per install per day; Jira and Confluence are separate installs. The README describes the AI-off switch.
