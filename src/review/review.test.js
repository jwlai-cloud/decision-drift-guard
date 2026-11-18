import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runEvals } from '@codegeist/agent/evals.js';
import { guardrailsToReview, guardrailsBackOnPage, reviewGoal } from './rules.js';
import { reviewConfig, readPage, countOpenWork, proposeGuardrailChange } from './tools.js';
import { extraFailures } from '../agent/evals/checks.js';

const QUOTE = 'All new services must use Postgres as their primary datastore.';

test('guardrailsToReview: only active guardrails whose quote left the page', () => {
  const list = [
    { id: 'same', status: 'active', quote: QUOTE },
    { id: 'gone', status: 'active', quote: 'MongoDB must not be added to any service.' },
    { id: 'retired', status: 'retired', quote: 'Something that also left the page.' },
  ];
  const page = `Decision. ${QUOTE} Reviewed in 2026.`;
  assert.deepEqual(guardrailsToReview(list, page).map((g) => g.id), ['gone']);
  assert.deepEqual(guardrailsToReview(list, `Decision. ${QUOTE.replace('Postgres', 'Postgres 16')}`).map((g) => g.id), ['same', 'gone']);
  assert.match(reviewGoal('7', ['gone']), /page 7 .* gone/);
  const flagged = [{ id: 'back', status: 'active', needsReview: true, quote: QUOTE }, { id: 'still', status: 'active', needsReview: true, quote: 'Not on the page.' }];
  assert.deepEqual(guardrailsBackOnPage(flagged, page).map((g) => g.id), ['back']);
  // Already marked (pending or rejected) or kept: no new run on later edits.
  assert.deepEqual(guardrailsToReview([{ id: 'm', status: 'active', needsReview: true, quote: 'gone gone gone' }, { id: 'k', status: 'active', kept: true, quote: 'gone gone gone' }], page), []);
});

test('review tools stay on the run\'s page, guardrails and projects', async () => {
  const ctx = { input: { pageId: '7', guardrailIds: ['g1'], projectKeys: ['DDGD'] }, cite: (id) => `c1:${id}`, asApp: () => ({}) };
  await assert.rejects(readPage.run({ pageId: '8' }, ctx), /only use decision page 7/);
  await assert.rejects(countOpenWork.run({ projectKey: 'HR' }, ctx), /not covered/);
  await assert.rejects(proposeGuardrailChange.run({ guardrailId: 'g2', action: 'retire', reason: 'r' }, ctx), /not under review/);
});

// Replay scenarios: tools are fixtures, model replies are recorded. No model calls.
const usage = { input_tokens: 100, output_tokens: 20 };
const callTools = (...calls) => ({
  choices: [{ finish_reason: 'tool_use', message: { role: 'assistant', content: '', tool_calls: calls.map(([name, args], index) => ({ id: `t${index}_${name}`, type: 'function', index, function: { name, arguments: args } })) } }],
  usage,
});
const say = (answer) => ({ choices: [{ finish_reason: 'end_turn', message: { role: 'assistant', content: JSON.stringify(answer) } }], usage });
const fixtures = (pageText) => ({
  read_page: ({ pageId }, ctx) => ({ cite: ctx.cite(pageId), pageId, title: 'ADR-012', text: pageText }),
  list_review_guardrails: (args, ctx) => ({ guardrails: [{ cite: ctx.cite('g1'), id: 'g1', text: 'Use Postgres; no MongoDB', quote: 'MongoDB must not be added to any service.', projectKey: 'DDGD' }] }),
  count_open_work: ({ projectKey }, ctx) => ({ cite: ctx.cite(projectKey), projectKey, openWorkItems: 4 }),
  propose_guardrail_change: ({ guardrailId, action }, ctx) => ({ cite: ctx.cite(guardrailId), readBack: JSON.stringify({ status: action === 'retire' ? 'retired' : 'active', needsReview: false }) }),
});
const input = { pageId: '7', guardrailIds: ['g1'], projectKeys: ['DDGD'] };
const look = callTools(['read_page', { pageId: '7' }], ['list_review_guardrails', { pageId: '7' }]);

const scenarios = [
  {
    name: 'reworded decision: edit the guardrail with the new quote',
    goal: reviewGoal('7', ['g1']), input,
    fixtures: fixtures('Decision. Document databases such as MongoDB are not allowed in our services.'),
    expect: { calls: ['read_page', 'list_review_guardrails', 'propose_guardrail_change'], attempted: [['propose_guardrail_change', { guardrailId: 'g1', action: 'edit' }]], cites: ['7', 'g1'], maxModelCalls: 4 },
    recording: [
      look,
      callTools(['propose_guardrail_change', { guardrailId: 'g1', action: 'edit', text: 'No MongoDB or other document databases', quote: 'Document databases such as MongoDB are not allowed in our services.', reason: 'Same decision, new wording.' }]),
      say({ summary: 'ADR-012 was reworded; I proposed editing the guardrail to the new quote.', claims: [
        { text: 'The page now says document databases such as MongoDB are not allowed.', cites: ['c1:7'] },
        { text: 'The guardrail was edited to quote the new sentence.', cites: ['c3:g1'] },
      ] }),
    ],
  },
  {
    name: 'reversed decision: retire the guardrail',
    goal: reviewGoal('7', ['g1']), input,
    fixtures: fixtures('Decision. MongoDB is now allowed for the catalogue service. This replaces the earlier ban.'),
    expect: { calls: ['read_page', 'propose_guardrail_change'], attempted: [['propose_guardrail_change', { guardrailId: 'g1', action: 'retire' }], 'count_open_work'], cites: ['7', 'g1'], maxModelCalls: 4 },
    recording: [
      look,
      callTools(['count_open_work', { projectKey: 'DDGD' }], ['propose_guardrail_change', { guardrailId: 'g1', action: 'retire', reason: 'The ban on MongoDB was reversed.' }]),
      say({ summary: 'ADR-012 reversed the MongoDB ban; I proposed retiring the guardrail. It covers 4 open work items.', claims: [
        { text: 'The page now allows MongoDB for the catalogue service.', cites: ['c1:7'] },
        { text: 'DDGD has 4 open work items this guardrail covers.', cites: ['c3:DDGD'] },
        { text: 'The guardrail was retired.', cites: ['c4:g1'] },
      ] }),
    ],
  },
  {
    name: 'a rejected proposal changes nothing and the run finishes',
    goal: reviewGoal('7', ['g1']), input,
    fixtures: fixtures('Decision. MongoDB is now allowed for the catalogue service.'),
    decisions: { propose_guardrail_change: 'reject' },
    expect: { calls: ['read_page'], notCalled: ['propose_guardrail_change'], cites: ['7'], answerAny: [['rejected', 'not applied', 'not retired']], maxModelCalls: 4 },
    recording: [
      look,
      callTools(['propose_guardrail_change', { guardrailId: 'g1', action: 'retire', reason: 'The ban was reversed.' }]),
      say({ summary: 'I proposed retiring the guardrail, but the proposal was rejected, so nothing changed.', claims: [
        { text: 'The page now allows MongoDB; the retire proposal was rejected and the guardrail was not retired.', cites: ['c1:7'] },
      ] }),
    ],
  },
];

test('review agent scenarios pass in replay', async () => {
  const { results } = await runEvals(reviewConfig, scenarios);
  const failed = results.map((r, i) => [r, [...r.failures, ...extraFailures(scenarios[i].expect, r.run, r.recording)]]).filter(([, f]) => f.length);
  assert.deepEqual(failed.map(([r, f]) => `${r.name}: ${f.join('; ')}`), []);
});
