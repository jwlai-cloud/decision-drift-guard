import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAbandoned, mayDecide, STALE_CANCELLER } from './runs.js';

const now = Date.parse('2026-12-10T12:00:00Z');
const run = (status, hoursAgo) => ({ status, startedBy: 'u1', createdAt: new Date(now - hoursAgo * 3600_000).toISOString() });

test('only an open run older than 24 hours is abandoned', () => {
  assert.equal(isAbandoned(run('awaiting_approval', 25), now), true);
  assert.equal(isAbandoned(run('queued', 25), now), true);
  assert.equal(isAbandoned(run('awaiting_approval', 23), now), false);
  assert.equal(isAbandoned(run('done', 100), now), false);
  assert.equal(isAbandoned(undefined, now), false);
  assert.equal(isAbandoned({ status: 'running' }, now), false); // no createdAt: never treated as abandoned
  assert.equal(isAbandoned({ ...run('awaiting_approval', 30), updatedAt: new Date(now - 3600_000).toISOString() }, now), false); // moved an hour ago
  assert.equal(isAbandoned(run('awaiting_approval', 24), now), false); // exactly a day: not yet
});

test('the starter decides; the app may only cancel, and only an abandoned run', () => {
  assert.equal(mayDecide({ run: run('awaiting_approval', 1), action: 'approve', accountId: 'u1' }, now), true);
  assert.equal(mayDecide({ run: run('awaiting_approval', 1), action: 'cancel', accountId: 'u2' }, now), false);
  assert.equal(mayDecide({ run: run('awaiting_approval', 1), action: 'cancel', accountId: STALE_CANCELLER }, now), false);
  assert.equal(mayDecide({ run: run('awaiting_approval', 30), action: 'cancel', accountId: STALE_CANCELLER }, now), true);
  assert.equal(mayDecide({ run: run('awaiting_approval', 30), action: 'approve', accountId: STALE_CANCELLER }, now), false);
});
