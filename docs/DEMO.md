# Demo video script

The shot-by-shot script for the Codegeist 2026 demo video of Decision Drift Guard.

- **Target length:** 4:20. Devpost rules: under 5 minutes, and judges stop watching at 5:00.
- **Where:** a public YouTube video showing the real app on the dev site, `one-atlas-vzzq.atlassian.net`.
- **Entry:** a solo, individual entry. Say "I", never "we" or "our team".
- **Audio:** voice-over only. No third-party music, logos or trademarks beyond the Atlassian products the app runs in.
- **Scoring:** Technological Implementation, Design, Potential Impact, Innovation/Idea, Presentation.
- **Differentiator frame:** the issue panel on the new Kafka work item, holding "The decision says" and "This work item says" side by side, with the link to ADR-016 (beat 5). Hold it for 4 seconds with no cut.

## Story

The story is invented and labelled as an example. It is not "a drift I hit".

> A team decides in March that all services share one event bus. In June, a new hire opens a ticket to give checkout its own Kafka cluster. Nobody rereads the decision page. The drift shows up in code review, two weeks of work later.

## Beats

Timings assume about 150 spoken words a minute. The voice-over counts are in brackets. "Cut" marks a wait to remove in the edit.

### 1. Cold open (0:00 to 0:10) [20 words]

- **On screen:** title card on a plain background: "Decision Drift Guard". Below it: "A ticket went against a decision. Code review caught it two weeks later."
- **Voice-over:** "This is Decision Drift Guard. A team writes a decision down. A ticket quietly does the opposite, and nobody notices for weeks."
- **Data:** none.

### 2. Who it's for (0:10 to 0:30) [49 words]

- **On screen:** the ADR-016 decision page in Confluence, scrolled slowly from Status to Decision.
- **Voice-over:** "It's for tech leads and architects who write decisions in Confluence, and for everyone who creates work in Jira, people and AI agents alike. Decision pages are written once and rarely reread. New people never saw them. Decision Drift Guard checks every new or changed work item against them."
- **Data:** ADR-016 (see "Before recording").

### 3. Pin a decision (0:30 to 1:05) [46 words]

- **Click path:** on ADR-016, **••• → Apps → Create guardrails**. The modal reads "Reading the page and proposing guardrails". Cut the wait, up to a minute. Two proposals appear, each with "From the page:" and the exact quote. Pick **Drift Guard Demo (DDGD)** as the Jira project for both. Click **Confirm 2 guardrails**. The modal shows "2 guardrails saved". Click **Done**.
- **Voice-over:** "A lead opens the decision page and clicks Create guardrails. The model proposes rules, and each one must quote the page word for word, or it's dropped. I choose the Jira project each rule applies to and confirm. Nothing is checked until a person confirms it."
- **Hold:** 2 seconds on one proposal, with its "From the page" quote.

### 4. The drift happens (1:05 to 1:30) [27 words]

- **Click path:** in Jira project DDGD, click **Create**. Summary: "Stand up a Kafka cluster for checkout order events". Description: "Checkout will run its own Kafka cluster so order events stay inside the team." Click **Create**, then open the new work item.
- **Voice-over:** "Now the drift. A new hire wants checkout to run its own Kafka cluster. They never saw ADR-016. They create the ticket, and that's all they do."
- **Data:** the new key is the next free DDGD number. Write it down: beats 5 to 7 use it.

### 5. The flag, with both quotes (1:30 to 2:05) [56 words]: the differentiator

- **Click path:** open the **Decision Drift Guard** panel from the apps button under the title. The panel reads "Checking this work item against N guardrails…". Cut the wait, usually a few seconds. The panel then shows "Conflicts with ADR-016…", the "Guardrail" heading, "The decision says" with the page quote, and "This work item says" with the ticket's quote.
- **Hold:** 4 seconds on "The decision says" and "This work item says" together. Zoom in during the edit so both quotes fill the frame.
- **Voice-over:** "Within seconds, the panel flags it. Here's the rule, the decision's own words, and the sentence in the ticket that breaks it, side by side, with a link to the page. Plain code filters by project, components and labels first, so the model only checks rules that apply. The app also comments on the work item."
- **Note:** the comment is posted by the app. Show it only if it is already on screen; don't scroll for it.

### 6. Three ways out: an exception, approved step by step (2:05 to 2:45) [58 words]

