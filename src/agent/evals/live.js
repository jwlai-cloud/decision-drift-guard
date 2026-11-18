// Live evals: the shared handlers (hub liveEvalHandlers) with this app's own checks, plus one log
// line per scenario with its real cost. The shared handler stores costUsd only in KVS, which the
// CLI can't read, so a run's cost is summed from `forge logs` (same pattern as Departure Kit PR 54).
import { liveEvalHandlers } from '@codegeist/agent/evals.js';
import { agentConfig } from '../config.js';
import { scenarios as golden } from './scenarios.js';
import { liveChecks } from './checks.js';

export function liveEvals({ chat, kvs, queue, scenarios = golden, log = (l) => console.log(JSON.stringify(l)), ...rest }) {
  const h = liveEvalHandlers({ agentConfig, scenarios, chat, kvs, queue, checks: liveChecks, log, ...rest });
  const read = async (n) => {
    try {
      return await kvs.get(`evals:status:${n}`);
    } catch (e) {
      log({ evalCost: n, error: `status not read: ${e?.message ?? e}` });
      return null;
    }
  };
  return {
    ...h,
    // Logs only when this delivery ran the scenario: the status was pending for this nonce and now
    // holds a result. A duplicate or stale delivery logs nothing. costUsd null: saved without it.
    async consumer(event) {
      const n = event?.body?.evalScenario;
      const nonce = event?.body?.nonce;
      const before = Number.isInteger(n) ? await read(n) : null;
      await h.consumer(event);
      if (before?.state !== 'pending' || before.nonce !== nonce) return;
      const s = await read(n);
      if (!s || s.nonce !== nonce || !['pass', 'fail', 'notrun'].includes(s.state)) return;
      log({ evalCost: n, name: s.name ?? null, state: s.state, costUsd: s.costUsd ?? null, tokensIn: s.usage?.in ?? null, tokensOut: s.usage?.out ?? null });
    },
  };
}
