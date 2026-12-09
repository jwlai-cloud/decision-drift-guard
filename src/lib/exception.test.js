import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withException, exceptionRecord } from './exception.js';

const ex = { issueKey: 'DDGD-3', guardrailId: 'g1', pageId: '9', url: 'https://x/edit/9', title: 'Supersede ADR-012' };

test('an exception shows only while the work item still conflicts with the same guardrail', () => {
  assert.deepEqual(withException({ status: 'conflict', guardrailId: 'g1' }, ex).exception, { pageId: '9', url: 'https://x/edit/9', title: 'Supersede ADR-012' });
  assert.equal(withException({ status: 'conflict', guardrailId: 'g2' }, ex).exception, undefined); // a different conflict
  assert.equal(withException({ status: 'clear', guardrailId: 'g1' }, ex).exception, undefined); // resolved
  assert.equal(withException({ status: 'pending' }, ex).exception, undefined); // a recheck is running
  const inline = { status: 'conflict', guardrailId: 'g1', exception: { title: 'old' } };
  assert.equal(withException(inline, ex), inline); // older checks keep their inline one
  assert.equal(withException(undefined, ex), undefined);
});

test('only an exception run (with a guardrail in its input) records a draft', () => {
  const draft = { issueKey: 'DDGD-3', pageId: 9, url: 'u', title: 't' };
  assert.equal(exceptionRecord({ issueKey: 'DDGD-3' }, draft), null); // a check run
  const r = exceptionRecord({ issueKey: 'DDGD-3', guardrailId: 'g1', pageId: '7' }, draft);
  assert.deepEqual({ ...r, at: undefined }, { issueKey: 'DDGD-3', guardrailId: 'g1', pageId: '9', url: 'u', title: 't', at: undefined });
});
