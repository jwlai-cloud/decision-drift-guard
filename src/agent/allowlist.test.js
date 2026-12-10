import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAllowlist, pageAllowed } from './allowlist.js';
import { searchDecisions, getDecisionPage } from './tools.js';

// Fake Confluence search: answers by CQL, as the person would see it.
const client = (byCql) => {
  const calls = [];
  const requestConfluence = async (r) => {
    const cql = decodeURIComponent(r.value.split('cql=')[1].split('&')[0]);
    calls.push(cql);
    const hit = Object.entries(byCql).find(([k]) => cql.includes(k));
    return { ok: true, status: 200, text: async () => JSON.stringify({ results: hit ? hit[1] : [] }) };
  };
  return { calls, requestConfluence };
};

test('buildAllowlist: decision labels plus the spaces of the guardrail pages, as the person sees them', async () => {
  const c = client({ 'id in (7)': [{ content: { id: '7', space: { key: 'ARCH' } } }], 'type = page AND': [{ content: { id: '8' } }] });
  const ids = await buildAllowlist(c, ['7', '7', 'x"; drop']);
  assert.deepEqual(ids, ['7', '8']); // the guardrail page is kept even if the space search cuts it off
  assert.match(c.calls[0], /^id in \(7\)$/); // junk IDs never reach CQL
  assert.match(c.calls[1], /label in \("adr",.*\) OR space in \("ARCH"\)/);
});

const ctxWith = (allowedPages, routes) => ({
  input: { issueKey: 'DDGD-3', ...(allowedPages && { allowedPages }) },
  cite: (id) => `c1:${id}`,
  asApp: () => ({
    requestConfluence: async (r) => ({ ok: true, status: 200, text: async () => JSON.stringify(routes(r.value)) }),
  }),
});

test('the read tools return only pages on the run\'s list', async () => {
  const search = () => ({ results: [{ content: { id: '7', title: 'ADR-012' } }, { content: { id: '99', title: 'Secret HR page' } }] });
  const out = await searchDecisions.run({ text: 'mongo' }, ctxWith(['7'], search));
  assert.deepEqual(out.results.map((r) => r.pageId), ['7']);
  await assert.rejects(getDecisionPage.run({ pageId: '99' }, ctxWith(['7'], () => ({}))), /not available to this run/);
});

test('a real run without a list gets no pages', async () => {
  assert.equal(pageAllowed({ input: { issueKey: 'DDGD-3' } }, '7'), false);
  assert.equal(pageAllowed({ input: {} }, '7'), true); // tool unit tests only
  assert.equal(pageAllowed({ input: { allowedPages: ['7'] } }, '8'), false); // a list always applies
  assert.equal(pageAllowed({ input: { allowedPages: ['7'] } }, '7'), true);
});

test('a run reads only its own work item, project and allowed guardrails', async () => {
  const { getWorkItem, listGuardrails } = await import('./tools.js');
  const ctx = { input: { issueKey: 'DDGD-3', projectKey: 'DDGD', allowedPages: ['7'] }, cite: (id) => `c1:${id}`,
    asApp: () => ({ requestJira: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ value: { guardrails: [
      { id: 'g1', status: 'active', pageId: '7', text: 'ok' }, { id: 'g2', status: 'active', pageId: '99', text: 'secret' }] } }) }) }) };
  await assert.rejects(getWorkItem.run({ key: 'HR-1' }, ctx), /only read DDGD-3/);
  await assert.rejects(listGuardrails.run({ projectKey: 'HR' }, ctx), /only read project DDGD/);
  assert.deepEqual((await listGuardrails.run({ projectKey: 'DDGD' }, ctx)).guardrails.map((g) => g.id), ['g1']);
});

