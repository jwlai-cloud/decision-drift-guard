# Decision Drift Guard

Your decisions, checked on every change. See `docs/PRD.md` and `docs/adr/`.

## Try it (judge steps)

1. Install the app on Jira and on Confluence.
2. In Confluence, open **Apps → Decision Drift Guard** and click **Load demo data**. You need to be a site admin. It creates:
   - three decision pages: ADR-012 (current, with two confirmed guardrails), ADR-007 (superseded) and ADR-015 (current, no guardrail)
   - project **DDGD** with three work items, one per check (DDGD-1 to 3 on an empty project; the home page shows the actual keys): **DDGD-1** adds MongoDB (conflicts with a guardrail), **DDGD-2** adds a cron job on an application server (conflicts with ADR-015, which has no guardrail), **DDGD-3** moves catalogue data to Postgres (goes against ADR-007, which is superseded, so no conflict).
3. Open **DDGD-1**. It has a comment from the app. Open the **Decision Drift Guard** panel from the apps button under the title.
4. In the panel, try **Check with the agent**, then, on a conflict, **Request an exception with the agent**: each change waits for your approval and is read back.
5. In Rovo chat, pick the **Decision Check** agent and click a starter, for example "Check DDGD-1 against our decisions". The picker lists Decision Check twice (once per install); pick either, both answer the same.
6. Edit the ADR-012 page so a guardrail's sentence changes, then open **••• → Apps → Review guardrails**: the changed guardrail is marked "needs review" and the agent proposes keep, edit or retire.
7. In Jira, open the **Decision Drift Guard** project page in DDGD for the overview of guardrails, open flags and exceptions.
8. On any decision page: **••• → Apps → Create guardrails**.

Loading demo data again is safe: it creates nothing twice.

## Cost controls (app owner)

Model calls are billed to the app owner, not to the site that installs the app. These controls are for the owner. A site admin can't change them.

- **Production cap: 50 model calls per install per day for the judging app, 20 for the Marketplace copy** (UTC day; ADR 0014). The cap is per install, so total spend grows with the number of installs. Only a lower cap, or 0, limits spend across all installs. It is set with `forge variables set -e production DDG_DAILY_CAP <n>` (for the copy, through `scripts/deploy-marketplace.sh forge ...`) and applies from the next production deploy. The judging app runs at 50 since 21 Dec (version 2.1.0). The code default, used when the variable is unset, is 50.
- **AI-off switch: set the cap to 0, then deploy.**

  ```bash
  forge variables set -e production DDG_DAILY_CAP 0
  forge deploy -e production
  ```

  - Every model path reads this one cap: the check on each work item change, guardrail extraction, the Decision agent and the review agent. At 0 none of them calls a model.
  - Work items that are created or changed show "Not checked yet". An unchanged work item keeps its last result. Agent runs stop with "daily cap of 0 model calls reached". "Create guardrails" falls back to sentences from the page that read like rules, under "The model was not available". Confirmed guardrails, rulings, exceptions and the overview keep working.
  - The Rovo actions only read Jira and Confluence. They make no model calls of their own. The "Decision Check" Rovo agent runs on the site's Rovo, not on this app's Forge LLM calls, so this cap doesn't apply to it, and turning AI off here doesn't turn it off.
  - To turn AI back on, set the cap to a number above 0 and deploy again. Don't unset it: an unset cap means the default of 50.
- **Turning sharing off** in the developer console stops new installs through the sharing link. It doesn't remove installs that already exist: they keep running, within the cap, until a site admin uninstalls the app. To stop their model calls, set the cap to 0.

## Develop

Forge CLI 15 needs Node 22.23.4 or newer.

```bash
npm install
npm test
forge lint
forge deploy -e development
forge install --upgrade --demo-site -p Jira -e development
forge install --upgrade --demo-site -p Confluence -e development
forge logs -e development --since 15m
```

- A scope change is a major version: add `--approve MAJOR_VERSION_RULE` to `forge deploy`, then upgrade both installs.
- Every model call costs money. There is no free allowance. The cap is 50 calls per install per day (`src/jobs.js`).
- To test the fallback paths without model spend, set a Forge variable and redeploy: `forge variables set -e development DDG_MODEL_DOWN 1` makes every model call fail, and `forge variables set -e development DDG_DAILY_CAP 0` hits the daily cap. Unset it (`forge variables unset -e development <name>`) and redeploy when done. Use new text: cached answers skip both.
- Live eval of the 10 golden scenarios (spends real model calls; runs once at sprint end): the static web trigger `ddg-live-evals` queues one scenario, and a 300-second consumer runs it with this app's own checks. Results are in KVS under `evals:status:<n>`.
  - Needs the `EVAL_TOKEN` secret: `forge variables set -e development --encrypt EVAL_TOKEN <random>`.
  - Get the URL with `forge webtrigger create -f ddg-live-evals -s <site> -p Jira -e development`, then from the hub: `EVAL_TOKEN=... scripts/live-evals.sh <url>`. The script waits 20 s between scenarios and counts a token-limited one as not run.
  - Raise the cap for the run (`forge variables set -e development DDG_DAILY_CAP 80`, redeploy), then unset it and redeploy.
- **Pass rate.** The 10 golden scenarios (a clear conflict, a paraphrased conflict, a superseded decision, a dismissed reason, prompt injection in the work item, and more) are in `src/agent/evals/scenarios.js`.
  - Replay, in `npm test`: 10 of 10 pass.
  - Live, Sprint 3 run on 10 Dec: 8 of 10 passed, for $0.84 in model calls. Both Sprint 2 failures (#41, #42) now pass live.
  - The two failures:
    - The exception flow did everything right, but the scenario still looks for the word "draft", and the agent now writes "proposed exception page". The check is out of date, not the agent (#70).
    - The superseded decision got the right verdict, but the agent took "superseded" from a search excerpt without opening the old page, which the prompt requires (#71).
  - Sprint 2 run on 18 Nov: 8 of 10, for $0.81.

## Where things are

| Path | What |
|---|---|
| `manifest.yml` | Modules, scopes, storage, Rovo agent and actions |
| `src/index.js` | Resolvers, Jira trigger, queue consumers, web triggers |
| `src/jobs.js` | The fast model jobs: extract guardrails, check a work item |
| `src/permissions.js` | Rights checks made as the person before the app writes |
| `src/agent/` | The Decision agent: tools, prompt, page allowlist, replay evals (`evals/`) |
| `src/review/` | The review agent: proposes guardrail changes when a decision page changes |
| `src/rovo/` | Read-only Rovo actions for the Decision Check agent |
| `src/lib/` | Plain logic with unit tests: scope, quote rule, prompts, overview, verdicts, runs |
| `src/store.js` | Guardrails (Jira project property), checks, exceptions, verdicts and jobs (Forge storage) |
| `src/demo.js` | Load demo data |
| `src/frontend/` | UI Kit screens: guardrails modal, issue panel, project overview, home page |
| `vendor/agent`, `vendor/llm` | Copies of the shared agent runtime and model wrapper. Change them in the hub, then sync |
