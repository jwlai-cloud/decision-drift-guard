# Decision Drift Guard progress

Newest first. History before 12 Nov is in the hub's `docs/PROGRESS.md`.



## 21 Dec: Marketplace copy and recording prep (#82)

- A second app, `e80eb114-fb46-4647-ba19-9e3c822fb324`, gets the Marketplace listing, so the judging app's sharing link keeps working (ADR 0014). Deployed to production as 2.0.0 with `DDG_DAILY_CAP` 20, through `scripts/deploy-marketplace.sh`. Not installed anywhere.
- The judging app's production cap is now 50 per install per day, for recording and judging: deployed as 2.1.0.
- Checked on production: DDGD-1 flags ADR-012 with both quotes, the Rovo agent says DDGD-8 isn't blocked because ADR-007 is superseded, and Create guardrails on ADR-016 proposes three guardrails (closed without saving).
- Rovo lists two "Decision Check" agents; the blue-icon one answers. The other is probably left over from the old development install.

## 15 Dec: demo moves to the production install

- Uninstalled both development installs from `one-atlas-vzzq` and installed production (version 2) on Jira and Confluence. The app title no longer shows "(DEVELOPMENT)".
- Ran Load demo data on production: DDGD-1, DDGD-7 and DDGD-8, as before. ADR-016 is still on the site, with no guardrails.
- The project page lists a third ADR-012 guardrail that was already in production storage. Retiring it needs Create guardrails, which runs a paid extraction, so it stays.
- `docs/DEMO.md` "Before recording" now targets production: the cap, the steps right before recording, and what is already done. No model calls were made.
- Live evals need a development install, so they can't run on this site until development is installed again.

## 15 Dec: production deploy and Devpost text (#13)

- Production deployed from `main`: version 2.0.0. `DDG_DAILY_CAP` is 20 and no `EVAL_TOKEN` is set. Not installed on any site; sharing is still off.
- `docs/SUBMISSION.md`: the Devpost text. An independent review checked its claims against the code; its fixes are in.
- Demo prep on the dev site: ADR-016 created in `DDGDEMO` with the `adr` label (no guardrails yet). DDGD-1 reads "Not checked yet" and needs a recheck once the cap is raised.

## 10 Dec: Marketplace review gaps (#74, #75, #76)

