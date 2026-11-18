import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rovoAction, ROVO_TOOLS } from './actions.js';
import * as tools from '../agent/tools.js';

// Fake Forge client: answers by path prefix, records every request.
const client = (routes) => {
  const calls = [];
  const handle = async (r) => {
    calls.push(r.value);
    const hit = Object.keys(routes).find((k) => r.value.startsWith(k));
    if (!hit) return { ok: false, status: 404, text: async () => 'not found' };
    return { ok: true, status: 200, text: async () => JSON.stringify(routes[hit]) };
  };
  return { calls, requestJira: handle, requestConfluence: handle };
};

test('only read tools back Rovo actions (Rovo has no approval gate)', () => {
  assert.ok(ROVO_TOOLS.every((t) => t.effect === 'read'));
  assert.throws(() => rovoAction(tools.addComment, () => null), /not a read tool/);
  assert.throws(() => rovoAction(tools.notifyDecisionOwner, () => null), /not a read tool/);
});

test('Rovo inputs meet the same schema as the agent: crafted values never reach Jira or Confluence', async () => {
  const c = client({});
  const get = rovoAction(tools.getWorkItem, () => c);
  const page = rovoAction(tools.getDecisionPage, () => c);
  for (const key of ['DDGD-3/../HR-1', 'ddgd-3', '']) assert.ok((await get({ key })).error, key);
  assert.ok((await page({ pageId: '7/../99' })).error);
  assert.deepEqual(c.calls, []);
});

test('a decision page reads through the person\'s client, with its own ID as the citation', async () => {
  const c = client({
    '/wiki/api/v2/pages/7?': { id: 7, title: 'ADR-012', status: 'current', ownerId: 'acc-1', body: { storage: { value: '<p>Use Postgres.</p>' } }, _links: { base: 'https://x/wiki', webui: '/p/7' } },
    '/wiki/api/v2/pages/7/labels': { results: [] },
  });
  const out = await rovoAction(tools.getDecisionPage, () => c)({ pageId: '7' });
  assert.equal(out.cite, '7');
  assert.equal(out.status, 'current');
  assert.match(out.text, /Use Postgres/);
});

test('a page the person cannot open comes back as an error, not a throw', async () => {
  const out = await rovoAction(tools.getDecisionPage, () => client({}))({ pageId: '99' });
  assert.match(out.error, /404|not found/i);
});

test('list_guardrails in Rovo hides guardrails whose decision page the person cannot open', async () => {
  const c = client({
    '/rest/api/3/project/DDGD/properties/ddg-guardrails': { value: { guardrails: [
      { id: 'g1', status: 'active', pageId: '7', text: 'Use Postgres', quote: 'q' },
      { id: 'g2', status: 'active', pageId: '99', text: 'Secret rule', quote: 'secret quote' },
    ] } },
    '/wiki/api/v2/pages/7': { id: 7 }, // page 99 answers 404: this person can't open it
  });
  const out = await rovoAction(tools.listGuardrails, () => c)({ projectKey: 'DDGD' });
  assert.deepEqual(out.guardrails.map((g) => g.id), ['g1']);
  assert.equal(JSON.stringify(out).includes('secret'), false);
});

test('Rovo may send IDs as numbers; extra keys are dropped; errors carry no upstream body', async () => {
  const c = client({ '/wiki/api/v2/pages/7?': { id: 7, title: 'ADR-012', status: 'current', body: { storage: { value: '' } } }, '/wiki/api/v2/pages/7/labels': { results: [] } });
  const out = await rovoAction(tools.getDecisionPage, () => c)({ pageId: 7, context: { anything: true } });
  assert.equal(out.pageId, '7');
  const err = await rovoAction(tools.getDecisionPage, () => client({}))({ pageId: '99' });
  assert.equal(err.error.includes('not found'), false); // the fake body text never reaches the model
  assert.match(err.error, /don't have access \(404\)|failed/);
});

test('manifest, agent and skill list exactly the Rovo tools', async () => {
  const { readFile } = await import('node:fs/promises');
  const manifest = await readFile(new URL('../../manifest.yml', import.meta.url), 'utf8');
  const skill = await readFile(new URL('../../skills/check-against-decisions/SKILL.md', import.meta.url), 'utf8');
  const names = ROVO_TOOLS.map((t) => t.name);
  const actionKeys = [...manifest.matchAll(/^ {4}- key: ([a-z_]+)\n {6}name: /gm)].map((m) => m[1]).filter((k) => !k.startsWith('ddg'));
  assert.deepEqual(actionKeys.sort(), [...names].sort());
  assert.deepEqual(skill.match(/^allowed-tools: (.*)$/m)[1].split(' ').sort(), [...names].sort());
  for (const n of names) assert.ok((manifest.match(new RegExp(`- ${n}$`, 'gm')) ?? []).length >= 2, `${n} in agent actions and skill tools`);
});
