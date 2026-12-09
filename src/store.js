// Guardrails: the shared copy is a Jira project property (read by the Jira side, ADR 0005).
// The Confluence side also keeps a Custom Entity copy, used to list a page's guardrails.
// Checks and jobs are plain keys in the storage of the product that owns them.
import { randomUUID } from 'node:crypto';
import { kvs, WhereConditions } from '@forge/kvs';
import { retireIn, assertOnPage } from './lib/scope.js';
import { asApp, asUser, readProjectGuardrails, writeProjectGuardrails } from './atlassian.js';

const guardrails = () => kvs.entity('guardrail');
const reviewKey = (id) => `needsreview:${id}`;
const keptKey = (id) => `kept:${id}`;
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
  // Merge with the property row: "not a conflict" rulings live only there (addDismissReason).
  await updateProject(g.projectKey, (list) => {
    const old = list.find((x) => x.id === id);
    return [...list.filter((x) => x.id !== id), { ...old, id, ...value, dismissReasons: old?.dismissReasons ?? value.dismissReasons, needsReview }];
  });
  await guardrails().set(id, value);
  // The "needs review" flag (#5) is a plain key: the entity schema stays as it was.
  await (needsReview ? kvs.set(reviewKey(id), true) : kvs.delete(reviewKey(id)));
  if (!g.kept) await kvs.delete(keptKey(id)); // a real edit or new save ends an earlier "keep"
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

// "Keep" on review: the rule holds although its quote left the page. It is not reviewed again
// until the guardrail is saved anew.
export async function keepGuardrail(g) {
  await saveGuardrail({ ...g, needsReview: false, kept: true }, g.id);
  await kvs.set(keptKey(g.id), true);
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
  return Promise.all(list.map(async (g) => ({ ...g, needsReview: Boolean(await kvs.get(reviewKey(g.id))), kept: Boolean(await kvs.get(keptKey(g.id))) })));
}

export const getCheck = (issueId) => kvs.get(`check:${issueId}`);

// #6: every stored check, for the project overview. Checks carry their projectKey.
// ponytail: first 1,000 checks. Index checks by project if a site has more.
export async function allChecks() {
  const out = [];
  let cursor;
  let truncated = false;
  for (let page = 0; page < 10; page++) {
    let q = kvs.query().where('key', WhereConditions.beginsWith('check:')).limit(100);
    if (cursor) q = q.cursor(cursor);
    const res = await q.getMany();
    out.push(...res.results.map((r) => r.value));
    cursor = res.nextCursor;
    if (!cursor) break;
    if (page === 9) truncated = true;
  }
  return { checks: out, truncated };
}
export const setCheck = (issueId, check) => kvs.set(`check:${issueId}`, check);
export const getException = (issueId) => kvs.get(`exception:${issueId}`);
export const setException = (issueId, ex) => kvs.set(`exception:${issueId}`, ex);

// Every value stored under a key prefix (up to 1,000), for the project overview.
async function allByPrefix(prefix) {
  const out = [];
  let cursor;
  for (let page = 0; page < 10; page++) {
    let q = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100);
    if (cursor) q = q.cursor(cursor);
    const res = await q.getMany();
    out.push(...res.results.map((r) => r.value));
    cursor = res.nextCursor;
    if (!cursor) break;
  }
  return out;
}
export const allExceptions = () => allByPrefix('exception:'); // #20
export const getVerdict = (issueId) => kvs.get(`verdict:${issueId}`); // #55
export const setVerdict = (issueId, v) => kvs.set(`verdict:${issueId}`, v);
export const allVerdicts = () => allByPrefix('verdict:');

export const getJob = (jobId) => kvs.get(`job:${jobId}`);
export const setJob = (jobId, job) => kvs.set(`job:${jobId}`, job);
export { kvs };