- Decision quotes follow page access (#74). The issue panel shows the quote, page title and reason only to people who can open the decision page. The conflict comment no longer quotes the decision. The project page hides the reason for pages the viewer can't open.
- Superseded decisions don't flag work (#75). The check leaves out guardrails whose page is labelled superseded, and the project page drops their open flags.
- `manage:jira-configuration` stays (#76): Jira's create-project API requires it, and only Load demo data uses it. `docs/MARKETPLACE.md` gives the reason; dropping it would mean people create project DDGD themselves.
- Logs carry no personal data or site text (security requirement 6): with the runtime sync (#78), DDG's own logs and REST errors now give only an HTTP status or a fixed reason, never a response body or model text.
- ADR 0013 records these choices. `PRIVACY.md` and `docs/MARKETPLACE.md` are updated.

## 10 Dec: Marketplace listing text (#8)

- `docs/MARKETPLACE.md`: every listing field, under its limit; links; Privacy & Security answers; one justification per scope; the steps to submit.
- `PRIVACY.md`: the privacy policy the listing links to.
- An independent review checked each claim against the code. Its fixes are in. Three gaps it found are now issues: quotes shown outside page restrictions (#74), the auto-check ignores superseded pages (#75), and whether `manage:jira-configuration` is needed (#76).
- Still needed from the developer: partner account, support email, sharing on, submit (#9). Production was deployed on 15 Dec.

## 2026-12-10 (cost controls)

**Done**
- The production cap is 20 model calls per install per day (`DDG_DAILY_CAP`, set on production; it applies from the next production deploy). The code default stays 50, so dev evals are unchanged.
- The AI-off switch is the same variable at 0. Checked that every model path reads it: the work item check and guardrail extraction (`src/jobs.js`), the Decision agent (`src/agent/config.js`) and the review agent (`src/review/agent.js`), with a test (`goals.test.js`). The Rovo actions make no model calls, and the live-eval trigger refuses every request when `EVAL_TOKEN` is unset. `forge variables list -e production` showed no variables before the cap was set, so it is unset there.
- The cap is per install, so total spend is 20 calls a day times the number of installs. The "Decision Check" Rovo agent runs on the site's Rovo, outside this cap.
- Follow-up: `src/jobs.js` still calls the cap a test knob and logs a warning whenever it isn't 50, which production at 20 will do on every cold start.
- README: "Turn AI off" is replaced by "Cost controls (app owner)", since a site admin can't run `forge variables`. No code change.

## 2026-12-10: Sprint 3 live eval (score of record)

- **8 of 10 passed, 0 not run.** One run of main b915dad, deployed to dev, through the hub's `scripts/live-evals.sh`. No re-run.
- **Cost: $0.84** for 10 scenarios ($0.06 to $0.12 each), summed from the 10 per-scenario cost lines. The budget was $1.00. A local wrapper around the script summed the cost lines in `forge logs` every 30 seconds and would have killed the run above $1.00. It never fired. The cap was 80 calls for the run, and is back to 0 in deploy 6.26.0. A new EVAL_TOKEN was set for this run. It is not in the repo or in messages.
- Passed: scenarios 0, 1, 3, 4, 5, 6, 8 and 9. Both Sprint 2 failures now pass live: a rejected step is cited (8, #42) and an unreadable page is reported (9, #41). The changed prompts (rulings fenced as data, proposed pages) behaved correctly in their first live run. Scenario 7 failed only on its out-of-date check.
- Failures:
  - Scenario 7 (exception flow, all approved): the calls, their order and the citations were right. It failed only on `answerIncludes: ['draft']`. Since PR 67 the agent writes a "proposed exception page". The expectation is out of date: only the replay fixture still says "draft", so replay passes (#70).
  - Scenario 2 (superseded decision): the verdict was right, but the agent called ADR-007 superseded from the search excerpt and never opened it. The prompt requires opening both pages, so this is a real agent gap. The same failure happened on 13 Nov (#71).
- Not checked: the dev site's pages after the deploy. The logs before the run had no errors.

## 2026-12-10 (demo script)

**Done**
- `docs/DEMO.md`: the shot-by-shot demo video script, 4:20 with the Marketplace beat and 4:10 without, about 435 spoken words. The story is an invented example (solo entry). The differentiator frame is the panel's "The decision says" and "This work item says" quotes side by side. It uses the dev site's keys (DDGD-1, 7 and 8) and lists what to set up, and the gaps, before recording.
- ADR 0003 has a note: storage is not Custom Entities only, and the 13 scopes are listed with reasons.
- PRD: the exception action is "Request an exception with the agent", and the old demo outline points to `docs/DEMO.md`.
- Docs only. No code change, no deploy and no model calls.

## 2026-12-09 (eval pass rate)

**Done**
- #21: the README shows the pass rate. Replay is 10 of 10, and the Sprint 2 live run was 8 of 10 for $0.81. Both failures are fixed since (#41, #42). No paid run.

## 2026-12-09 (scope review)

**Done**
- #17: scope review against the past-winners lesson ("one thing done well").
  - Both Should items are shipped (#6, #7).
  - Cut: the overview's "unused for 90 days" list, and both Could items (Confluence spec checks, a blocking workflow validator). None is needed for the demo moment, and each could fail on a judge's site.
  - PRD updated; there are no open issues for the cut items.

## 2026-12-09 (exception flow)

**Done**
- #20: the panel's "Request exception" button, which made a page full of "(Fill in.)", is gone. The second way out is now "Draft an exception with the agent":
  - The agent drafts context, the conflicting need, options and consequences from the work item and the decision.
  - It then assigns and notifies the owner, each step approved and read back.
  - A successful draft is recorded as the work item's exception (`src/agent/hooks.js`), so the panel and the project overview show it.
  - The end-to-end run was done on 12 Nov (draft 4685825, DDGD-3).
- Checked on dev (6.5.0, combined with PR 47): the panel's three ways out are "I changed the work", "Draft an exception with the agent" and "Not a conflict". No paid run.

## 2026-12-09

**Done**
- #10: "Load demo data" now sets up every check a judge should see:
  - three decision pages: ADR-012 (current, two guardrails), ADR-007 (labelled superseded) and ADR-015 (current, no guardrail)
  - three work items, one per check, in a fixed order (DDGD-1 to 3 on an empty site)
  - Loading again creates nothing twice. The home page lists the items, and the Rovo starters name them.
  - README judge steps cover the panel agent, Rovo, Review guardrails and the project overview.
  - `app.rovo` metadata is added; it is required with `rovo:skill` from 5 Jan 2027.
  - Adds `write:label:confluence` (major version 6.0.0).
- Checked on the dev site (6.1.0, daily cap 0 while loading, so no model calls):
  - The load reused DDGD-1, created DDGD-7 and DDGD-8, and a second load created nothing new.
  - ADR-007 has the `adr` and `superseded` labels.
- #19 checked in Rovo chat (Decision Check, free):
  - DDGD-7 (cron job): "Conflicts with ADR-015", quoting both sides, with no guardrail involved.
  - DDGD-8 (catalogue to Postgres): "No conflict".
  - "Is DDGD-8 blocked by ADR-007?": "No conflict, ADR-007 (10911745) is superseded, replaced by ADR-012".

## 2026-11-18 (runtime fe4f472)

**Done**
- Runtime synced to hub fe4f472 (hub PRs 45, 46 and 48).
- #41: a failed read now returns a citable failure token. The unreadable-page scenario expects its claim through `failureIncludes`, citing `cN:failed`, and the prompt asks for that claim. A test shows a claim citing the search hit instead fails. The panels render claims with the shared timeline, which shows failed claims as "Could not read".
- Dropped this app's own cost-log wrapper: the shared handler logs one cost line per scenario now. A test checks there is exactly one.
- ADR 0012: keep the duplicate Rovo listing (coordinator); judges can pick either "Decision Check".
- Rovo chat check on the dev site (5.17.0), on both "Decision Check" copies, starter "Check DDGD-3 against our decisions": both answered "Conflicts with ADR-012", quoted DDGD-3 ("Add a MongoDB replica set…") and ADR-012 (ID 3637249, "All new services must use Postgres…"), with a link to the page. Rovo runs on the site's Rovo, not the app's Forge LLM.
- Not used: `precheck`. Tried on `notify_decision_owner`: the replay of both exception scenarios then failed (the notify call was refused). The eval runner swaps only `run` for the fixture, so a precheck that reads Confluence fails without a real client. The owner rule stays in `run()`.

## 2026-11-12

**Done**
- Confirmed `forge deploy` works from this repo on its own, with the wrapper in `vendor/llm`.
- #1: the Create guardrails modal now has a searchable project select (name and key). If the project list fails to load, the key text field comes back. Checked on the dev site: the select lists the site's projects and keeps the chosen one.
- #18: eight Decision agent tools in `src/agent/tools.js`, in the shared runtime's tool contract shape, with tests against a fake client (ADR 0006). Not wired to anything yet: they wait for the runtime.
- #2: checked both fallback paths on the dev site, with no model spend. `forge variables set DDG_MODEL_DOWN 1` made every model call fail; `DDG_DAILY_CAP 0` hit the daily cap. The panel showed "Not checked yet" with the reason, and the Create guardrails modal showed "The model was not available". Found and fixed: the panel used to show a green "No conflict" when the check had fallen back.
- #3: checked "I changed the work: check again" on the dev site. DDGD-3 showed the ADR-012 conflict. I changed its summary and description from MongoDB to a Postgres JSONB column and clicked the button. The panel then showed "No conflict with team decisions". I restored DDGD-3 afterwards, and the conflict came back.
- #4: a guardrail can be retired from the Create guardrails modal on its decision page (ADR 0007). Checked on the dev site: the first ADR-012 guardrail showed "Retired" and the active count went from 3 to 2. DDGD-3 then rechecked and was flagged against the other Postgres guardrail, not the retired one.
- #21 (part): 10 golden scenarios for the Decision agent in `src/agent/evals/scenarios.js`, and the agent's settings in `src/agent/config.js` (ADR 0008). They cover: clear conflict, paraphrased conflict, superseded decision, a "not a conflict" ruling, prompt injection, no decision, an unconfirmed current decision, the exception flow approved and with a rejected step, and an unreadable page. Replayed 10 of 10 against the hub's runtime source. In `npm test` the replay is skipped until the runtime is in `vendor/agent`. No live run yet.
- Judge path: "Load demo data" brings a retired demo guardrail back to active. Checked on the dev site (3.14.0): `demo-postgres` was retired, and after loading again the project had 3 active guardrails. It also made one more demo work item, DDGD-6.
- #19: the Decision agent runs from the issue panel on the shared runtime (`vendor/agent`), with approvals. Checked on the dev site (4.4.0 to 4.7.0):
  - Check run on DDGD-3 and DDGD-1: "conflicts with ADR-012", 3 citations each, about $0.04 a run.
  - Exception run on DDGD-3, with each step approved in the panel: draft page 4685825 under ADR-012, DDGD-3 assigned, owner notified, each read back. 6 cited findings, about $0.12.
  - Tools act as the app (Marketplace entry, no impersonation). Starting and approving need "Edit work items", checked with the person's own session. Only the starter sees the timeline. Writes are limited to the run's work item and decision page (ADR 0009).
- #21: one live eval run of the 10 scenarios: 5 of 10 passed, 37 model calls, about $0.48 (Sonnet). The daily cap was 80 for the run and is back to 50.
  - Agent gaps: it skipped `search_decisions` when a guardrail already matched, so it missed a superseded decision (scenarios 2 and 5).
  - Wording: three answers were right in substance but missed the exact phrase the scenario looks for (scenarios 6, 8 and 9). To be checked against the saved recordings in KVS `evals:last:<n>`.
- Agent reads stay app-only, and a page allowlist closes the read gap (ADR 0009). It is built when the run starts, with the person's own session. Pages the person can't open never reach the agent.
- #21 eval gaps: the prompt always runs `search_decisions`, and the check scenarios now require it. The agent reports its verdict with a new `record_verdict` tool (`conflict`, `no_conflict`, `could_not_check`), and the scenarios check that value, not the answer's wording (`src/agent/evals/checks.js`).

## 2026-11-18 (Rovo)

**Done**
- #7, #19: a Rovo agent, "Decision Check", and a `rovo:skill`, "check-against-decisions", backed by four read-only actions that reuse the Decision agent's tools and act as the person chatting (ADR 0012). Deployed (5.15.0): the agent is in the Rovo picker, but listed twice (once per install, the same as Provenance). Accepted for now; the options are in ADR 0012. No Rovo chat run yet.

## 2026-11-18 (structural checks)

**Done**
- #42: the prompt asks the agent to cite what its writes changed and the decision token of any step a person rejected. The rejected-notification scenario now checks this structurally: a kept claim must cite the draft (`90`) and the rejected `notify_decision_owner` call's decision token from the runtime's `answer.actions` (`citesRejected`). This replaces the "not notified" phrase check. A test shows an answer that says "not notified" without citing the rejection fails, and so does one that omits the draft. Replay only, no paid run.

## 2026-11-18: Sprint 2 live eval (score of record)

- **8 of 10 passed, 0 not run.** One run of main 7e47aeb (runtime d1afb41) plus this PR's cost log, deployed from this PR's branch to dev, through the hub's `scripts/live-evals.sh`. No re-run.
- **Cost: $0.81** for 10 scenarios ($0.06 to $0.12 each), summed from the new per-scenario log line in `src/agent/evals/live.js`. Exactly 10 cost lines were logged, one per scenario, each with a cost, so the sum is complete. The cap was 80 for the run and is back to 50.
- Failures:
  - Scenario 8 (notification rejected): the agent stopped correctly and said the step "was not completed", but it didn't cite the draft it created, and the phrase check wants "not notified" (this repo's #42).
  - Scenario 9 (unreadable page): the agent recorded `could_not_check`, but it cited the failed page read, which has no citation, so grounding dropped the "could not be opened" claim (this repo's #41).
- Before the run: deployed to dev, the issue panel and the project overview loaded, and the logs had no errors. A new EVAL_TOKEN was set for this run. It is not in the repo or in messages.

## 2026-11-18

**Done**
- #18 closed: the Decision agent tools have run on the shared runtime since PRs 23, 27, 28 and 31.
- #5: guardrails are marked "needs review" when their decision page changes, and a review agent proposes keep, edit or retire for approval in the new "Review guardrails" page action (ADR 0011). Checked on the dev site (5.2.0), with the daily cap at 0, so no model calls:
  - Rewording the MongoDB sentence on ADR-012 marked only that guardrail ("1 guardrail needs review").
  - The review run started, then stopped at the cap.
  - Restoring the sentence cleared the mark.
- Replay scenarios cover edit, retire and a rejected proposal.

- #6: a Jira project page, "Decision Drift Guard", lists the project's guardrails (status, needs review, decision page link, rulings), open flags, exception requests and "not a conflict" rulings. Checked on the dev site (5.6.0) for DDGD: 3 guardrails, 3 open flags, 0 exceptions, 1 ruling.

- Runtime synced to hub 74806f4:
  - A five-minute sweep re-pushes stuck runs for both agents (one trigger, because Forge allows only one five-minute trigger).
  - The panel and the review modal say "waiting for the queue" when a start couldn't reach the queue.
  - Live evals queue and poll through `liveEvalHandlers`, with this app's own checks (`liveChecks`). A test shows those checks fail a wrong verdict that the runtime alone would pass.

**Next**
- Sprint-end live eval (coordinator schedules it).

## 2026-11-13

**Done**
- Confirm run on 4.18.0 (runtime hub 34b59ff), DDGD-1: done. It searched decision pages, recorded verdict "conflict", and gave 4 cited findings for about $0.07.
- #21 live eval, score of record: **1/10 measured**.
  - 7 scenarios were not run: the site hit Forge's Sonnet limit of 500,000 tokens per minute, because the script ran scenarios back to back.
  - Of the 3 that ran: superseded detection passed. The two clear-conflict scenarios failed only because the test expected `search_decisions` before `get_decision_page`; the verdicts and citations were right. About $0.20, 13 model calls. The cap was 80 for the run and is back to 50.
- #21 live eval, second run (4.21.0, 20 s apart). **Score of record: 7/10 measured**, 2 not run (the app's daily cap of 80 was reached, counting the earlier run). 7 of the 8 that ran passed, for 35 model calls and about $0.56.
  - The one fail, the superseded decision: the verdict and citations were right, but the scenario still had the ordered search check, and the agent judged the old decision from a search excerpt without opening it. Fixed: the prompt now says to open both the old and the superseding page, and the scenario requires both pages opened, in any order.
- The search check is now order-free (`attempted: ['search_decisions']`), as the prompt promises: always search, in any order. The live-eval steps are in the README.

**Next**
- Wire the #18 tools to the shared agent runtime (this repo's #19), once runtime v1 is in `vendor/agent`.
- Fix the two agent gaps from the live eval (always search decision pages; looser verdict wording), then one more live run if the coordinator approves.

**Blocked**
- Nothing.
