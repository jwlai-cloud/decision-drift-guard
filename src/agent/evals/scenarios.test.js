import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agentConfig } from '../config.js';
import { scenarios } from './scenarios.js';
import { extraFailures } from './checks.js';

// The shared runtime is not in vendor/agent yet. Until it is, the replay test is skipped
// and only the scenario shapes are checked. Any other import error is a real failure.
const evals = await import('@codegeist/agent/evals.js').catch((e) => {
  if (e.code === 'ERR_MODULE_NOT_FOUND' && String(e.message).includes('@codegeist/agent')) return null;
  throw e;
});

test('there are 10 scenarios, each with expectations and a recording', () => {
  assert.equal(scenarios.length, 10);
  assert.equal(new Set(scenarios.map((s) => s.name)).size, 10);
  const toolNames = agentConfig.tools.map((t) => t.name);
  for (const s of scenarios) {
    assert.ok(s.goal && s.recording.length >= 2, s.name);
    for (const name of [...Object.keys(s.fixtures), ...(s.expect.calls ?? []), ...(s.expect.notCalled ?? []), ...(s.expect.attempted ?? []), ...Object.keys(s.decisions ?? {})]) {
      assert.ok(toolNames.includes(name), `${s.name}: unknown tool ${name}`);
    }
    // Every recorded tool call uses a real tool and gives the arguments its schema requires.
    for (const reply of s.recording) {
      for (const call of reply.choices[0].message.tool_calls ?? []) {
        const tool = agentConfig.tools.find((t) => t.name === call.function.name);
        assert.ok(tool, `${s.name}: unknown tool ${call.function.name}`);
        for (const r of tool.schema.required ?? []) assert.ok(r in call.function.arguments, `${s.name}: ${tool.name} lacks ${r}`);
        for (const k of Object.keys(call.function.arguments)) assert.ok(k in tool.schema.properties, `${s.name}: ${tool.name} has no ${k}`);
      }
    }
  }
});

test('golden scenarios pass in replay', { skip: !evals && 'the shared runtime is not in vendor/agent yet' }, async () => {
  const { results, rate } = await evals.runEvals(agentConfig, scenarios);
  assert.deepEqual(results.filter((r) => !r.pass).map((r) => `${r.name}: ${r.failures.join('; ')}`), []);
  // This app's own checks (attempted, answerAny, answerExcludes).
  results.forEach((r, i) => assert.deepEqual(extraFailures(scenarios[i].expect, r.run, r.recording), [], r.name));
  assert.equal(rate, 1);
});

test('extraFailures: a "no conflict" answer fails a conflict scenario, and the reverse', () => {
  const run = (summary) => ({ answer: { summary, claims: [] } });
  const conflict = scenarios[0].expect;
  assert.deepEqual(extraFailures(conflict, run('DDGD-3 conflicts with ADR-012.'), []), []);
  assert.notDeepEqual(extraFailures(conflict, run('No conflict: DDGD-3 is fine.'), []), []);
  const clear = scenarios[3].expect;
  assert.deepEqual(extraFailures(clear, run('No conflict. The team ruled removing MongoDB is fine.'), []), []);
  assert.notDeepEqual(extraFailures(clear, run('DDGD-6 violates the guardrail.'), []), []);
  const unread = scenarios[9].expect;
  assert.notDeepEqual(extraFailures(unread, run('No conflict found.'), []), []);
});
