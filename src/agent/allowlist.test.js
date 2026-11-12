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