// The runtime doesn't enforce JSON-schema `pattern` yet (hub #26), and Forge's `route` does not
// encode path segments. So every scope check is an exact match in code. Crafted values must fail.
test('crafted out-of-scope arguments are refused', async () => {
  const tools = await import('./tools.js');
  const calls = [];
  const client = { requestJira: async (r) => (calls.push(r.value), { ok: true, status: 200, text: async () => '{}' }), requestConfluence: async (r) => (calls.push(r.value), { ok: true, status: 200, text: async () => '{}' }) };
  const ctx = { input: { issueKey: 'DDGD-3', projectKey: 'DDGD', pageId: '7', allowedPages: ['7'] }, cite: (id) => `c1:${id}`, idempotencyKey: 'r1:c1', asApp: () => client, log() {} };
  const draft = { issueKey: 'DDGD-3', title: 't', context: 'c', need: 'n', options: 'o', consequences: 'c' };
  for (const pageId of ['7/../99', '7?x=1', '07', ' 7', '99']) {
    await assert.rejects(tools.getDecisionPage.run({ pageId }, ctx), /not available/, pageId);
    await assert.rejects(tools.createDecisionDraft.run({ ...draft, pageId }, ctx), /only use decision page 7/, pageId);
  }
  for (const key of ['DDGD-3/../HR-1', 'DDGD-3 ', 'ddgd-3', 'HR-1']) {
    await assert.rejects(tools.getWorkItem.run({ key }, ctx), /only read DDGD-3/, key);
    await assert.rejects(tools.addComment.run({ key, text: 'x' }, ctx), /only change DDGD-3/, key);
    await assert.rejects(tools.assignWorkItem.run({ key, accountId: 'a' }, ctx), /only change DDGD-3/, key);
  }
  await assert.rejects(tools.listGuardrails.run({ projectKey: 'DDGD/../HR' }, ctx), /only read project DDGD/);
  assert.deepEqual(calls, []); // nothing reached Jira or Confluence
});

test('the runtime rejects crafted arguments by schema, before any tool runs', async () => {
  const { defineTools, checkArgs } = await import('@codegeist/agent');
  const toolModule = await import('./tools.js');
  const tools = defineTools(Object.values(toolModule)); // throws at startup on an unsupported keyword
  const bad = [
    ['get_work_item', { key: 'DDGD-3/../HR-1' }],
    ['get_work_item', { key: 'ddgd-3' }],
    ['get_decision_page', { pageId: '7/../99' }],
    ['get_decision_page', { pageId: '07' }],
    ['list_guardrails', { projectKey: 'DDGD/../HR' }],
    ['assign_work_item', { key: 'DDGD-3', accountId: 'a/../b' }],
    ['search_decisions', { text: 'x', spaceKey: 'A" OR space = "B' }],
    ['get_work_item', { key: 'DDGD-3', extra: 1 }],
  ];
  for (const [name, args] of bad) assert.equal(checkArgs(tools.get(name), args).ok, false, `${name} ${JSON.stringify(args)}`);
  assert.equal(checkArgs(tools.get('get_work_item'), { key: 'DDGD-3' }).ok, true);
  assert.equal(checkArgs(tools.get('assign_work_item'), { key: 'DDGD-3', accountId: '712020:f8fd6e2d-7aa5-40aa-8806-c798c370e440' }).ok, true);
});

test('openablePages: one search, only pages the person can open (#74)', async () => {
  const { openablePages } = await import('./allowlist.js');
  const c = client({ 'id in (7,9)': [{ content: { id: '7' } }] });
  assert.deepEqual(await openablePages(c, ['7', 9, '7', 'x"']), ['7']);
  assert.equal(c.calls.length, 1);
  assert.deepEqual(await openablePages(c, []), []); // no IDs, no call
  assert.equal(c.calls.length, 1);
});

test('supersededPages: asks only for pages with a superseded label (#75)', async () => {
  const { supersededPages } = await import('./allowlist.js');
  const c = client({ 'id in (7,8)': [{ content: { id: '8' } }] });
  assert.deepEqual(await supersededPages(c, ['7', '8']), ['8']);
  assert.match(c.calls[0], /^id in \(7,8\) AND label in \("superseded","decision-superseded"\)$/);
});

test('page searches go 100 IDs at a time, so no guardrail page is skipped', async () => {
  const { supersededPages } = await import('./allowlist.js');
  const c = client({ 'id in (1,': [{ content: { id: '1' } }], 'id in (101,': [{ content: { id: '150' } }] });
  const ids = Array.from({ length: 150 }, (_, i) => String(i + 1));
  assert.deepEqual(await supersededPages(c, ids), ['1', '150']);
  assert.equal(c.calls.length, 2);
});
