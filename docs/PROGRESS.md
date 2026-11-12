# Decision Drift Guard progress

Newest first. History before 12 Nov is in the hub's `docs/PROGRESS.md`.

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

**Next**
- Wire the #18 tools to the shared agent runtime (this repo's #19), once runtime v1 is in `vendor/agent`.
- The approval UI, and a live eval run for #21 once the coordinator approves the spend.

**Blocked**
- Nothing.
