import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tools, pageStatus, searchDecisions, getDecisionPage, listGuardrails, getWorkItem, addComment, createDecisionDraft, assignWorkItem, notifyDecisionOwner } from './tools.js';

// Fake Forge client: `routes` maps "METHOD path-prefix" to a response body or a function of the request.
function fakeCtx(routes) {
  const calls = [];
  const handle = async (route, opts = {}) => {
    const method = opts.method ?? 'GET';
    const path = route.value;
    const body = opts.body ? JSON.parse(opts.body) : undefined;
    calls.push({ method, path, body });
    const hit = Object.keys(routes)
      .filter((k) => k.startsWith(`${method} `) && path.startsWith(k.slice(method.length + 1)))
      .sort((a, b) => b.length - a.length)[0];
    if (!hit) return { ok: false, status: 404, text: async () => 'not found' };
    const r = routes[hit];
    const out = typeof r === 'function' ? r({ path, body }) : r;
    return { ok: true, status: 200, text: async () => (out === undefined ? '' : JSON.stringify(out)) };
  };
  const client = { requestJira: handle, requestConfluence: handle };
  return { calls, ctx: { runId: 'r1', callId: 'c1', input: {}, idempotencyKey: 'r1:c1', cite: (id) => `c1:${id}`, asApp: () => client, log() {} } };
}

test('every tool meets the runtime contract', () => {
  const names = new Set();
  for (const t of tools) {
    assert.match(t.name, /^[a-z][a-z0-9_]{0,63}$/);
    assert.ok(!names.has(t.name), `duplicate ${t.name}`);
    names.add(t.name);
    assert.ok(['read', 'write', 'irreversible'].includes(t.effect), t.name);
    assert.equal(t.schema.type, 'object');
    assert.ok(t.description.length > 20);
    for (const r of t.schema.required ?? []) assert.ok(t.schema.properties[r], `${t.name}.${r}`);
  }
  const effects = Object.fromEntries(tools.map((t) => [t.name, t.effect]));
  assert.deepEqual(effects, {
    search_decisions: 'read',
    get_decision_page: 'read',
    list_guardrails: 'read',
    get_work_item: 'read',
    add_comment: 'write',
    create_decision_draft: 'write',
    assign_work_item: 'write',
    notify_decision_owner: 'irreversible',
  });
});

test('pageStatus: superseded label wins over current; drafts and archives keep their status', () => {
  assert.equal(pageStatus('current', ['adr']), 'current');
  assert.equal(pageStatus('current', ['Superseded']), 'superseded');
  assert.equal(pageStatus('archived', ['superseded']), 'archived');
});

test('search_decisions builds CQL, strips quotes and cites page IDs', async () => {
  const { ctx, calls } = fakeCtx({
    'GET /wiki/rest/api/search': { results: [{ content: { id: 42, title: 'ADR-012' }, excerpt: 'use @@@hl@@@Postgres@@@endhl@@@', resultGlobalContainer: { title: 'Demo' } }, { title: 'a space' }] },
  });
  const out = await searchDecisions.run({ text: 'Mongo "DB"', spaceKey: 'DDG' }, ctx);
  assert.deepEqual(out.results, [{ cite: 'c1:42', pageId: '42', title: 'ADR-012', space: 'Demo', excerpt: 'use Postgres' }]);
  const cql = decodeURIComponent(calls[0].path.split('cql=')[1].split('&')[0]);
  assert.equal(cql, 'type = page AND text ~ "Mongo  DB " AND space = "DDG"');
});

test('get_decision_page returns text, owner and superseded status', async () => {
  const { ctx } = fakeCtx({
    'GET /wiki/api/v2/pages/7?': { id: 7, title: 'ADR-1', status: 'current', spaceId: 's1', ownerId: 'acc-1', body: { storage: { value: '<p>Use Postgres.</p>' } }, _links: { base: 'https://x/wiki', webui: '/p/7' } },
    'GET /wiki/api/v2/pages/7/labels': { results: [{ name: 'superseded' }] },
  });
  const out = await getDecisionPage.run({ pageId: '7' }, ctx);
  assert.equal(out.status, 'superseded');
  assert.equal(out.ownerAccountId, 'acc-1');
  assert.equal(out.text.trim(), 'Use Postgres.');
  assert.equal(out.cite, 'c1:7');
});

