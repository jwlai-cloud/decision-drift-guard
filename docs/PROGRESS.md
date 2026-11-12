# Decision Drift Guard progress

Newest first. History before 12 Nov is in the hub's `docs/PROGRESS.md`.

## 2026-11-12

**Done**
- Confirmed `forge deploy` works from this repo on its own, with the wrapper in `vendor/llm`.
- #1: the Create guardrails modal now has a searchable project select (name and key). If the project list fails to load, the key text field comes back. Checked on the dev site: the select lists the site's projects and keeps the chosen one.

- #18: eight Decision agent tools in `src/agent/tools.js`, in the shared runtime's tool contract shape, with tests against a fake client (ADR 0006). Not wired to anything yet: they wait for the runtime.
- #2: checked both fallback paths on the dev site, with no model spend. `forge variables set DDG_MODEL_DOWN 1` made every model call fail; `DDG_DAILY_CAP 0` hit the daily cap. The panel showed "Not checked yet" with the reason, and the Create guardrails modal showed "The model was not available". Found and fixed: the panel used to show a green "No conflict" when the check had fallen back.
- #4: a guardrail can be retired from the Create guardrails modal on its decision page (ADR 0007). Checked on the dev site: the first ADR-012 guardrail showed "Retired" and the active count went from 3 to 2. DDGD-3 then rechecked and was flagged against the other Postgres guardrail, not the retired one.

**Next**
- #3: check the "I changed the work: check again" button on the site.

**Blocked**
- Nothing.
