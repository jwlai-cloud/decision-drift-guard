import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { EXTRA_PAGES, DEMO_ISSUES } from './demo.js';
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
  assert.match(DEMO_ISSUES[1].summary, /GraphQL/); // DDGD-2: page-only conflict
  assert.match(DEMO_ISSUES[2].summary, /Postgres/); // DDGD-3: superseded, no conflict
  const manifest = await readFile(new URL('../manifest.yml', import.meta.url), 'utf8');
  for (const starter of ['Check DDGD-1 against our decisions', 'Does DDGD-2 go against any decision?', 'Is DDGD-3 blocked by ADR-007?']) assert.ok(manifest.includes(starter), starter);
});
