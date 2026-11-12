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
  const c = client({ 'id in (7)': [{ content: { id: '7', space: { key: 'ARCH' } } }], 'type = page AND': [{ content: { id: '7' } }, { content: { id: '8' } }] });
  const ids = await buildAllowlist(c, ['7', '7', 'x"; drop']);
  assert.deepEqual(ids, ['7', '8']);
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
