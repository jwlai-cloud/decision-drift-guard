import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memoryKvs, memoryQueue, scriptedChat } from '@codegeist/agent/testing.js';
import { liveEvals } from './live.js';
import { scenarios } from './scenarios.js';

const s = scenarios[0];
const req = { headers: { 'x-eval-token': ['secret'] }, queryParameters: { scenario: ['0'], start: ['nonce01'] } };

async function runLive(recording) {
  const logs = [];
  const queue = memoryQueue();
  const kvs = memoryKvs();
  const h = liveEvals({ chat: scriptedChat(recording), kvs, queue, scenarios: [s], token: () => 'secret', log: (l) => logs.push(l) });
  await h.trigger(req);
  const job = queue.jobs.shift();
  await h.consumer(job);
  await h.consumer(job); // Forge redelivers
  return { logs, state: (await kvs.get('evals:status:0')).state };
}

test('one cost line per scenario, from the shared handler only (no double log), with real cost and tokens', async () => {
  const { logs, state } = await runLive(structuredClone(s.recording));
  assert.equal(state, 'pass');
  const cost = logs.filter((l) => 'evalCost' in l);
  assert.equal(cost.length, 1);
  assert.ok(cost[0].costUsd > 0);
  assert.ok(cost[0].tokensIn > 0 && cost[0].tokensOut > 0);
});

test('this app\'s own checks still run live: a wrong verdict fails', async () => {
  const wrong = structuredClone(s.recording).map((r) => {
    for (const c of r.choices[0].message.tool_calls ?? []) if (c.function.name === 'record_verdict') c.function.arguments = { ...c.function.arguments, verdict: 'no_conflict' };
    return r;
  });
  assert.equal((await runLive(wrong)).state, 'fail');
});
