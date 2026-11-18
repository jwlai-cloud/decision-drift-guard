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
