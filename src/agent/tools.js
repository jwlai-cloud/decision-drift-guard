// Decision agent tools, in the shape of the shared agent runtime's tool contract
// (hub packages/shared/agent/README.md, shared ADR 0008). Plain objects until the runtime
// is vendored: { name, description, effect, schema, run(args, ctx) }.
// Every Jira and Confluence call goes through ctx.asApp(), as the contract says for now.
import { route } from '@forge/api';
import { jira, confluence, readProjectGuardrails } from '../atlassian.js';
import { storageToText, adfToText, issueText, norm } from '../lib/text.js';

const MAX_TEXT = 6000; // the runtime cuts results over 8 KB; leave room for the other fields
const trim = (s, n = MAX_TEXT) => (s.length > n ? `${s.slice(0, n)}…` : s);
const obj = (properties, required) => ({ type: 'object', properties, required, additionalProperties: false });
const KEY = { type: 'string', description: 'Work item key, e.g. DDGD-3' };
const PAGE_ID = { type: 'string', description: 'Confluence page ID' };

// A decision is superseded when its page carries one of these labels.
export const SUPERSEDED_LABELS = ['superseded', 'decision-superseded'];
export const pageStatus = (status, labels) =>
  status !== 'current' ? status : labels.some((l) => SUPERSEDED_LABELS.includes(l.toLowerCase())) ? 'superseded' : 'current';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const paragraphs = (text) =>
  String(text ?? '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p)}</p>`)
    .join('');

// ---------- read ----------

export const searchDecisions = {
  name: 'search_decisions',
  description:
    'Search Confluence pages by text with CQL. Use it to find decision records (ADRs, RFCs, design decisions) that a work item might contradict. Returns page IDs, titles, spaces and a short excerpt; open a page with get_decision_page.',
  effect: 'read',
  schema: obj(
    {
      text: { type: 'string', description: 'Words to search for, e.g. "MongoDB session store"' },
      spaceKey: { type: 'string', description: 'Optional Confluence space key to search in' },
      limit: { type: 'integer', minimum: 1, maximum: 20, description: 'Max results, default 10' },
    },
    ['text'],
  ),
  async run({ text, spaceKey, limit = 10 }, ctx) {
    const words = norm(text).replace(/["\\]/g, ' ');
    const cql = `type = page AND text ~ "${words}"${spaceKey ? ` AND space = "${spaceKey.replace(/["\\]/g, '')}"` : ''}`;
    const res = await confluence(ctx.asApp(), route`/wiki/rest/api/search?cql=${cql}&limit=${limit}`);
    return {
      results: (res.results ?? [])
        .filter((r) => r.content?.id)
        .map((r) => ({
          cite: ctx.cite(String(r.content.id)),
          pageId: String(r.content.id),
          title: r.content.title,
          space: r.resultGlobalContainer?.title ?? null,
          excerpt: trim(norm(r.excerpt).replace(/@@@(end)?hl@@@/g, ''), 300),
        })),
    };
  },
};

export const getDecisionPage = {
  name: 'get_decision_page',
  description:
    'Read one Confluence decision page: title, text, owner and whether the decision is current or superseded (a superseded decision no longer binds new work). Use it before saying a work item conflicts with a decision.',
  effect: 'read',
  schema: obj({ pageId: PAGE_ID }, ['pageId']),
  async run({ pageId }, ctx) {
    const client = ctx.asApp();
    const p = await confluence(client, route`/wiki/api/v2/pages/${pageId}?body-format=storage`);
    const labels = ((await confluence(client, route`/wiki/api/v2/pages/${pageId}/labels`)).results ?? []).map((l) => l.name);
    return {
      cite: ctx.cite(String(p.id)),
      pageId: String(p.id),
      title: p.title,
      status: pageStatus(p.status, labels),
      labels,
      spaceId: p.spaceId,
      ownerAccountId: p.ownerId ?? p.authorId ?? null,
      url: (p._links?.base ?? '') + (p._links?.webui ?? ''),
      text: trim(storageToText(p.body?.storage?.value ?? '')),
    };
  },
};

