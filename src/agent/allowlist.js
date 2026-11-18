// The pages a run may read (ADR 0009). Built in the resolver, with the person's own session,
// before the run starts: Confluence only returns pages that person can open. The queued tools
// act as the app, so they return nothing outside this list.
import { route } from '@forge/api';
import { confluence } from '../atlassian.js';

export const DECISION_LABELS = ['adr', 'decision', 'decision-record', 'superseded', 'decision-superseded'];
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

// guardrailPageIds: the pages the project's guardrails came from.
export async function buildAllowlist(client, guardrailPageIds) {
  const spaces = new Set();
  const seen = []; // guardrail pages this person can open: always on the list
  const own = [...new Set(guardrailPageIds.map(String))].filter((id) => /^\d+$/.test(id));
  if (own.length) {
    const res = await confluence(client, route`/wiki/rest/api/search?cql=${`id in (${own.join(',')})`}&limit=100&expand=content.space`);
    for (const r of res.results ?? []) {
      if (r.content?.id) seen.push(String(r.content.id));
      if (r.content?.space?.key) spaces.add(r.content.space.key);
    }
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
