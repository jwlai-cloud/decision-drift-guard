import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { EXTRA_PAGES, DEMO_ISSUES, ensurePage } from './demo.js';
import { DECISION_LABELS } from './agent/allowlist.js';
import { getDecisionPage } from './agent/tools.js';

test('demo decisions: ADR-007 reads as superseded, ADR-015 as current, both reachable by the allowlist', async () => {
  for (const p of EXTRA_PAGES) assert.ok(p.labels.some((l) => DECISION_LABELS.includes(l)), p.title);
  const statusOf = async (p) => {
    const client = { requestConfluence: async (r) => ({ ok: true, status: 200, text: async () => JSON.stringify(r.value.includes('/labels') ? { results: p.labels.map((name) => ({ name })) } : { id: 1, title: p.title, status: 'current', body: { storage: { value: p.storage } } }) }) };
    return (await getDecisionPage.run({ pageId: '1' }, { input: {}, cite: String, asApp: () => client })).status;
  };
  assert.equal(await statusOf(EXTRA_PAGES.find((p) => p.title.startsWith('ADR-007'))), 'superseded');
  assert.equal(await statusOf(EXTRA_PAGES.find((p) => p.title.startsWith('ADR-015'))), 'current');
});

test('three demo work items in a fixed order, which the Rovo starters and README name', async () => {
  assert.equal(DEMO_ISSUES.length, 3);
  assert.equal(new Set(DEMO_ISSUES.map((d) => d.summary)).size, 3);
  assert.match(DEMO_ISSUES[0].summary, /MongoDB/); // DDGD-1: guardrail conflict
  assert.match(DEMO_ISSUES[1].summary, /cron job/); // DDGD-2: page-only conflict (ADR-015, no guardrail)
  assert.match(DEMO_ISSUES[2].summary, /Postgres/); // DDGD-3: superseded, no conflict
  const manifest = await readFile(new URL('../manifest.yml', import.meta.url), 'utf8');
  for (const starter of ['Check DDGD-1 against our decisions', 'Does DDGD-2 go against any decision?', 'Is DDGD-3 blocked by ADR-007?']) assert.ok(manifest.includes(starter), starter);
});

test('the page-only case is not covered by any demo guardrail, so only ADR-015 can flag it', async () => {
  const { readFile: rf } = await import('node:fs/promises');
  const src = await rf(new URL('./demo.js', import.meta.url), 'utf8');
  const quotes = [...src.matchAll(/quote: '([^']+)'/g)].map((m) => m[1].toLowerCase());
  for (const word of ['cron', 'job', 'scheduled']) assert.ok(quotes.every((q) => !q.includes(word)), word);
  assert.equal(/ADR-012/.test(DEMO_ISSUES[2].text), false); // the superseded case must not lean on ADR-012
  assert.equal(/mongo/i.test(DEMO_ISSUES[2].text), false); // nor mention MongoDB, which the ADR-012 guardrail bans
});

// Fake Confluence client: routes by method and path prefix, records calls.
const fakeConfluence = (routes) => {
  const calls = [];
  const requestConfluence = async (r, opts = {}) => {
    const key = `${opts.method ?? (opts.body ? 'POST' : 'GET')} ${r.value}`;
    calls.push(key);
    const hit = Object.keys(routes).find((k) => key.startsWith(k));
    const out = hit ? routes[hit] : { status: 404 };
    if (out.status) return { ok: false, status: out.status, text: async () => 'error' };
    return { ok: true, status: 200, text: async () => JSON.stringify(out) };
  };
  return { calls, requestConfluence };
};

test('ensurePage reuses an existing page and only warns when a label cannot be added', async () => {
  const c = fakeConfluence({ 'GET /wiki/api/v2/pages?': { results: [{ id: 42 }] }, 'POST /wiki/rest/api/content/42/label': { status: 403 } });
  const warnings = [];
  assert.equal(await ensurePage(c, 's1', EXTRA_PAGES[0], warnings), '42');
  assert.equal(c.calls.some((k) => k.startsWith('POST /wiki/api/v2/pages')), false); // nothing created
  assert.match(warnings[0], /Could not label .*superseded.*treats it as current/);
});

test('ensurePage explains a failed create (usually a page with that title in the trash)', async () => {
  const c = fakeConfluence({ 'GET /wiki/api/v2/pages?': { results: [] }, 'POST /wiki/api/v2/pages': { status: 400 } });
  await assert.rejects(ensurePage(c, 's1', EXTRA_PAGES[1], []), /in the space's trash/);
});