export const listGuardrails = {
  name: 'list_guardrails',
  description:
    "List the confirmed guardrails for a Jira project: rules people approved from decision pages, each with the page's exact quote and an optional component or label scope. These are the fast, trusted path; check them first.",
  effect: 'read',
  schema: obj({ projectKey: { type: 'string', description: 'Jira project key, e.g. DDGD' } }, ['projectKey']),
  async run({ projectKey }, ctx) {
    const all = await readProjectGuardrails(ctx.asApp(), projectKey);
    return {
      guardrails: all
        .filter((g) => g.status === 'active')
        .map((g) => ({
          cite: ctx.cite(g.id),
          id: g.id,
          text: g.text,
          quote: g.quote,
          pageId: g.pageId,
          pageTitle: g.pageTitle,
          components: g.components ?? [],
          labels: g.labels ?? [],
          notAConflict: (g.dismissReasons ?? []).slice(-5).map((d) => ({ issueKey: d.issueKey, reason: d.reason })),
        })),
    };
  },
};

export const getWorkItem = {
  name: 'get_work_item',
  description:
    'Read one Jira work item: summary, description, status, assignee, components, labels and its last 10 field changes. Use it to see what the work plans to do and how that changed.',
  effect: 'read',
  schema: obj({ key: KEY }, ['key']),
  async run({ key }, ctx) {
    const i = await jira(
      ctx.asApp(),
      route`/rest/api/3/issue/${key}?fields=summary,description,status,assignee,project,components,labels&expand=changelog`,
    );
    const f = i.fields;
    const history = (i.changelog?.histories ?? [])
      .flatMap((h) => (h.items ?? []).map((it) => ({ at: h.created, by: h.author?.displayName ?? null, field: it.field, from: it.fromString, to: it.toString })))
      .slice(-10)
      .map((c) => ({ ...c, from: c.from && trim(c.from, 300), to: c.to && trim(c.to, 300) }));
    return {
      cite: ctx.cite(i.key),
      key: i.key,
      projectKey: f.project?.key,
      summary: f.summary,
      text: trim(issueText(f.summary, f.description)),
      status: f.status?.name ?? null,
      assignee: f.assignee?.displayName ?? null,
      components: (f.components ?? []).map((c) => c.name),
      labels: f.labels ?? [],
      history,
    };
  },
};

// ---------- write ----------

const IDEM_PROP = 'ddg-idempotency';

// Comment once per idempotency key: the key rides along as a comment property, and a retry
// finds it instead of posting twice.
async function commentOnce(ctx, key, content) {
  const client = ctx.asApp();
  const existing = await jira(client, route`/rest/api/3/issue/${key}/comment?expand=properties&maxResults=100&orderBy=-created`);
  const found = (existing.comments ?? []).find((c) => (c.properties ?? []).some((p) => p.key === IDEM_PROP && p.value?.key === ctx.idempotencyKey));
  const c =
    found ??
    (await jira(client, route`/rest/api/3/issue/${key}/comment`, {
      body: { body: { type: 'doc', version: 1, content }, properties: [{ key: IDEM_PROP, value: { key: ctx.idempotencyKey } }] },
    }));
  return { commentId: String(c.id), readBack: trim(adfToText(c.body).trim(), 1000), reused: Boolean(found) };
}

export const addComment = {
  name: 'add_comment',
  description: 'Post a plain-text comment on a Jira work item as the app. Use it to explain a conflict with a decision, citing both sides.',
  effect: 'write',
  schema: obj({ key: KEY, text: { type: 'string', minLength: 1, maxLength: 3000 } }, ['key', 'text']),
  async run({ key, text }, ctx) {
    const content = String(text)
      .split(/\n{2,}/)
      .filter((p) => p.trim())
      .map((p) => ({ type: 'paragraph', content: [{ type: 'text', text: p.trim() }] }));
    return { cite: ctx.cite(key), ...(await commentOnce(ctx, key, content)) };
  },
};

