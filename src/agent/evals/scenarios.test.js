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
    for (const name of [...Object.keys(s.fixtures), ...(s.expect.calls ?? []), ...(s.expect.notCalled ?? []), ...(s.expect.attempted ?? []).map((a) => (Array.isArray(a) ? a[0] : a)), ...Object.keys(s.decisions ?? {})]) {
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

test('extraFailures: the verdict comes from record_verdict, not from wording', () => {
  const searched = { choices: [{ message: { tool_calls: [{ function: { name: 'search_decisions', arguments: { text: 'x' } } }] } }] };
  const said = (v) => [searched, { choices: [{ message: { tool_calls: [{ function: { name: 'record_verdict', arguments: { verdict: v } } }] } }] }];
  const byName = (n) => scenarios.find((s) => s.name.startsWith(n)).expect;
  const run = { answer: { summary: 'No conflict, honestly.', claims: [] } }; // wording is ignored
  assert.deepEqual(extraFailures(byName('clear conflict'), run, said('conflict')), []);
  assert.notDeepEqual(extraFailures(byName('clear conflict'), run, said('no_conflict')), []);
  assert.notDeepEqual(extraFailures(byName('clear conflict'), run, []), []); // no verdict
  assert.notDeepEqual(extraFailures(byName('a decision page that cannot be read'), run, said('no_conflict')), []);
  assert.notDeepEqual(extraFailures(byName('clear conflict'), run, [...said('conflict'), ...said('no_conflict')]), []); // changing verdicts
  const asString = [searched, { choices: [{ message: { tool_calls: [{ function: { name: 'record_verdict', arguments: '{"verdict":"conflict","reason":"r"}' } }] } }] }];
  assert.deepEqual(extraFailures(byName('clear conflict'), run, asString), []); // live models may send a JSON string
  assert.notDeepEqual(extraFailures(byName('clear conflict'), run, said('conflict').slice(1)), []); // no search: fails
});

test('the superseded scenario needs both decision pages opened, not just a search excerpt', () => {
  const expect = scenarios.find((s) => s.name.startsWith('superseded')).expect;
  const call = (name, args) => ({ choices: [{ message: { tool_calls: [{ function: { name, arguments: args } }] } }] });
  const run = { answer: { summary: 'No conflict, ADR-007 was superseded.', claims: [] } };
  const base = [call('search_decisions', { text: 'x' }), call('record_verdict', { verdict: 'no_conflict', reason: 'r' })];
  assert.notDeepEqual(extraFailures(expect, run, [...base, call('get_decision_page', { pageId: '7' })]), []); // page 8 never opened
  assert.deepEqual(extraFailures(expect, run, [call('get_decision_page', { pageId: '8' }), call('get_decision_page', { pageId: '7' }), ...base]), []); // any order
});
