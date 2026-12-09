import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verdictRecord, currentVerdict, agentConflicts } from './verdict.js';

const issue = { issueId: '10001', issueKey: 'DDGD-2', projectKey: 'DDGD', hash: 'h1' };
const run = { issueKey: 'DDGD-2', allowedPages: ['7', '15'] };

test('a panel run stores its verdict; Rovo chats and unknown verdicts do not', () => {
  const r = verdictRecord({ verdict: 'conflict', decisionPageId: '15', reason: 'cron on a server' }, run, issue, 'T');
  assert.deepEqual(r, { verdict: 'conflict', decisionPageId: '15', reason: 'cron on a server', issueId: '10001', issueKey: 'DDGD-2', projectKey: 'DDGD', hash: 'h1', at: 'T' });
  assert.equal(verdictRecord({ verdict: 'conflict', reason: 'x' }, { ...run, rovo: true }, issue), null);
  assert.equal(verdictRecord({ verdict: 'maybe', reason: 'x' }, run, issue), null);
  assert.equal(verdictRecord({ verdict: 'conflict', reason: 'x' }, {}, issue), null);
});

test('a decision page outside the run allowlist is dropped, and the reason is capped', () => {
  const r = verdictRecord({ verdict: 'conflict', decisionPageId: '99', reason: 'y'.repeat(500) }, run, issue);
  assert.equal(r.decisionPageId, null);
  assert.equal(r.reason.length, 300);
  assert.equal(verdictRecord({ verdict: 'conflict', decisionPageId: '7', reason: 'r' }, { issueKey: 'DDGD-2' }, issue).decisionPageId, null); // no allowlist
});

test('a verdict shows only for the unchanged work item', () => {
  const v = { verdict: 'no_conflict', hash: 'h1' };
  assert.equal(currentVerdict(v, 'h1'), v);
  assert.equal(currentVerdict(v, 'h2'), null);
  assert.equal(currentVerdict(undefined, 'h1'), null);
});

test('the overview lists agent conflicts on open work the viewer can see', () => {
  const vs = [
    { verdict: 'conflict', projectKey: 'DDGD', issueKey: 'DDGD-2', reason: 'a', at: '2' },
    { verdict: 'conflict', projectKey: 'DDGD', issueKey: 'DDGD-4', reason: 'b', at: '3' }, // done
    { verdict: 'conflict', projectKey: 'DDGD', issueKey: 'DDGD-5', reason: 'c', at: '4' }, // not visible
    { verdict: 'no_conflict', projectKey: 'DDGD', issueKey: 'DDGD-6', reason: 'd', at: '5' },
    { verdict: 'conflict', projectKey: 'OPS', issueKey: 'OPS-1', reason: 'e', at: '6' },
    { verdict: 'conflict', projectKey: 'DDGD', issueKey: 'DDGD-7', reason: 'f', at: '9' },
  ];
  const visible = new Map([['DDGD-2', { done: false }], ['DDGD-4', { done: true }], ['DDGD-6', { done: false }], ['DDGD-7', { done: false }], ['OPS-1', { done: false }]]);
  assert.deepEqual(agentConflicts(vs, 'DDGD', visible).map((v) => v.issueKey), ['DDGD-7', 'DDGD-2']);
});
