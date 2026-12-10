import Resolver from '@forge/resolver';
import { randomUUID } from 'node:crypto';
import { asApp, asUser, route, jira, getIssue, getPage, logError } from './atlassian.js';
import { timelineRows } from '@codegeist/agent';
import { agent } from './agent/index.js';
import { agentGoal } from './agent/goals.js';
import { chat } from '@forge/llm';
import { liveEvals } from './agent/evals/live.js';
import { rovoAction } from './rovo/actions.js';
import * as tools from './agent/tools.js';
import { Queue } from '@forge/events';
import { buildAllowlist, openablePages, supersededPages } from './agent/allowlist.js';
import { guardrailsForProject } from './store.js';
import { kvs, getCheck, setCheck, getJob, setJob, getGuardrail, saveGuardrail, retireGuardrail, guardrailsForPage, addDismissReason } from './store.js';
import { enqueue, issueState, runCheck, runExtract } from './jobs.js';
import { demoPage, demoProject, demoIssue } from './demo.js';
import { storageToText, containsVerbatim, norm, csv } from './lib/text.js';
import { shouldCheck } from './lib/scope.js';
import { reviewState, reviewDecide } from './review/index.js';
export { onPageEvent, reviewStep } from './review/index.js';
import { reviewSweep } from './review/index.js';
import { projectOverview } from './lib/overview.js';
import { withException } from './lib/exception.js';
import { isOpen, isAbandoned, STALE_CANCELLER } from './lib/runs.js';
import { assertCanEditPage, assertCanEditProject, assertCanEditIssue, assertCanAddChildPage, assertIssuePermissions } from './permissions.js';
import { allChecks, allExceptions, getException, getVerdict, allVerdicts } from './store.js';
import { currentVerdict, agentConflicts, hideDecision } from './lib/verdict.js';

const resolver = new Resolver();
const STALE_MS = 90_000;

// ---------- Confluence: Create guardrails ----------