export const createDecisionDraft = {
  name: 'create_decision_draft',
  description:
    'Create an unpublished draft page that proposes superseding a decision, as a child of the decision page. Sections: context, the conflicting need, options, consequences. A person edits and publishes it; nothing changes until they do.',
  effect: 'write',
  schema: obj(
    {
      pageId: { ...PAGE_ID, description: 'The decision page being superseded' },
      issueKey: { ...KEY, description: 'The work item that needs the exception' },
      title: { type: 'string', minLength: 1, maxLength: 200 },
      context: { type: 'string' },
      need: { type: 'string', description: 'What the work item needs that the decision forbids' },
      options: { type: 'string' },
      consequences: { type: 'string' },
    },
    ['pageId', 'issueKey', 'title', 'context', 'need', 'options', 'consequences'],
  ),
  async run({ pageId, issueKey, title, context, need, options, consequences }, ctx) {
    const client = ctx.asApp();
    const parent = await confluence(client, route`/wiki/api/v2/pages/${pageId}`);
    const storage = [
      `<p><em>Draft proposed by Decision Drift Guard for ${esc(issueKey)}. Edit before publishing.</em></p>`,
      `<h2>Context</h2>${paragraphs(context)}`,
      `<h2>The conflicting need</h2>${paragraphs(need)}`,
      `<h2>Options</h2>${paragraphs(options)}`,
      `<h2>Consequences</h2>${paragraphs(consequences)}`,
    ].join('');
    // ponytail: no duplicate check. Drafts are not searchable, so a retry after a crash
    // mid-call can leave a second draft. Store the page ID per idempotency key if that bites.
    const p = await confluence(client, route`/wiki/api/v2/pages`, {
      body: { spaceId: parent.spaceId, status: 'draft', title, parentId: String(pageId), body: { representation: 'storage', value: storage } },
    });
    const back = await confluence(client, route`/wiki/api/v2/pages/${p.id}?get-draft=true`);
    const base = p._links?.base ?? '';
    return {
      cite: ctx.cite(String(p.id)),
      pageId: String(p.id),
      editUrl: base + (p._links?.editui ?? p._links?.webui ?? ''),
      readBack: { title: back.title, status: back.status, parentId: String(back.parentId ?? '') },
    };
  },
};

export const assignWorkItem = {
  name: 'assign_work_item',
  description: 'Assign a Jira work item to a person, e.g. the decision owner who has to rule on an exception.',
  effect: 'write',
  schema: obj({ key: KEY, accountId: { type: 'string', description: 'Atlassian account ID' } }, ['key', 'accountId']),
  async run({ key, accountId }, ctx) {
    const client = ctx.asApp();
    await jira(client, route`/rest/api/3/issue/${key}/assignee`, { method: 'PUT', body: { accountId } });
    const back = await jira(client, route`/rest/api/3/issue/${key}?fields=assignee`);
    return { cite: ctx.cite(key), key, readBack: { assigneeAccountId: back.fields.assignee?.accountId ?? null } };
  },
};

export const notifyDecisionOwner = {
  name: 'notify_decision_owner',
  description:
    "Mention the decision owner in a comment on the work item, which sends them a notification. Use it once there is a draft for them to review. Can't be undone.",
  effect: 'irreversible',
  schema: obj(
    { key: KEY, ownerAccountId: { type: 'string', description: 'Atlassian account ID of the decision owner' }, message: { type: 'string', minLength: 1, maxLength: 1000 } },
    ['key', 'ownerAccountId', 'message'],
  ),
  async run({ key, ownerAccountId, message }, ctx) {
    const content = [{ type: 'paragraph', content: [{ type: 'mention', attrs: { id: ownerAccountId } }, { type: 'text', text: ` ${message}` }] }];
    return { cite: ctx.cite(key), ...(await commentOnce(ctx, key, content)) };
  },
};

export const tools = [searchDecisions, getDecisionPage, listGuardrails, getWorkItem, addComment, createDecisionDraft, assignWorkItem, notifyDecisionOwner];
