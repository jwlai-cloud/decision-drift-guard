import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectOverview } from './overview.js';

const guardrails = [
  { id: 'g2', text: 'Use the API gateway', status: 'retired' },
  { id: 'g1', text: 'Use Postgres', status: 'active', needsReview: true, dismissReasons: [{ reason: 'x' }] },
];
const checks = [
  { projectKey: 'DDGD', issueKey: 'DDGD-3', status: 'conflict', guardrailId: 'g1', reason: 'adds MongoDB', checkedAt: '2026-11-01' },
  { projectKey: 'DDGD', issueKey: 'DDGD-5', status: 'conflict', guardrailId: 'g1', reason: 'r', checkedAt: '2026-11-03' },
  { projectKey: 'DDGD', issueKey: 'DDGD-8', status: 'conflict', guardrailId: 'g1', exception: { title: 'Exception for DDGD-8', url: 'https://x/edit/9' }, checkedAt: '2026-11-02' },
  { projectKey: 'DDGD', issueKey: 'DDGD-6', status: 'dismissed', guardrailId: 'g9', dismissReason: 'removes MongoDB' },
  { projectKey: 'DDGD', issueKey: 'DDGD-7', status: 'clear' },
  { projectKey: 'HR', issueKey: 'HR-1', status: 'conflict', guardrailId: 'g1' },
  null,
];

test('projectOverview lists guardrails, open flags and exceptions for one project', () => {
  const o = projectOverview('DDGD', guardrails, checks);
  assert.deepEqual(o.guardrails.map((g) => [g.id, g.status, g.needsReview, g.rulings]), [['g1', 'active', true, 1], ['g2', 'retired', false, 0]]);
  assert.deepEqual(o.openFlags.map((f) => f.issueKey), ['DDGD-5', 'DDGD-3']); // newest first, no exception, no other project
  assert.equal(o.openFlags[1].guardrail, 'Use Postgres');
  assert.deepEqual(o.exceptions.map((e) => [e.issueKey, e.title]), [['DDGD-8', 'Exception for DDGD-8']]);
  assert.deepEqual(o.notAConflict.map((d) => [d.issueKey, d.reason, d.guardrail]), [['DDGD-6', 'removes MongoDB', '(guardrail no longer exists)']]);
});
