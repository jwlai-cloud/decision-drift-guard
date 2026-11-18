// #5: the page-updated trigger and the review resolvers (Confluence side).
import { kvs } from '@forge/kvs';
import { timelineRows } from '@codegeist/agent';
import { asApp, asUser, route, confluence, getPage } from '../atlassian.js';
import { guardrailsForPage, markNeedsReview, saveGuardrail } from '../store.js';
import { storageToText } from '../lib/text.js';
import { guardrailsToReview, guardrailsBackOnPage, reviewGoal, OPEN_RUN } from './rules.js';
import { reviewAgent } from './agent.js';

const runKey = (pageId) => `reviewrun:${pageId}`;

export async function onPageEvent(event) {
  const pageId = String(event?.content?.id ?? '');
  if (!/^\d+$/.test(pageId)) return;
  const active = (await guardrailsForPage(pageId)).filter((g) => g.status === 'active');
  if (!active.length) return; // most pages have no guardrails: no model call, no storage write
  const page = await getPage(asApp(), pageId);
  const text = storageToText(page.storage);
  for (const g of guardrailsBackOnPage(active, text)) await saveGuardrail({ ...g, needsReview: false }, g.id);
  const open = await kvs.get(runKey(pageId)).then((id) => id && reviewAgent.get(id));
  if (OPEN_RUN.includes(open?.status)) return; // one review at a time per page
  const toReview = guardrailsToReview(active, text);
  if (!toReview.length) return; // every quote is still on the page: nothing changed for the guardrails
  await markNeedsReview(toReview);
  const ids = toReview.map((g) => g.id);
  const { runId } = await reviewAgent.start({
    goal: reviewGoal(pageId, ids),
    input: { pageId, guardrailIds: ids, projectKeys: [...new Set(toReview.map((g) => g.projectKey))] },
  });
  await kvs.set(runKey(pageId), runId);
  console.log(JSON.stringify({ review: pageId, guardrails: ids, runId }));
}

export const reviewStep = (event, context) => reviewAgent.step(event, context);

const pageIdOf = (context) => {
  const id = context.extension?.content?.id;
  if (!id) throw new Error('No page in context.');
  return String(id);
};

// Approving changes guardrails, so it needs edit rights on the decision page, checked with the
// person's own session.
async function assertCanEditPage(pageId) {
  const p = await confluence(asUser(), route`/wiki/api/v2/pages/${pageId}?include-operations=true`);
  const ops = p.operations?.results ?? p.operations ?? [];
  if (!ops.some((o) => o.operation === 'update')) throw new Error('You need permission to edit this page to approve guardrail changes.');
}

export async function reviewState(context) {
  const pageId = pageIdOf(context);
  const guardrails = (await guardrailsForPage(pageId)).map((g) => ({ id: g.id, text: g.text, projectKey: g.projectKey, status: g.status, needsReview: Boolean(g.needsReview) }));
  const runId = await kvs.get(runKey(pageId));
  const run = runId && (await reviewAgent.get(runId));
  return { guardrails, run: run ? { ...timelineRows(run, await reviewAgent.trace(runId)) } : null };
}

export async function reviewDecide(payload, context) {
  const pageId = pageIdOf(context);
  const runId = await kvs.get(runKey(pageId));
  if (!runId) throw new Error('No review on this page.');
  await assertCanEditPage(pageId);
  const callId = String(payload.callId);
  const accountId = context.accountId;
  if (payload.approve === true) await reviewAgent.approve(runId, callId, { accountId });
  else await reviewAgent.reject(runId, callId, { accountId, reason: 'Rejected in Review guardrails' });
  return reviewState(context);
}
