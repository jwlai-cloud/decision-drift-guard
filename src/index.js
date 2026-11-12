import Resolver from '@forge/resolver';
import { randomUUID } from 'node:crypto';
import { asUser, route, jira, getPage, createPage } from './atlassian.js';
import { getCheck, setCheck, getJob, setJob, getGuardrail, saveGuardrail, retireGuardrail, guardrailsForPage, addDismissReason } from './store.js';
import { enqueue, issueState, runCheck, runExtract } from './jobs.js';
import { demoPage, demoProject, demoIssue } from './demo.js';
import { storageToText, containsVerbatim, norm, csv } from './lib/text.js';
import { shouldCheck } from './lib/scope.js';

const resolver = new Resolver();
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const STALE_MS = 90_000;

// ---------- Confluence: Create guardrails ----------

resolver.define('startExtract', async ({ context }) => {
  const pageId = context.extension?.content?.id;
  if (!pageId) throw new Error('No page in context.');
  const page = await getPage(asUser(), pageId);
  let projects = [];
  try {
    // ponytail: first 100 projects by name only. Page with startAt/isLast if a site has more.
    const res = await jira(asUser(), route`/rest/api/3/project/search?maxResults=100&orderBy=name`);
    projects = (res.values ?? []).map((p) => ({ key: p.key, name: p.name }));
  } catch (e) {
    console.warn(`could not list Jira projects: ${e.message}`);
  }
  const projectKeys = projects.map((p) => p.key);
  const existing = await guardrailsForPage(pageId); // active and retired; the UI labels them
  const jobId = randomUUID();
  await setJob(jobId, { status: 'pending' });
  // ponytail: page text capped at 60k chars to fit the queue payload. Chunk long pages if this bites.
  await enqueue({ type: 'extract', jobId, projectKeys, page: { id: page.id, title: page.title, text: storageToText(page.storage).slice(0, 60_000) } });
  return { jobId, projectKeys, projects, existing, page: { id: page.id, title: page.title } };
});

resolver.define('getJob', async ({ payload }) => (await getJob(String(payload.jobId))) ?? { status: 'pending' });

resolver.define('saveGuardrails', async ({ payload, context }) => {
  const pageId = context.extension?.content?.id;
  const page = await getPage(asUser(), pageId);
  const pageText = storageToText(page.storage);
  const saved = [];
  const rejected = [];
  for (const item of payload.items ?? []) {
    const g = { text: norm(item.text).slice(0, 300), quote: norm(item.quote), projectKey: norm(item.projectKey).toUpperCase(), components: csv(item.components), labels: csv(item.labels) };
    // UI input is untrusted too: re-check the quote and require a scope (ADR 0001, ADR 0002).
    if (!g.text || !g.projectKey || !containsVerbatim(pageText, g.quote)) {
      rejected.push(g.text || '(empty)');
      continue;
    }
    try {
      saved.push(await saveGuardrail({ ...g, pageId: page.id, pageTitle: page.title, pageUrl: page.url }));
    } catch (e) {
      console.warn(`could not save guardrail for project ${g.projectKey}: ${e.message}`);
      rejected.push(`${g.text} (project ${g.projectKey} not found or not writable)`);
    }
  }
  return { saved: saved.length, rejected };
});

resolver.define('retireGuardrail', async ({ payload, context }) => {
  const pageId = context.extension?.content?.id;
  if (!pageId) throw new Error('No page in context.');
  await retireGuardrail(String(payload.id), pageId);
  return guardrailsForPage(pageId);
});

// ---------- Jira: issue panel ----------

async function panelState(issueId, { force = false } = {}) {
  const state = await issueState(issueId);
  let check = await getCheck(state.issue.id);
  const stalePending = check?.status === 'pending' && Date.now() - Date.parse(check.checkedAt) > STALE_MS;
  if (force || !check || check.hash !== state.hash || stalePending) {
    // `prev` remembers the last real result so a recheck does not comment twice for the same flag.
    const prev = check?.status === 'pending' ? check.prev : check && { status: check.status, guardrailId: check.guardrailId };
    check = { status: 'pending', hash: state.hash, issueKey: state.issue.key, projectKey: state.issue.projectKey, checkedAt: new Date().toISOString(), prev };
    await setCheck(state.issue.id, check);
    await enqueue({ type: 'check', issueId: state.issue.id });
  }
  const guardrail = check.guardrailId ? state.guardrails.find((g) => g.id === check.guardrailId) ?? (await getGuardrail(state.issue.projectKey, check.guardrailId)) : undefined;
  return { check, guardrail, guardrailsInScope: state.guardrails.length };
}

