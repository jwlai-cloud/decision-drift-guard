// The pages a run may read (ADR 0009). Built in the resolver, with the person's own session,
// before the run starts: Confluence only returns pages that person can open. The queued tools
// act as the app, so they return nothing outside this list.
import { route } from '@forge/api';
import { confluence } from '../atlassian.js';

// A decision is superseded when its page carries one of these labels.
export const SUPERSEDED_LABELS = ['superseded', 'decision-superseded'];
export const DECISION_LABELS = ['adr', 'decision', 'decision-record', ...SUPERSEDED_LABELS];
const MAX_PAGES = 500; // ponytail: first 500 pages. Page further if a decision space grows past that.
const q = (s) => `"${String(s).replace(/["\\]/g, '')}"`;

async function cqlIds(client, cql) {
  const ids = [];
  for (let start = 0; ids.length < MAX_PAGES; start += 100) {
    const res = await confluence(client, route`/wiki/rest/api/search?cql=${cql}&limit=100&start=${start}`);
    const batch = (res.results ?? []).map((r) => r.content?.id).filter(Boolean).map(String);
    ids.push(...batch);
    if (batch.length < 100) break;
  }
  return ids.slice(0, MAX_PAGES);
}

// CQL search for these page IDs, 100 per search. Confluence returns only pages the client can open.
// A project holds about 40 guardrails (a property's size limit), so this is one search in practice.
async function pagesById(client, pageIds, andCql = '') {
  const own = [...new Set(pageIds.map(String))].filter((id) => /^\d+$/.test(id));
  const hits = [];
  for (let i = 0; i < own.length; i += 100) {
    const ids = own.slice(i, i + 100);
    const res = await confluence(client, route`/wiki/rest/api/search?cql=${`id in (${ids.join(',')})${andCql}`}&limit=100&expand=content.space`);
    hits.push(...(res.results ?? []).filter((r) => r.content?.id));
  }
  return hits;
}

// #74: the pages, of these, that the person behind `client` (asUser) can open.
export const openablePages = async (client, pageIds) => (await pagesById(client, pageIds)).map((r) => String(r.content.id));

// #75: the pages, of these, labelled superseded. The same labels the agent's get_decision_page reads.
export const supersededPages = async (client, pageIds) =>
  (await pagesById(client, pageIds, ` AND label in (${SUPERSEDED_LABELS.map(q).join(',')})`)).map((r) => String(r.content.id));

// guardrailPageIds: the pages the project's guardrails came from.
export async function buildAllowlist(client, guardrailPageIds) {
  const spaces = new Set();
  const seen = []; // guardrail pages this person can open: always on the list
  for (const r of await pagesById(client, guardrailPageIds)) {
    seen.push(String(r.content.id));
    if (r.content.space?.key) spaces.add(r.content.space.key);
  }
  const parts = [`label in (${DECISION_LABELS.map(q).join(',')})`];
  if (spaces.size) parts.push(`space in (${[...spaces].map(q).join(',')})`);
  return [...new Set([...seen, ...(await cqlIds(client, `type = page AND (${parts.join(' OR ')})`))])];
}

// For the tools: a real run always carries the list. No list in a real run means no pages.
export function pageAllowed(ctx, pageId) {
  const { issueKey, allowedPages, rovo } = ctx.input ?? {};
  if (Array.isArray(allowedPages)) return allowedPages.includes(String(pageId));
  if (rovo) return true; // Rovo reads as the person chatting: Confluence enforces page access itself
  return !issueKey; // a real agent run always carries a list; only tool unit tests run with no scope
}
