# Decision Drift Guard

Your decisions, checked on every change. See `docs/PRD.md` and `docs/adr/`.

## Try it (judge steps)

1. Install the app on Jira and on Confluence.
2. In Confluence, open **Apps → Decision Drift Guard** and click **Load demo data**. You need to be a site admin.
3. Open the linked work item. It has a comment from the app. Open the **Decision Drift Guard** panel from the apps button under the title.
4. Create your own work item in project **DDGD** that adds MongoDB. A comment appears within about 10 seconds.
5. In the panel, try **Request exception** (creates a draft page under the decision) or **Not a conflict**.
6. On any decision page: **••• → Apps → Create guardrails**.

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
- Live eval of the 10 golden scenarios (spends real model calls, so ask first): the static web trigger `ddg-live-evals` runs one scenario per request and needs the `EVAL_TOKEN` secret (`forge variables set -e development --encrypt EVAL_TOKEN <random>`). Get its URL with `forge webtrigger create -f ddg-live-evals -s <site> -p Jira -e development`, then from the hub: `EVAL_TOKEN=... scripts/live-evals.sh <url> 1`.
  - Raise the cap for the run (`forge variables set -e development DDG_DAILY_CAP 80`, redeploy), then unset it and redeploy.
  - Forge limits Sonnet to 500,000 tokens per minute per site. Wait about 20 seconds between scenarios. A scenario that hits the limit made no model call: count it as not run, not as a fail.
  - Failure reasons are in `forge logs` (lines with `"eval"`), and each run's recording is in KVS under `evals:last:<n>`.

## Where things are

| Path | What |
|---|---|
| `manifest.yml` | Modules, scopes, storage |
| `src/index.js` | Resolvers, Jira trigger, async consumer |
| `src/jobs.js` | The two model jobs: extract guardrails, check a work item |
| `src/lib/` | Plain logic with unit tests: scope filter, quote rule, prompts |
| `src/store.js` | Guardrails (Jira project property), checks and jobs (Forge storage) |
| `src/demo.js` | Load demo data |
| `src/frontend/` | UI Kit screens: guardrails modal, issue panel, home page |
| `../../packages/shared/llm` | `@forge/llm` wrapper shared by all apps |
