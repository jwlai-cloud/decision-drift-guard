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

const visible = new Map(['DDGD-3', 'DDGD-5', 'DDGD-6', 'DDGD-7', 'DDGD-8', 'DDGD-9', 'DDGD-10', 'HR-1'].map((k) => [k, { done: k === 'DDGD-9' }]));
checks.push(
  { projectKey: 'DDGD', issueKey: 'DDGD-9', status: 'conflict', guardrailId: 'g1', checkedAt: '2026-11-04' }, // done
  { projectKey: 'DDGD', issueKey: 'DDGD-10', status: 'conflict', guardrailId: 'g2', checkedAt: '2026-11-05' }, // retired guardrail
  { projectKey: 'DDGD', issueKey: 'DDGD-11', status: 'conflict', guardrailId: 'g1', checkedAt: '2026-11-06' }, // hidden or deleted
);

test('projectOverview lists guardrails, open flags and exceptions for one project', () => {
  const o = projectOverview('DDGD', guardrails, checks, visible);
  assert.deepEqual(o.guardrails.map((g) => [g.id, g.status, g.needsReview, g.rulings]), [['g1', 'active', true, 1], ['g2', 'retired', false, 0]]);
  assert.deepEqual(o.openFlags.map((f) => f.issueKey), ['DDGD-5', 'DDGD-3']); // newest first, no exception, no other project
  assert.equal(o.openFlags[1].guardrail, 'Use Postgres');
  assert.deepEqual(o.exceptions.map((e) => [e.issueKey, e.url]), [['DDGD-8', 'https://x/edit/9']]);
  assert.equal('pageTitle' in o.guardrails[0], false); // no decision page titles for viewers without access
  assert.deepEqual(o.notAConflict.map((d) => [d.issueKey, d.reason, d.guardrail]), [['DDGD-6', 'removes MongoDB', '(guardrail no longer exists)']]);
});

test('projectOverview leaves out hidden, deleted and done work, and retired guardrails', () => {
  const o = projectOverview('DDGD', guardrails, checks, visible, { truncated: true });
  const keys = [...o.openFlags, ...o.exceptions, ...o.notAConflict].map((x) => x.issueKey);
  assert.equal(keys.includes('DDGD-11'), false); // not visible to the viewer, or deleted
  assert.equal(keys.includes('DDGD-9'), false); // done
  assert.equal(keys.includes('DDGD-10'), false); // its guardrail is retired
  assert.equal(o.truncated, true);
  const noUrl = projectOverview('DDGD', guardrails, [{ projectKey: 'DDGD', issueKey: 'DDGD-8', status: 'conflict', guardrailId: 'g1', exception: { title: 't' } }], visible);
  assert.equal(noUrl.exceptions[0].url, null);
});
