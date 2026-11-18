// Guardrails: the shared copy is a Jira project property (read by the Jira side, ADR 0005).
// The Confluence side also keeps a Custom Entity copy, used to list a page's guardrails.
// Checks and jobs are plain keys in the storage of the product that owns them.
import { randomUUID } from 'node:crypto';
import { kvs, WhereConditions } from '@forge/kvs';
import { retireIn, assertOnPage } from './lib/scope.js';
import { asApp, asUser, readProjectGuardrails, writeProjectGuardrails } from './atlassian.js';

const guardrails = () => kvs.entity('guardrail');
const reviewKey = (id) => `needsreview:${id}`;
const withId = ({ key, value }) => ({ id: key, ...value });

// Read-change-write of the project property. Tries as the app, then as the user
// (the app user may lack "Administer projects" on some projects).
// ponytail: no locking; two writes (save, retire, dismiss) in the same second can lose one.
// Fine for one lead confirming. Add a re-read and retry if teams hit it.
async function updateProject(projectKey, change) {
  let lastError;
  for (const client of [asApp, asUser]) {
    try {
      const next = change(await readProjectGuardrails(client(), projectKey));
      await writeProjectGuardrails(client(), projectKey, next);
      return;
    } catch (e) {
      lastError = e;
      if (![401, 403].includes(e.status)) throw e;
    }
  }
  throw lastError;
}

// Called from the Confluence side.
export async function saveGuardrail(g, id = `g-${randomUUID()}`) {
  const value = {
    text: g.text,
    quote: g.quote,
    pageId: String(g.pageId),
    pageTitle: g.pageTitle ?? '',
    pageUrl: g.pageUrl ?? '',
    projectKey: g.projectKey,
    components: g.components ?? [],
    labels: g.labels ?? [],
    status: g.status ?? 'active',
    dismissReasons: g.dismissReasons ?? [],
    createdAt: g.createdAt ?? new Date().toISOString(),
  };
  const needsReview = Boolean(g.needsReview);
  await updateProject(g.projectKey, (list) => [...list.filter((x) => x.id !== id), { id, ...value, needsReview }]);
  await guardrails().set(id, value);
  // The "needs review" flag (#5) is a plain key: the entity schema stays as it was.
  await (needsReview ? kvs.set(reviewKey(id), true) : kvs.delete(reviewKey(id)));
  return id;
}

// Called from the Jira side.
export const guardrailsForProject = (projectKey) => readProjectGuardrails(asApp(), projectKey);

export async function getGuardrail(projectKey, id) {
  return (await guardrailsForProject(projectKey)).find((g) => g.id === id);
}

export const addDismissReason = (projectKey, id, entry) =>
  updateProject(projectKey, (list) =>
    list.map((g) => (g.id === id ? { ...g, dismissReasons: [...(g.dismissReasons ?? []), entry].slice(-10) } : g)),
  );

// Called from the Confluence side. `pageId` is the page the caller is on: a guardrail
// can only be retired from its own decision page.
export async function retireGuardrail(id, pageId) {
  const g = assertOnPage(await guardrails().get(id), pageId);
  await updateProject(g.projectKey, (list) => retireIn(list, id).map((x) => (x.id === id ? { ...x, needsReview: false } : x)));
  const { id: _id, needsReview: _n, ...rest } = g;
  await guardrails().set(id, { ...rest, status: 'retired' });
  await kvs.delete(reviewKey(id));
}

// #5: mark guardrails whose quote left their decision page. They keep flagging until reviewed.
export async function markNeedsReview(list) {
  for (const g of list) await saveGuardrail({ ...g, needsReview: true }, g.id);
}

async function queryBy(index, value) {
  const out = [];
  let cursor;
  // ponytail: 5 pages of 100 is the ceiling per project or page. Plenty for an MVP.
  for (let page = 0; page < 5; page++) {
    let q = guardrails().query().index(index).where(WhereConditions.equalTo(value)).limit(100);
    if (cursor) q = q.cursor(cursor);
    const res = await q.getMany();
    out.push(...res.results.map(withId));
    cursor = res.nextCursor;
    if (!cursor) break;
  }
  return out;
}

export async function guardrailsForPage(pageId) {
  const list = await queryBy('pageId', String(pageId));
  return Promise.all(list.map(async (g) => ({ ...g, needsReview: Boolean(await kvs.get(reviewKey(g.id))) })));
}

export const getCheck = (issueId) => kvs.get(`check:${issueId}`);
export const setCheck = (issueId, check) => kvs.set(`check:${issueId}`, check);
export const getJob = (jobId) => kvs.get(`job:${jobId}`);
export const setJob = (jobId, job) => kvs.set(`job:${jobId}`, job);
export { kvs };