resolver.define('startExtract', async ({ context }) => {
  const pageId = context.extension?.content?.id;
  if (!pageId) throw new Error('No page in context.');
  const page = await getPage(asUser(), pageId);
  // #57: a proposed exception restates the decision it argues against; it is not a decision.
  if (/^proposed exception\b/i.test(page.title)) throw new Error('This page is a proposed exception, not a decision. Create guardrails from the decision page itself.');
  let projects = [];
  try {
    // ponytail: first 100 projects by name only. Page with startAt/isLast if a site has more.
    const res = await jira(asUser(), route`/rest/api/3/project/search?maxResults=100&orderBy=name`);
    projects = (res.values ?? []).map((p) => ({ key: p.key, name: p.name }));
  } catch (e) {
    console.warn(`could not list Jira projects: ${logError(e)}`);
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

// -> 'ok' | 'denied' | 'missing' | 'error'
const projectRight = (projectKey) =>
  assertCanEditProject(asUser(), projectKey).then(
    () => 'ok',
    (e) => (e.denied ? 'denied' : e.status === 404 ? 'missing' : 'error'),
  );

resolver.define('saveGuardrails', async ({ payload, context }) => {
  const pageId = context.extension?.content?.id;
  if (!pageId) throw new Error('No page in context.');
  // #51: only someone who can edit the decision page adds guardrails from it.
  await assertCanEditPage(asUser(), pageId, 'add guardrails from it');
  const page = await getPage(asUser(), pageId);
  const pageText = storageToText(page.storage);
  const saved = [];
  const rejected = [];
  const projectOk = new Map();
  for (const item of payload.items ?? []) {
    const g = { text: norm(item.text).slice(0, 300), quote: norm(item.quote), projectKey: norm(item.projectKey).toUpperCase(), components: csv(item.components), labels: csv(item.labels) };
    // UI input is untrusted too: re-check the quote and require a scope (ADR 0001, ADR 0002).
    if (!g.text || !g.projectKey || !containsVerbatim(pageText, g.quote)) {
      rejected.push(g.text || '(empty)');
      continue;
    }
    // #51: and only on projects where they can edit work items, checked once per project.
    if (!projectOk.has(g.projectKey)) projectOk.set(g.projectKey, await projectRight(g.projectKey));
    const right = projectOk.get(g.projectKey);
    if (right !== 'ok') {
      if (right === 'error') projectOk.delete(g.projectKey); // a failed check is retried, not cached
      rejected.push(`${g.text} (${right === 'denied' ? `you can't edit work items in project ${g.projectKey}` : right === 'missing' ? `project ${g.projectKey} not found` : `could not check your rights on ${g.projectKey}; try again`})`);
      continue;
    }
    try {
      saved.push(await saveGuardrail({ ...g, pageId: page.id, pageTitle: page.title, pageUrl: page.url }));
    } catch (e) {
      console.warn(`could not save guardrail for project ${g.projectKey}: ${logError(e)}`);
      rejected.push(`${g.text} (project ${g.projectKey} not found or not writable)`);
    }
  }
  return { saved: saved.length, rejected };
});

resolver.define('retireGuardrail', async ({ payload, context }) => {
  const pageId = context.extension?.content?.id;
  if (!pageId) throw new Error('No page in context.');
  await assertCanEditPage(asUser(), pageId, 'retire its guardrails'); // #51
  // Retiring removes a rule from a project's checks, so it needs the same project right as saving.
  const g = (await guardrailsForPage(pageId)).find((x) => x.id === String(payload.id));
  if (g?.projectKey) await assertCanEditProject(asUser(), g.projectKey);
  await retireGuardrail(String(payload.id), pageId);
  return guardrailsForPage(pageId);
});

// ---------- Jira: issue panel ----------

async function panelState(issueId, { force = false, viewer } = {}) {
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
  const found = check.guardrailId ? state.guardrails.find((g) => g.id === check.guardrailId) ?? (await getGuardrail(state.issue.projectKey, check.guardrailId)) : undefined;
  const agentVerdict = currentVerdict(await getVerdict(state.issue.id), state.hash, viewer); // #55
  const { guardrail, check: shown } = await forViewer(found, check);
  return { check: withException(shown, await getException(state.issue.id)), guardrail, guardrailsInScope: state.guardrails.length, agentVerdict };
}

// #74: the guardrail was read as the app. Its quote, page title and the model's reason (which can
// restate the decision) are shown only to people who can open the decision page. A failed check hides them.
async function forViewer(guardrail, check) {
  if (!guardrail?.pageId) return { guardrail, check };
  const ok = await openablePages(asUser(), [guardrail.pageId]).then(
    (ids) => ids.includes(String(guardrail.pageId)),
    (e) => (console.warn(`page access check failed: ${logError(e)}`), false),
  );
  return ok ? { guardrail, check } : hideDecision(guardrail, check);
}

const issueIdOf = (context) => {
  const id = context.extension?.issue?.id;
  if (!id) throw new Error('No work item in context.');
  return id;
};

resolver.define('getPanel', ({ context }) => panelState(issueIdOf(context), { viewer: context.accountId }));
// #52: a forced recheck spends a model call and a dismissal becomes a ruling the checks read,
// so both need edit rights on the work item, checked as the person.
resolver.define('recheck', async ({ context }) => {
  const issueId = issueIdOf(context);
  await assertCanEdit(issueId, 'check it again');
  return panelState(issueId, { force: true, viewer: context.accountId });
});

resolver.define('dismiss', async ({ payload, context }) => {
  const issueId = issueIdOf(context);
  await assertCanEdit(issueId, 'mark it not a conflict');
  const reason = norm(payload.reason).slice(0, 500);
  if (!reason) throw new Error('Give a reason.');
  const check = await getCheck(issueId);
  if (check?.status !== 'conflict') throw new Error('No open conflict to dismiss.');
  // A ruling is read by every check on the project, so it needs the project right that adding a
  // guardrail needs, not just this work item's.
  await assertCanEditProject(asUser(), check.projectKey).catch((e) => {
    throw e.denied ? new Error(`You need permission to edit work items in project ${check.projectKey} to mark a conflict as not a conflict.`) : e;
  });
  await addDismissReason(check.projectKey, check.guardrailId, { issueKey: check.issueKey, reason, by: context.accountId, at: new Date().toISOString() });
  // The new ruling changes the state hash, so mark this result with the new hash to keep it dismissed.
  const state = await issueState(issueId);
  await setCheck(issueId, { ...check, status: 'dismissed', dismissReason: reason, hash: state.hash });
  return panelState(issueId, { viewer: context.accountId });
});

// The "(Fill in.)" template button is gone (#20): the agent drafts the exception, each step approved.

// ---------- Jira: Decision agent runs on the issue panel ----------
// The run ID is kept per work item on the server. The client never sends one, so a
// person can only see and steer the run of the work item they have open.

const runKey = (issueId) => `agentrun:${issueId}`;

// Tools run as the app, so the person's own rights are checked here, with their session:
// starting and approving need "Edit work items" on this work item (ADR 0009).
const assertCanEdit = (issueId, what) => assertCanEditIssue(asUser(), issueId, what);

// Only the person who started a run sees its details: its rows quote pages read as the app.
async function agentView(issueId, accountId) {
  const runId = await kvs.get(runKey(issueId));
  if (!runId) return null;
  const run = await agent.get(runId);
  if (!run) return null;
  if (run.startedBy !== accountId) return { status: run.status, rows: [], pending: [], othersRun: isOpen(run), replaceable: isAbandoned(run) };
  // queued false at start: Forge's queue refused the push; the sweep pushes it within about 10 minutes.
  const waitingForQueue = run.status === 'queued' && (await kvs.get(`agentqueued:${issueId}`)) === false;
  return { ...timelineRows(run, await agent.trace(runId)), answer: run.answer, waitingForQueue };
}

resolver.define('agentRun', ({ context }) => agentView(issueIdOf(context), context.accountId));

resolver.define('agentStart', async ({ payload, context }) => {
  const issueId = issueIdOf(context);
  await assertCanEdit(issueId);
  const issue = await getIssue(asApp(), issueId);
  const mode = String(payload.mode);
  const openId = await kvs.get(runKey(issueId));
  const open = openId && (await agent.get(openId));
  if (isOpen(open) && !isAbandoned(open)) throw new Error('An agent run is still open on this work item. Finish or cancel it first; a run left open for a day can be replaced.');
  const check = await getCheck(issueId);
  if (mode === 'exception' && check?.status !== 'conflict') throw new Error('There is no open conflict to request an exception for.');
  if (mode === 'exception' && withException(check, await getException(issueId))?.exception) throw new Error('An exception was already requested for this conflict.');
  const guardrail = mode === 'exception' ? await getGuardrail(issue.projectKey, check.guardrailId) : undefined;
  if (mode === 'exception' && !guardrail?.pageId) throw new Error('The guardrail this conflict comes from no longer exists. Check the work item again first.');
  // The person is present here, so this search runs with their own rights (ADR 0009).
  const allowedPages = await buildAllowlist(asUser(), (await guardrailsForProject(issue.projectKey)).map((g) => g.pageId));
  if (guardrail && !allowedPages.includes(String(guardrail.pageId))) throw new Error('You cannot open the decision page this conflict comes from.');
  // #56: an exception run's writes run as the app (a page, an assignee, comments), so the person
  // must hold those rights themselves: add pages in the decision's space, assign and comment here.
  if (mode === 'exception') {
    await assertCanAddChildPage(asUser(), guardrail.pageId);
    await assertIssuePermissions(asUser(), issueId, ['ASSIGN_ISSUES', 'ADD_COMMENTS'], 'request an exception, which assigns the decision owner and comments');
  }
  // #53: only now, after every check passed, replace a run left open for a day. If it moved or
  // finished meanwhile, the runtime refuses: read it again and refuse only if it's still open.
  if (isAbandoned(open)) {
    await agent.cancel(openId, { accountId: STALE_CANCELLER }).catch(async (e) => {
      if (isOpen(await agent.get(openId))) throw new Error('Another agent run on this work item just moved. Try again in a moment.');
      console.warn(`stale cancel skipped: ${logError(e)}`);
    });
  }
  const { runId, queued } = await agent.start({
    goal: agentGoal(mode, issue, guardrail),
    input: { issueKey: issue.key, projectKey: issue.projectKey, allowedPages, stateHash: (await issueState(issueId)).hash, startedBy: context.accountId, ...(guardrail?.pageId && { pageId: String(guardrail.pageId), guardrailId: guardrail.id }) },
    startedBy: context.accountId,
  });
  await kvs.set(runKey(issueId), runId);
  await kvs.set(`agentqueued:${issueId}`, queued); // read by every agentView, so the note survives polling
  return agentView(issueId, context.accountId);
});

// #53: the person who started a run can stop it, for example one left waiting for approval.
resolver.define('agentCancel', async ({ context }) => {
  const issueId = issueIdOf(context);
  const runId = await kvs.get(runKey(issueId));
  if (!runId) throw new Error('No agent run on this work item.');
  await assertCanEdit(issueId, 'cancel the agent');
  await agent.cancel(runId, { accountId: context.accountId }); // the runtime allows only the starter
  return agentView(issueId, context.accountId);
});

resolver.define('agentDecide', async ({ payload, context }) => {
  const issueId = issueIdOf(context);
  const runId = await kvs.get(runKey(issueId));
  if (!runId) throw new Error('No agent run on this work item.');
  await assertCanEdit(issueId);
  const callId = String(payload.callId);
  const accountId = context.accountId;
  if (payload.approve === true) await agent.approve(runId, callId, { accountId });
  else await agent.reject(runId, callId, { accountId, reason: 'Rejected in the issue panel' });
  return agentView(issueId, accountId);
});

// ---------- Confluence: Review guardrails (#5) ----------

resolver.define('reviewState', ({ context }) => reviewState(context));
resolver.define('reviewDecide', ({ payload, context }) => reviewDecide(payload, context));

// ---------- Jira: project overview (#6) ----------

resolver.define('projectOverview', async ({ context }) => {
  const projectKey = context.extension?.project?.key;
  if (!projectKey) throw new Error('No project in context.');
  const { checks, truncated } = await allChecks();
  const verdicts = (await allVerdicts()).filter((v) => v?.projectKey === projectKey && v.verdict === 'conflict');
  // Verdict keys first: they are the work items no guardrail covers, which the 100 cap would drop first.
  const keys = [...new Set([...verdicts.map((v) => v.issueKey), ...checks.filter((c) => c?.projectKey === projectKey && c.issueKey).map((c) => c.issueKey)])];
  // Ask Jira, as the viewer, which of these work items they can see, and which are done.
  // ponytail: first 100 flagged work items per project. Page the search if a project has more.
  const visible = new Map();
  if (keys.length) {
    const jql = `key in (${keys.slice(0, 100).join(',')})`;
    const res = await jira(asUser(), route`/rest/api/3/search/jql?jql=${jql}&maxResults=100&fields=status`);
    for (const i of res.issues ?? []) visible.set(i.key, { done: i.fields?.status?.statusCategory?.key === 'done' });
  }
  const exByKey = new Map((await allExceptions()).map((e) => [e.issueKey, e]));
  const merged = checks.map((c) => withException(c, exByKey.get(c?.issueKey)));
  const guardrails = await guardrailsForProject(projectKey);
  // #74: the model's reason can restate a decision, so it is shown only for pages the viewer can open.
  const pageIds = guardrails.map((g) => g.pageId);
  const openable = new Set(await openablePages(asUser(), pageIds).catch(() => []));
  // #75: a flag from a superseded decision is no longer open; the next check of that work item clears it.
  const superseded = new Set(await supersededPages(asApp(), pageIds).catch(() => []));
  return { ...projectOverview(projectKey, guardrails, merged, visible, { truncated: truncated || keys.length > 100, openable, superseded }), agentConflicts: agentConflicts(verdicts, projectKey, visible, new Map(checks.filter((c) => c?.issueKey).map((c) => [c.issueKey, c.hash]))), siteUrl: context.siteUrl ?? '' };
});

// ---------- Rovo: Decision Check agent and the "check against decisions" skill (#7, #19) ----------
// Read-only actions, acting as the person chatting.

export const rovoGetWorkItem = rovoAction(tools.getWorkItem, asUser);
export const rovoListGuardrails = rovoAction(tools.listGuardrails, asUser);
export const rovoSearchDecisions = rovoAction(tools.searchDecisions, asUser);
export const rovoGetDecisionPage = rovoAction(tools.getDecisionPage, asUser);

// ---------- Demo data ----------

resolver.define('demoPage', () => demoPage());
// #51: the demo writes guardrails from the page the client names, so the same checks apply:
// edit rights on that page, and on DDGD when it already exists (a new one is the person's own).
resolver.define('demoProject', async ({ payload, context }) => {
  const pageId = String(payload.pageId);
  await assertCanEditPage(asUser(), pageId, 'load demo guardrails from it');
  const right = await projectRight('DDGD');
  if (right === 'denied' || right === 'error') throw new Error(right === 'denied' ? 'You need permission to edit work items in project DDGD to load demo data.' : 'Could not check your rights on project DDGD. Try again.');
  return demoProject({ pageId, accountId: context.accountId });
});
resolver.define('demoIssue', ({ payload }) => demoIssue({ siteUrl: String(payload.siteUrl) }));

export const handler = resolver.getDefinitions();

// ---------- Jira trigger (ADR 0002 step 1) ----------

export async function onIssueEvent(event) {
  if (!shouldCheck(event) || !event.issue?.id) return;
  await enqueue({ type: 'check', issueId: event.issue.id });
}

export const agentStep = (event, context) => agent.step(event, context);
// Re-pushes runs whose queue push failed or whose step job was lost (hub #22), for each agent.
// Forge allows one five-minute scheduled trigger, so this one sweeps both agents.
export const agentSweep = async () => {
  for (const sweep of [() => agent.sweep(), () => reviewSweep()]) {
    try {
      await sweep();
    } catch (e) {
      console.warn(`sweep failed: ${logError(e)}`); // one agent's failure must not skip the other
    }
  }
};

// ---------- Async consumer ----------

export async function runJob(event) {
  const body = event.body ?? {};
  if (body.type === 'check') return void (await runCheck(body.issueId));
  if (body.type === 'extract') {
    try {
      await runExtract(body);
    } catch (e) {
      console.error(`extract failed: ${logError(e)}`);
      await setJob(body.jobId, { status: 'error', error: 'Could not read guardrails from this page. Try again.' });
    }
    return;
  }
  console.warn(`unknown job type: ${body.type}`);
}

// ---------- Live evals (hub packages/shared/agent/README.md "Evals") ----------
// A static web trigger queues one scenario; a consumer (300 s) runs it with this app's own checks
// and stores the result under evals:status:<n>. Spends real model calls, so it needs EVAL_TOKEN.

const evals = liveEvals({ chat, kvs, queue: new Queue({ key: 'ddg-live-evals' }) }); // own checks and a cost log line per scenario
export const liveEvalsTrigger = (req) => evals.trigger(req);
export const liveEvalsRun = (event) => evals.consumer(event);