- **Click path:** the panel says "Three ways out:" over three buttons: **I changed the work: check again**, **Request an exception with the agent**, **Not a conflict**. Point at each one, then click **Request an exception with the agent**. The "Agent run" timeline appears. Each write waits in a yellow box titled "Approve create_decision_draft?", then "Approve assign_work_item?", then "Approve notify_decision_owner?". Click **Approve** on each one. Cut every wait between approvals.
- **Voice-over:** "Three ways out: change the work, mark it not a conflict with a reason that later checks reuse, or ask for an exception. The Decision agent drafts a proposed exception page under the decision, assigns the decision owner and notifies them. Every write waits for my approval, and the agent reads each change back before it moves on."
- **End frame:** the panel shows "Exception requested" with the link "Proposed exception (DDGD-N): …" and a "Draft" tag. Click the link and show the page under ADR-016 for 2 seconds.

### 7. Beyond the guardrails: an unpinned decision and a superseded one (2:45 to 3:20) [49 words]

- **Click path, part 1:** open **DDGD-7** ("Add a nightly cron job on the checkout server to clear expired carts"). In the panel, the fast check shows "No conflict with confirmed guardrails". Click **Check with the agent**. Cut the run. The panel shows "The Decision agent found a conflict with a decision".
- **Click path, part 2:** open Rovo chat, pick the **Decision Check** agent, and type "Is DDGD-8 blocked by ADR-007?". Don't click a starter: the starters name DDGD-2 and DDGD-3, which hold other work on the dev site. The answer says no conflict, because ADR-007 is superseded by ADR-012.
- **Hold:** 3 seconds on the Rovo answer saying ADR-007 is superseded.
- **Voice-over:** "Not every decision has a guardrail yet. The Decision agent searches decision pages too, and finds that this cron job goes against ADR-015. The same check runs in Rovo chat, as a Rovo agent any team can ask. And a decision that was superseded never counts as a conflict."
- **Note:** both answers come from a model, so the wording changes between runs. Record until the answer names ADR-015 (part 1) and says ADR-007 is superseded (part 2).

### 8. Overview (3:20 to 3:35) [30 words]

- **Click path:** in Jira, open project DDGD, then the **Decision Drift Guard** project page. Scroll through "Guardrails", "Open flags", "Conflicts the Decision agent found" and "Exceptions requested".
- **Voice-over:** "The lead sees it all on one project page: the guardrails, open flags, conflicts the agent found, and exception requests. A retired guardrail stops flagging work but stays on record."

### 9. Built on Forge (3:35 to 4:00) [57 words]

- **On screen:** a diagram, or a slide listing the modules below. Show `manifest.yml` for 2 seconds.
- **Voice-over:** "It's built entirely on Forge. A Confluence content action creates guardrails. A Jira issue panel and a project page show results. Jira event triggers start each check, a Confluence page trigger flags guardrails whose decision changed, and async queue consumers run the models through Forge LLM. The Rovo agent, skill and actions reuse the same tools. Nothing leaves Atlassian: no remotes, no outside services."
- **Modules named (all in `manifest.yml`):** `confluence:contentAction` (Create guardrails, Review guardrails), `confluence:globalPage`, `jira:issuePanel`, `jira:projectPage`, `trigger` (`avi:jira:created:issue`, `avi:jira:updated:issue`, `avi:confluence:updated:page`), `consumer` (three queues for the app, one for live evals), `scheduledTrigger`, `llm`, `rovo:agent`, `rovo:skill`, `action`.

### 10. Marketplace bonus (4:00 to 4:10) [20 words]

- **On screen:** the Marketplace listing page, or the Marketplace review ticket.
- **Voice-over:** "Decision Drift Guard is submitted to the Atlassian Marketplace, for the Marketplace bonus. Here's the listing and its review ticket."
- **Gap:** this beat is true only once issues #8 (prepare the listing) and #9 (submit it) are done. Both are open today. Until then, cut this beat and end at 4:00.

### 11. Close (4:10 to 4:20) [21 words]

- **On screen:** end card: "Decision Drift Guard", the repo link `github.com/jwlai-cloud/decision-drift-guard`, and "Built on Forge". Hold for 4 seconds.
- **Voice-over:** "Rovo helps you write decisions. Decision Drift Guard checks every change against them, and asks a person before it changes anything."

**Total:** 4:20 with beat 10, 4:10 without. About 435 spoken words, which take about 2:55 at 150 words a minute. The rest is held frames and clicks.

## Before recording

### Install and site

- Record on `one-atlas-vzzq.atlassian.net`, which has the development install of version 6.24.0 on Jira and Confluence. Check that `forge install list -e development` shows both installs as up to date.
- Use the built-in Browser pane or a clean browser profile. Hide bookmarks and other tabs.
- Dev installs may show the app with a development label. Note it in the video description, or record on a production install if there is one by then.

### Model calls

