# Devpost submission: Decision Drift Guard

Text for the Codegeist 2026 Devpost form (#13). Solo, individual entry. Paste each section into the matching field.

## One-line pitch

Teams write decisions down in Confluence, then a Jira ticket quietly does the opposite. Decision Drift Guard checks every new or changed work item against those decisions and shows both sides when work drifts.

## What it does

- **Turns decision pages into guardrails.** On a Confluence decision page, **Create guardrails** asks a model to propose rules. Each rule must quote the page word for word, or it is dropped. A person confirms each one and picks the Jira project it applies to.
- **Checks every change.** When a work item is created, or its summary or description changes, plain code first filters the guardrails by project, components and labels. Then a model checks the work item against only those. Guardrails from decisions labelled superseded are skipped.
- **Shows both sides.** The issue panel shows "The decision says" and, below it, "This work item says", with a link to the decision page. The app also comments on the work item once per new flag.
- **Three ways out.** Change the work and check again, mark it "not a conflict" with a reason that later checks take into account, or ask the Decision agent to request an exception.
- **The Decision agent.** It searches decision pages that have no guardrail yet, checks that a decision is still current, and cites both sides. For an exception, it publishes a "Proposed exception" page under the decision, assigns the work item to the decision's owner and notifies them. Each of those changes waits for a person to click Approve.
- **Keeps guardrails current.** When a decision page changes so that a guardrail's quote is no longer on it, that guardrail is marked "needs review", and a review agent proposes keep, edit or retire.
- **One project view.** A Jira project page lists the guardrails, open flags, conflicts the agent found, exceptions and "not a conflict" rulings.
- **Rovo.** The **Decision Check** Rovo agent answers "does this work item go against a decision?" in chat, using read-only actions that run as the person chatting.
- **Respects page access.** In the app's screens and comments, a decision's quote is shown only to people who can open the decision page.

## How it uses Forge

- **Modules:**
  - Confluence: `confluence:contentAction` (Create guardrails, Review guardrails) and `confluence:globalPage` (home, Load demo data).
  - Jira: `jira:issuePanel` and `jira:projectPage`.
  - Events: `trigger` on `avi:jira:created:issue`, `avi:jira:updated:issue` and `avi:confluence:updated:page`.
  - Background work: async `consumer` queues for the model jobs and the two agents, and a five-minute `scheduledTrigger` that restarts stalled agent runs. A fourth queue and a `webtrigger` run the live evals; production has no token for them, so they do nothing there.
  - Rovo: `rovo:agent`, `rovo:skill` and four read-only `action`s.
- **Forge LLM** for every model call (`llm` module): Claude Sonnet for checks and agents, Claude Opus for guardrail extraction. No outside model provider.
- **Storage:** Forge KVS for checks, agent runs and approvals; a Custom Entity copy of each guardrail; and a Jira project property, `ddg-guardrails`, so the Jira and Confluence installs share one copy of the guardrails.
- **No egress.** The manifest declares no remotes and no external fetch. Data stays in Atlassian. The production deploy (version 2.0.0) reported that it is eligible for Runs on Atlassian.

## Category and bonus

- **Category:** Apps for Software Teams.
- **Bonus: Best Marketplace published app.** Decision Drift Guard is submitted to the Atlassian Marketplace for review as a free Forge app for Jira and Confluence. (Paste this section only after the listing is submitted, #9.)
  - Review ticket: `<ECOHELP ticket link>`
  - The listing text, privacy policy and scope reasons are in the repository (`docs/MARKETPLACE.md`, `PRIVACY.md`). Every one of the 13 scopes has a reason there.

## How I built it

- Forge with UI Kit, Node 22 and plain JavaScript.
- **The shared agent runtime:** the model only proposes, rules decide, and nothing changes until a person clicks Approve.
  - The Decision agent has nine tools: five read tools, three write tools and one that can't be undone (notifying the decision owner).
  - The person's own Jira and Confluence rights are checked before a run starts and when they approve. The agent reads each change back after it runs.
  - A run can read only the decision pages its starter can open.
- **Guardrails need proof.** A guardrail stands only if its quote is on the page word for word, and a flag stands only if it quotes the work item word for word.
- **Tests and evals.**
  - 94 tests in `npm test`, run before every pull request. One of them replays the 10 golden agent scenarios from recorded model answers (10 of 10 pass).
  - The same scenarios run once per sprint against the live model. The last run, on 10 Dec, passed 8 of 10 for $0.84 in model calls. Both failures are logged as issues (#70, #71).
- Design decisions are recorded as ADRs in `docs/adr/`.

## Challenges I ran into

- **Two installs, one set of guardrails.** Forge storage is separate for the Jira and Confluence installs, so guardrails written in Confluence couldn't be read in Jira. They now live in a Jira project property, which both sides reach through the REST API.
- **The app reads more than the person can.** Guardrails and agent tools run as the app. The app checks the person's own rights before every write they ask for or approve, limits each agent run to pages its starter can open, and hides a decision's quote from people who can't open the page.
- **Model calls cost money on every install.** Every model call checks one daily cap per install first. Setting that cap to 0 and deploying turns off every model call the app makes, with no code change.
- **Getting a model to quote, not paraphrase.** Quotes are checked in code against the page and the work item. A proposal or flag that doesn't match is dropped.

## Accomplishments I'm proud of

- The issue panel: the decision's own words, then the sentence in the ticket that breaks it.
- An agent that can't change anything without a person's approval, and that reads each change back.
- A Marketplace-ready app: least-privilege scopes, a privacy policy, no personal data in logs and no egress.

## What I learned

- Plain code should narrow the work before a model sees it. Scope filters, quote checks and rights checks keep the model's job small, cheap and checkable.
- Replaying recorded model answers keeps the agent tests fast and free. A live run once per sprint catches what the replay can't.

## What's next

- Close the two live-eval gaps (#70, #71).
- Check pull requests, not only Jira work items.

## Judge setup

1. Install the app from the sharing link on a site with Jira and Confluence. Install it on both.
2. In Confluence, open **Apps → Decision Drift Guard** and click **Load demo data**. You need to be a site admin. It creates three decision pages and project **DDGD** with three work items.
3. Open **DDGD-1** and its **Decision Drift Guard** panel from the apps button under the title. It shows the conflict, with both quotes.
4. In the panel, click **Check with the agent**. On a conflict, click **Request an exception with the agent**, and approve each step.
5. In Rovo chat, pick the **Decision Check** agent and click a starter.
6. In Jira, open the **Decision Drift Guard** project page in DDGD.
7. On any decision page: **••• → Apps → Create guardrails**.

The full steps are in the README.

## Cost note

Model calls are billed to me, not to the site that installs the app. Production allows 50 model calls per install per day (UTC). One full walk-through of the steps above uses a good part of that: each automatic check is one call, and each agent run can use up to 10. Past the cap, work items show "Not checked yet" and agent runs stop with a message. Guardrails, rulings, exceptions, the overview and the Rovo actions keep working. The Decision Check Rovo agent runs on the site's own Rovo.
