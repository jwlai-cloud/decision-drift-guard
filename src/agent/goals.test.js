import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agentGoal } from './goals.js';

const issue = { key: 'DDGD-3', projectKey: 'DDGD' };

test('agentGoal names the work item, its project and the decision page', () => {
  assert.match(agentGoal('check', issue), /^Check DDGD-3 \(Jira project DDGD\)/);
  const g = agentGoal('exception', issue, { pageId: '7', pageTitle: 'ADR-012:\n Use   Postgres' });
  assert.match(g, /decision page 7 \("ADR-012: Use Postgres"\)/);
  assert.match(g, /assign DDGD-3 to the decision owner/);
});

test('agentGoal refuses an exception without a decision, and unknown modes', () => {
  assert.throws(() => agentGoal('exception', issue), /No conflicting decision/);
  assert.throws(() => agentGoal('delete everything', issue), /Unknown agent mode/);
});