test('list_guardrails returns only active guardrails', async () => {
  const { ctx } = fakeCtx({
    'GET /rest/api/3/project/DDGD/properties/ddg-guardrails': {
      value: { guardrails: [{ id: 'g1', status: 'active', text: 'Use Postgres', quote: 'q', dismissReasons: [{ issueKey: 'DDGD-2', reason: 'cache only', by: 'x' }] }, { id: 'g2', status: 'retired' }] },
    },
  });
  const out = await listGuardrails.run({ projectKey: 'DDGD' }, ctx);
  assert.deepEqual(out.guardrails.map((g) => g.id), ['g1']);
  assert.deepEqual(out.guardrails[0].notAConflict, [{ issueKey: 'DDGD-2', reason: 'cache only' }]);
});

test('get_work_item flattens the last 10 changes', async () => {
  const histories = Array.from({ length: 12 }, (_, n) => ({ created: `t${n}`, author: { displayName: 'Ann' }, items: [{ field: 'summary', fromString: `s${n}`, toString: `s${n + 1}` }] }));
  const { ctx } = fakeCtx({
    'GET /rest/api/3/issue/DDGD-3': { key: 'DDGD-3', fields: { summary: 'Add MongoDB', description: null, status: { name: 'To Do' }, project: { key: 'DDGD' } }, changelog: { histories } },
  });
  const out = await getWorkItem.run({ key: 'DDGD-3' }, ctx);
  assert.equal(out.history.length, 10);
  assert.equal(out.history.at(-1).to, 's12');
  assert.equal(out.text, 'Add MongoDB');
  assert.equal(out.cite, 'c1:DDGD-3');
});

test('add_comment posts once per idempotency key and reads back', async () => {
  let comments = [];
  const { ctx, calls } = fakeCtx({
    'GET /rest/api/3/issue/DDGD-3/comment': () => ({ comments }),
    'POST /rest/api/3/issue/DDGD-3/comment': ({ body }) => {
      const c = { id: 1, ...body };
      comments = [c];
      return c;
    },
  });
  const first = await addComment.run({ key: 'DDGD-3', text: 'Conflicts with ADR-012.\n\nSee page.' }, ctx);
  assert.equal(first.readBack, 'Conflicts with ADR-012.\nSee page.');
  assert.equal(first.reused, false);
  const again = await addComment.run({ key: 'DDGD-3', text: 'Conflicts with ADR-012.' }, ctx);
  assert.equal(again.reused, true);
  assert.equal(calls.filter((c) => c.method === 'POST').length, 1);
});

test('create_decision_draft makes an escaped draft child page in the same space', async () => {
  const { ctx, calls } = fakeCtx({
    'GET /wiki/api/v2/pages/7': { id: 7, spaceId: 's1' },
    'POST /wiki/api/v2/pages': { id: 9, _links: { base: 'https://x/wiki', editui: '/edit/9' } },
    'GET /wiki/api/v2/pages/9': { id: 9, title: 'Supersede ADR-1', status: 'draft', parentId: 7 },
  });
  const out = await createDecisionDraft.run(
    { pageId: '7', issueKey: 'DDGD-3', title: 'Supersede ADR-1', context: 'a <b>', need: 'n', options: 'o1\n\no2', consequences: 'c' },
    ctx,
  );
  const post = calls.find((c) => c.method === 'POST').body;
  assert.equal(post.status, 'draft');
  assert.equal(post.spaceId, 's1');
  assert.equal(post.parentId, '7');
  assert.match(post.body.value, /a &lt;b&gt;/);
  assert.match(post.body.value, /<p>o1<\/p><p>o2<\/p>/);
  assert.deepEqual(out.readBack, { title: 'Supersede ADR-1', status: 'draft', parentId: '7' });
  assert.equal(out.editUrl, 'https://x/wiki/edit/9');
});

test('assign_work_item reads the assignee back', async () => {
  const { ctx } = fakeCtx({
    'PUT /rest/api/3/issue/DDGD-3/assignee': undefined,
    'GET /rest/api/3/issue/DDGD-3': { fields: { assignee: { accountId: 'acc-1' } } },
  });
  const out = await assignWorkItem.run({ key: 'DDGD-3', accountId: 'acc-1' }, ctx);
  assert.deepEqual(out.readBack, { assigneeAccountId: 'acc-1' });
});

test('notify_decision_owner mentions the owner', async () => {
  const { ctx, calls } = fakeCtx({
    'GET /rest/api/3/issue/DDGD-3/comment': { comments: [] },
    'POST /rest/api/3/issue/DDGD-3/comment': ({ body }) => ({ id: 5, ...body }),
  });
  await notifyDecisionOwner.run({ key: 'DDGD-3', ownerAccountId: 'acc-1', message: 'Please review the draft.' }, ctx);
  const para = calls.find((c) => c.method === 'POST').body.body.content[0].content;
  assert.deepEqual(para[0], { type: 'mention', attrs: { id: 'acc-1' } });
});
