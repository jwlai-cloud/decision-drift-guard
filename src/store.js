// Forge storage. Guardrails are a Custom Entity (ADR 0001); checks and jobs are plain keys.
import { randomUUID } from 'node:crypto';
import { kvs, WhereConditions } from '@forge/kvs';

const guardrails = () => kvs.entity('guardrail');
const withId = ({ key, value }) => ({ id: key, ...value });

export async function saveGuardrail(g, id = `g-${randomUUID()}`) {
  await guardrails().set(id, {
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
  });
  return id;
}

export async function getGuardrail(id) {
  const value = await guardrails().get(id);
  return value ? { id, ...value } : undefined;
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

export const guardrailsForProject = (projectKey) => queryBy('projectKey', projectKey);
export const guardrailsForPage = (pageId) => queryBy('pageId', String(pageId));

export async function addDismissReason(id, entry) {
  const g = await getGuardrail(id);
  if (!g) return;
  const { id: _, ...value } = g;
  await guardrails().set(id, { ...value, dismissReasons: [...(g.dismissReasons ?? []), entry].slice(-20) });
}

export const getCheck = (issueId) => kvs.get(`check:${issueId}`);
export const setCheck = (issueId, check) => kvs.set(`check:${issueId}`, check);
export const getJob = (jobId) => kvs.get(`job:${jobId}`);
export const setJob = (jobId, job) => kvs.set(`job:${jobId}`, job);
export { kvs };