const issueIdOf = (context) => {
  const id = context.extension?.issue?.id;
  if (!id) throw new Error('No work item in context.');
  return id;
};

resolver.define('getPanel', ({ context }) => panelState(issueIdOf(context)));
resolver.define('recheck', ({ context }) => panelState(issueIdOf(context), { force: true }));

resolver.define('dismiss', async ({ payload, context }) => {
  const issueId = issueIdOf(context);
  const reason = norm(payload.reason).slice(0, 500);
  if (!reason) throw new Error('Give a reason.');
  const check = await getCheck(issueId);
  if (check?.status !== 'conflict') throw new Error('No open conflict to dismiss.');
  await addDismissReason(check.projectKey, check.guardrailId, { issueKey: check.issueKey, reason, by: context.accountId, at: new Date().toISOString() });
  // The new ruling changes the state hash, so mark this result with the new hash to keep it dismissed.
  const state = await issueState(issueId);
  await setCheck(issueId, { ...check, status: 'dismissed', dismissReason: reason, hash: state.hash });
  return panelState(issueId);
});

resolver.define('requestException', async ({ context }) => {
  const issueId = issueIdOf(context);
  const check = await getCheck(issueId);
  if (check?.status !== 'conflict') throw new Error('No open conflict.');
  if (check.exception) return panelState(issueId);
  const guardrail = await getGuardrail(check.projectKey, check.guardrailId);
  if (!guardrail) throw new Error('Guardrail not found.');
  const decision = await getPage(asUser(), guardrail.pageId);
  const issueUrl = `${decision.siteUrl}/browse/${check.issueKey}`;
  const title = `Exception request: ${check.issueKey} vs ${decision.title}`.slice(0, 250);
  const storage = [
    `<p><strong>Status:</strong> Draft exception request. If accepted, this page supersedes the decision below for the work named here.</p>`,
    `<h2>Decision</h2>`,
    `<p><a href="${esc(decision.url)}">${esc(decision.title)}</a></p>`,
    `<p><strong>Guardrail:</strong> ${esc(guardrail.text)}</p>`,
    `<blockquote><p>${esc(guardrail.quote)}</p></blockquote>`,
    `<h2>Work that conflicts</h2>`,
    `<p><a href="${esc(issueUrl)}">${esc(check.issueKey)}</a></p>`,
    `<blockquote><p>${esc(check.issueQuote)}</p></blockquote>`,
    check.reason ? `<p>${esc(check.reason)}</p>` : '',
    `<h2>Why an exception is needed</h2><p>(Fill in.)</p>`,
    `<h2>What changes in the decision</h2><p>(Fill in: one-off exception, or the decision is replaced.)</p>`,
    `<h2>Approver</h2><p>(Decision owner.)</p>`,
  ].join('');
  const draft = await createPage(asUser(), { spaceId: decision.spaceId, parentId: decision.id, title, storage, draft: true });
  await setCheck(issueId, { ...check, exception: { pageId: draft.id, url: draft.editUrl, title } });
  return panelState(issueId);
});

// ---------- Demo data ----------

resolver.define('demoPage', () => demoPage());
resolver.define('demoProject', ({ payload, context }) => demoProject({ pageId: String(payload.pageId), accountId: context.accountId }));
resolver.define('demoIssue', ({ payload }) => demoIssue({ siteUrl: String(payload.siteUrl) }));

export const handler = resolver.getDefinitions();

// ---------- Jira trigger (ADR 0002 step 1) ----------

export async function onIssueEvent(event) {
  if (!shouldCheck(event) || !event.issue?.id) return;
  await enqueue({ type: 'check', issueId: event.issue.id });
}

// ---------- Async consumer ----------

export async function runJob(event) {
  const body = event.body ?? {};
  if (body.type === 'check') return void (await runCheck(body.issueId));
  if (body.type === 'extract') {
    try {
      await runExtract(body);
    } catch (e) {
      console.error(`extract failed: ${e.message}`);
      await setJob(body.jobId, { status: 'error', error: 'Could not read guardrails from this page. Try again.' });
    }
    return;
  }
  console.warn(`unknown job type: ${body.type}`);
}
