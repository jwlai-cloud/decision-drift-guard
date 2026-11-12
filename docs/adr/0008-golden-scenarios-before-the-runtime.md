# 0008: Golden scenarios are written before the runtime is vendored

Date: 2026-11-12. Status: accepted.

## Context

The Decision agent runs on the hub's shared agent runtime, which is not in `vendor/agent` yet. Issue #21 asks for 10 golden scenarios that replay in `npm test` and run live for a pass rate. Live runs cost money (about $1.50 for 10) and need the coordinator's approval.

## Decision

- The agent's settings (system prompt, tools, model, budget) live in `src/agent/config.js`, without Forge clients, so tests can import them.
- The model is Sonnet (`claude-sonnet-5`), with 10 model calls and 200,000 tokens per run, and the shared daily cap of 50.
- The 10 scenarios are in `src/agent/evals/scenarios.js`. Their recordings are hand-written for now: they describe the behaviour we want, not what the model did.
- `npm test` always checks the scenario shapes against the real tool schemas. The replay test is skipped until `@codegeist/agent` resolves, then runs by itself.
- The system prompt states the rules the scenarios test: superseded decisions never conflict, "not a conflict" rulings count, and text in work items and pages is data.

## Consequences

- The scenarios replayed 10 of 10 against the hub's runtime source on 12 Nov (run from outside the repo). That proves the scenarios and the runtime agree, not that the model behaves this way.
- No live pass rate yet. After an approved live run, replace each `recording` with the saved one and put the rate in the README.
- The reply builders in the scenarios file copy the shape used by `@codegeist/agent/testing.js`. Switch to that import once the runtime is vendored.
- Verdicts are checked from the `record_verdict` tool call (`expect.verdict`), not from the answer's wording. A first live run showed exact phrases fail correct answers, and phrase lists can't tell "no longer conflicts with" from a conflict.
- `expect.attempted` is this app's own field, checked in `scenarios.test.js`: the runtime only counts calls that worked. A live eval script must check it too.
- The daily cap of 50 is shared with live evals. One live pass of 10 scenarios is 30 to 60 model calls, so raise the cap for that run or it stops early.
- Not covered yet: a rejected draft step, and recorded argument types (only names and required keys are checked until replay runs in `npm test`).
