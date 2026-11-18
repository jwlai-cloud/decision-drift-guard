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

test('live evals run this app\'s own checks: a wrong verdict fails a scenario the runtime would pass', async () => {
  const { liveEvalHandlers } = await import('@codegeist/agent/evals.js');
  const { memoryKvs, memoryQueue, scriptedChat } = await import('@codegeist/agent/testing.js');
  const { liveChecks } = await import('./checks.js');
  const s = scenarios[0]; // clear conflict
  const wrong = structuredClone(s.recording).map((r) => {
    for (const c of r.choices[0].message.tool_calls ?? []) if (c.function.name === 'record_verdict') c.function.arguments = { ...c.function.arguments, verdict: 'no_conflict' };
    return r;
  });
  const run = async (recording, checks) => {
    const kvs = memoryKvs();
    const queue = memoryQueue();
    const h = liveEvalHandlers({ agentConfig, scenarios: [s], chat: scriptedChat(recording), kvs, queue, token: () => 'secret', log() {}, ...(checks && { checks }) });
    await h.trigger({ headers: { 'x-eval-token': ['secret'] }, queryParameters: { scenario: ['0'], start: ['nonce01'] } });
    await h.consumer(queue.jobs[0]);
    return (await kvs.get('evals:status:0')).state;
  };
  assert.equal(await run(wrong), 'pass'); // the runtime's checks alone miss the wrong verdict
  assert.equal(await run(wrong, liveChecks), 'fail');
  assert.equal(await run(structuredClone(s.recording), liveChecks), 'pass');
});

test('the rejected-notification scenario needs the rejection and the draft cited, not a phrase', async () => {
  const { runEvals } = await import('@codegeist/agent/evals.js');
  const s = scenarios.find((x) => x.name.startsWith('exception flow: the notification is rejected'));
  const withClaims = (claims) => ({ ...s, recording: [...structuredClone(s.recording).slice(0, -1), { choices: [{ finish_reason: 'end_turn', message: { role: 'assistant', content: JSON.stringify({ summary: 'Done.', claims }) } }], usage: { input_tokens: 1, output_tokens: 1 } }] });
  const failuresOf = async (sc) => {
    const [r] = (await runEvals(agentConfig, [sc])).results;
    return [...r.failures, ...extraFailures(sc.expect, r.run, r.recording)];
  };
  assert.deepEqual(await failuresOf(s), []);
  // Says "not notified" in words, but doesn't cite the rejection: fails.
  const noRejection = await failuresOf(withClaims([{ text: 'Draft created.', cites: ['c3:90'] }, { text: 'Assigned; the owner was not notified.', cites: ['c4:DDGD-8'] }]));
  assert.deepEqual(noRejection.filter((f) => /rejected notify_decision_owner/.test(f)).length, 1, noRejection.join('; '));
  // Cites the rejection but claims the opposite: fails twice (no negation, and the exclude guard).
  const contradiction = await failuresOf(withClaims([{ text: 'Draft created.', cites: ['c3:90'] }, { text: 'Assigned, and the owner was notified.', cites: ['c4:DDGD-8', 'c5:decision'] }]));
  assert.ok(contradiction.some((f) => /says it was not done/.test(f)) && contradiction.some((f) => /must not say/.test(f)), contradiction.join('; '));
  // Cites a token from the wrong call: grounding drops it, so the rejection is uncited.
  const wrongToken = await failuresOf(withClaims([{ text: 'Draft created.', cites: ['c3:90'] }, { text: 'The owner was not notified.', cites: ['c4:decision'] }]));
  assert.ok(wrongToken.some((f) => /rejected notify_decision_owner/.test(f)), wrongToken.join('; '));
  // Cites the rejection but not the draft: fails.
  const noDraft = await failuresOf(withClaims([{ text: 'Assigned.', cites: ['c4:DDGD-8'] }, { text: 'Not notified: rejected.', cites: ['c5:decision'] }]));
  assert.ok(noDraft.some((f) => /cite 90/.test(f)), noDraft.join('; '));
});

test('an unreadable page must be reported in a claim citing its failure token', async () => {
  const { runEvals } = await import('@codegeist/agent/evals.js');
  const s = scenarios.find((x) => x.name.startsWith('a decision page that cannot be read'));
  const recording = structuredClone(s.recording);
  const last = recording.at(-1);
  const answer = JSON.parse(last.choices[0].message.content);
  answer.claims = answer.claims.map((c) => (c.cites.includes('c4:failed') ? { ...c, cites: ['c3:404'] } : c)); // cites the search hit instead
  last.choices[0].message.content = JSON.stringify(answer);
  const [r] = (await runEvals(agentConfig, [{ ...s, recording }])).results;
  assert.ok(r.failures.some((f) => /no failure claim/.test(f)), r.failures.join('; '));
});
