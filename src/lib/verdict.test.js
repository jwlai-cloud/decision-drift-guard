import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verdictRecord, currentVerdict, agentConflicts } from './verdict.js';

const issue = { issueId: '10001', issueKey: 'DDGD-2', projectKey: 'DDGD', runId: 'r1' };
const run = { issueKey: 'DDGD-2', allowedPages: ['7', '15'], stateHash: 'h0', startedBy: 'alice' };

test('a check run stores its verdict with the hash taken when the run started', () => {
  const r = verdictRecord({ verdict: 'conflict', decisionPageId: '15', reason: 'cron on a server' }, run, issue, null, 'T');
  assert.deepEqual(r, { verdict: 'conflict', decisionPageId: '15', reason: 'cron on a server', by: 'alice', runId: 'r1', issueId: '10001', issueKey: 'DDGD-2', projectKey: 'DDGD', hash: 'h0', at: 'T' });
});

test('Rovo chats, exception runs, runs without a start hash and unknown verdicts store nothing', () => {
  const v = { verdict: 'conflict', reason: 'x' };
  assert.equal(verdictRecord(v, { ...run, rovo: true }, issue), null);
  assert.equal(verdictRecord(v, { ...run, guardrailId: 'g1', pageId: '7' }, issue), null);
  assert.equal(verdictRecord(v, { ...run, stateHash: undefined }, issue), null);
  assert.equal(verdictRecord({ verdict: 'maybe', reason: 'x' }, run, issue), null);
  assert.equal(verdictRecord(v, {}, issue), null);
});

test('within one run a conflict stands; a new run may replace it', () => {
  const prev = { verdict: 'conflict', runId: 'r1' };
  assert.equal(verdictRecord({ verdict: 'could_not_check', reason: 'x' }, run, issue, prev), null);
  assert.equal(verdictRecord({ verdict: 'no_conflict', reason: 'x' }, run, issue, prev), null);
  assert.equal(verdictRecord({ verdict: 'no_conflict', reason: 'x' }, run, { ...issue, runId: 'r2' }, prev).verdict, 'no_conflict');
});

test('a decision page outside the run allowlist is dropped, and the reason is capped', () => {
  const r = verdictRecord({ verdict: 'conflict', decisionPageId: '99', reason: 'y'.repeat(500) }, run, issue);
  assert.equal(r.decisionPageId, null);
  assert.equal(r.reason.length, 300);
  assert.equal(verdictRecord({ verdict: 'conflict', decisionPageId: '7', reason: 'r' }, { ...run, allowedPages: undefined }, issue).decisionPageId, null);
});

test('the panel shows a verdict only for the unchanged work item, and its reason only to the starter', () => {
  const v = { verdict: 'conflict', hash: 'h1', by: 'alice', reason: 'quotes the restricted ADR', pageUrl: 'u', at: 'T' };
  assert.deepEqual(currentVerdict(v, 'h1', 'alice'), { verdict: 'conflict', pageUrl: 'u', at: 'T', reason: 'quotes the restricted ADR' });
  assert.equal(currentVerdict(v, 'h1', 'bob').reason, null);
  assert.equal(currentVerdict(v, 'h1', undefined).reason, null);
  assert.equal(currentVerdict(v, 'h2', 'alice'), null);
  assert.equal(currentVerdict(undefined, 'h1', 'alice'), null);
});

test('the overview lists agent conflicts on open, visible work still matching its last check, without reasons', () => {
  const vs = [
    { verdict: 'conflict', projectKey: 'DDGD', issueKey: 'DDGD-2', reason: 'a', hash: 'a', at: '2' },
    { verdict: 'conflict', projectKey: 'DDGD', issueKey: 'DDGD-4', reason: 'b', hash: 'b', at: '3' }, // done
    { verdict: 'conflict', projectKey: 'DDGD', issueKey: 'DDGD-5', reason: 'c', hash: 'c', at: '4' }, // not visible
    { verdict: 'no_conflict', projectKey: 'DDGD', issueKey: 'DDGD-6', reason: 'd', hash: 'd', at: '5' },
    { verdict: 'conflict', projectKey: 'OPS', issueKey: 'OPS-1', reason: 'e', hash: 'e', at: '6' },
    { verdict: 'conflict', projectKey: 'DDGD', issueKey: 'DDGD-7', reason: 'f', hash: 'f', at: '9' },
    { verdict: 'conflict', projectKey: 'DDGD', issueKey: 'DDGD-8', reason: 'g', hash: 'old', at: '9' }, // edited since
  ];
  const visible = new Map(['DDGD-2', 'DDGD-6', 'DDGD-7', 'DDGD-8', 'OPS-1'].map((k) => [k, { done: false }]).concat([['DDGD-4', { done: true }]]));
  const hashes = new Map([['DDGD-2', 'a'], ['DDGD-4', 'b'], ['DDGD-6', 'd'], ['DDGD-7', 'f'], ['DDGD-8', 'new']]);
  assert.deepEqual(agentConflicts(vs, 'DDGD', visible, hashes), [{ issueKey: 'DDGD-7', at: '9' }, { issueKey: 'DDGD-2', at: '2' }]);
});

test('forViewer: decision text only for viewers who can open the page (#74)', async () => {
  const { forViewer } = await import('./verdict.js');
  const g = { id: 'g1', text: 'Use one event bus', quote: 'All services publish to one bus.', pageId: '7', pageTitle: 'ADR-016', pageUrl: 'https://x/7', status: 'active' };
  const check = { status: 'conflict', guardrailId: 'g1', reason: 'The decision says all services publish to one bus.', issueQuote: 'add Kafka' };
  assert.deepEqual(forViewer(g, check, ['7']), { guardrail: g, check }); // can open: everything
  for (const openable of [['8'], [], null]) { // can't open, or the access check failed
    const out = forViewer(g, check, openable);
    assert.deepEqual(out.guardrail, { id: 'g1', text: 'Use one event bus', pageUrl: 'https://x/7', status: 'active', hidden: true });
    assert.equal(out.check.reason, '');
    assert.equal(out.check.issueQuote, 'add Kafka'); // the work item's own words stay
    assert.equal(JSON.stringify(out).includes('publish to one bus'), false);
  }
  assert.equal(forViewer({ ...g, pageId: undefined }, check, ['7']).guardrail.hidden, true); // no page: hidden
  assert.equal(forViewer(undefined, check, null).check.reason, ''); // guardrail gone: reason hidden too
  assert.deepEqual(forViewer(undefined, { status: 'clear', note: 'n' }, null).check, { status: 'clear', note: 'n' });
});