- `DDG_DAILY_CAP` is 0 on dev today, so no check, extraction or agent run calls a model. Beats 3, 5, 6 and 7 need model calls.
- Before recording, the coordinator approves a cap and sets it: `forge variables set -e development DDG_DAILY_CAP 100`, then `forge deploy -e development`.
- Expected spend per take: about $0.04 to $0.07 per agent check run and about $0.12 per exception run (from the November runs), plus a few cents for extraction and the fast check. Budget about $0.50 for two takes. The cap counts calls, not dollars: an agent run can make up to 10 calls, and one take needs about 20 on the Jira install, so 100 covers a rehearsal and two takes.
- After recording, set the cap back to 0 and redeploy: `forge variables set -e development DDG_DAILY_CAP 0`, then `forge deploy -e development`. Don't unset it: unset means the default of 50 calls a day.

### Demo data

1. In Confluence, open **Apps → Decision Drift Guard** and click **Load demo data**. It creates nothing twice. On the dev site, it lists DDGD-1 (MongoDB, conflicts with a guardrail), DDGD-7 (cron job, conflicts with ADR-015) and DDGD-8 (catalogue to Postgres, ADR-007 is superseded). Check that the success message lists these keys. If it lists others, use those keys in beat 7.
2. Create the page for beats 2 and 3 by hand in the **Decision Drift Guard demo** space (key `DDGDEMO`). Title: "ADR-016: Services share one event bus". Add the label `adr`. Body:
   - **Status:** Accepted, March 2026.
   - **Context:** Three teams run their own message brokers. On-call engineers cannot support all of them.
   - **Decision:** "Services must publish and consume events through the shared event bus. Teams must not run their own Kafka or RabbitMQ clusters." And: "Every event must have a schema registered in the schema registry before it is published."
   - **Consequences:** A team that needs something else asks for an exception first.
3. Rehearse beats 4 to 6 first, on a throwaway Kafka ticket, to see the model's wording. Don't rehearse beat 3 on a throwaway page: its guardrails would stay active on DDGD, raise the beat 5 count, show in the beat 8 list, and could flag the Kafka ticket instead of ADR-016. After the rehearsal, delete the throwaway ticket and its "Proposed exception" page under ADR-016.
4. Before each take, delete the last take's Kafka ticket, so the overview stays clean, and its "Proposed exception" page under ADR-016, so the page tree in beat 6 shows only one.
5. Beat 3 can only be recorded once per ADR-016 page. Confirming again adds duplicate guardrails, and the modal then opens with "This page already has 2 active guardrails". To retake beat 3, retire both guardrails, delete the page, and create it again. Simpler: record beat 3 first, keep the first good take, and rehearse beats 4 to 6 after it.
6. Old draft 4685825, from the 12 Nov exception run on DDGD-3, is private to the app, so no person can open it. No admin path to delete it exists yet. It doesn't show in any beat above, but see the gaps below for the overview.

### Rehearsal checks

- In the DDGD panel, the two ADR-012 guardrails and the two ADR-016 guardrails all apply to project DDGD. A new ticket is checked against all four. The panel's "Checking this work item against N guardrails" count will say 4, not 2. Either say "its guardrails" in beat 5, or put ADR-016's guardrails on a component and give the Kafka ticket that component.
- With the cap raised, open DDGD-1 and DDGD-7 and click **Check again**. Their last checks ran at cap 0, so they may read "Not checked yet".
- Look at the project overview before recording. If "Exceptions requested" lists DDGD-3 with "Proposed exception page", that link opens the old draft, which nobody can see. Don't click it on camera.

## Gaps

What the video must not claim, or must cut, until these are fixed:

- **Marketplace bonus (beat 10):** issues #8 and #9 are open. No listing and no review ticket exist yet. Cut beat 10 until both are done.
- **Rovo starters:** the manifest's starters name DDGD-1, DDGD-2 and DDGD-3. On the dev site, DDGD-2 and DDGD-3 hold older work, so beat 7 types the question instead of clicking a starter. A judge on a fresh site gets DDGD-1 to 3, which match.
- **Old draft 4685825 and DDGD-3's exception record:** the draft can only be deleted by the app, and no reset removes it or the exception record that points to it. Needs a small demo-reset change (a code PR) if the overview has to be clean.
- **Model wording:** beats 3, 5, 6 and 7 show model output. Labels and buttons are fixed in code; the sentences the model writes are not.
- **Prompt changes since the last live eval:** the check prompt and the agent rules changed on 9 and 10 Dec. They are first tested in the paid eval planned for 11 Dec. Record after that eval passes.
- **Not checked on the site since 9 Dec:** a full exception run with the new proposal page (PR 67), the agent verdict in the panel, and a second user's view. Rehearsal covers all three.
- **No numbers on screen yet:** the only measured numbers are the live-eval pass rate (8 of 10 on 18 Nov) and the cost per run. Add the 11 Dec eval result to beat 9 if it is better and on record in `docs/PROGRESS.md`.
