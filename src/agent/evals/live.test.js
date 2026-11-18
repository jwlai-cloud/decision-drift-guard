import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memoryKvs, memoryQueue, scriptedChat } from '@codegeist/agent/testing.js';
import { liveEvals } from './live.js';
import { scenarios } from './scenarios.js';

const s = scenarios[0];
const req = { headers: { 'x-eval-token': ['secret'] }, queryParameters: { scenario: ['0'], start: ['nonce01'] } };

async function runLive(recording, { kvs = memoryKvs(), logs = [] } = {}) {
  const queue = memoryQueue();
  const h = liveEvals({ chat: scriptedChat(recording), kvs, queue, scenarios: [s], token: () => 'secret', log: (l) => logs.push(l) });
  await h.trigger(req);
  const job = queue.jobs.shift();
  await h.consumer(job);
  return { h, job, logs, kvs };
}

test('each live scenario logs one cost line with real cost and tokens; a redelivered job logs none', async () => {
  const { h, job, logs } = await runLive(structuredClone(s.recording));
  await h.consumer(job); // Forge redelivers
  const cost = logs.filter((l) => 'evalCost' in l);
  assert.equal(cost.length, 1);
  assert.equal(cost[0].name, s.name);
  assert.equal(cost[0].state, 'pass');
  assert.ok(cost[0].costUsd > 0);
  assert.ok(cost[0].tokensIn > 0 && cost[0].tokensOut > 0);
});

test('a failed run logs its cost too; a stale job logs nothing; a KVS read error does not throw', async () => {
  // Wrong verdict: the app's own check fails it.
  const wrong = structuredClone(s.recording).map((r) => {
    for (const c of r.choices[0].message.tool_calls ?? []) if (c.function.name === 'record_verdict') c.function.arguments = { ...c.function.arguments, verdict: 'no_conflict' };
    return r;
  });
  const { logs } = await runLive(wrong);
  assert.equal(logs.filter((l) => 'evalCost' in l)[0].state, 'fail');

  const stale = [];
  const queue = memoryQueue();
  const h = liveEvals({ chat: scriptedChat([]), kvs: memoryKvs(), queue, scenarios: [s], token: () => 'secret', log: (l) => stale.push(l) });
  await h.consumer({ body: { evalScenario: 0, nonce: 'never-started' } });
  assert.equal(stale.filter((l) => 'evalCost' in l).length, 0);

  // The wrapper's own first read fails: logged, not thrown.
  const mem = memoryKvs();
  let fail = true;
  const flaky = { ...mem, get: async (k) => (k.startsWith('evals:status') && fail ? ((fail = false), Promise.reject(new Error('kvs down'))) : mem.get(k)) };
  const out = await runLive(structuredClone(s.recording), { kvs: flaky });
  assert.ok(out.logs.some((l) => l.error?.startsWith('status not read')));
});
