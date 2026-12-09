// The Decision agent on the shared runtime. No `policy`: every write waits for a person.
// `canApprove`: only the person who started a run may approve, reject or cancel it. The app may
// also cancel a run left open for a day (#53), so it can't block the work item forever.
// The resolvers also check that person can edit the work item (ADR 0009).
import { chat } from '@forge/llm';
import { kvs } from '@forge/kvs';
import { Queue } from '@forge/events';
import api from '@forge/api';
import { createAgent } from '@codegeist/agent';
import { agentConfig } from './config.js';
import { hooks } from './hooks.js';
import { asApp, getIssue, pageUrl } from '../atlassian.js';
import { setException, setVerdict, getVerdict } from '../store.js';
import { verdictRecord } from '../lib/verdict.js';
import { exceptionRecord } from '../lib/exception.js';
import { mayDecide } from '../lib/runs.js';

// The exception the agent drafted becomes the work item's exception request (#20), under its own
// key: the panel and the project overview merge it in while the conflict is with that guardrail.
hooks.draftCreated = async (draft, input) => {
  const ex = exceptionRecord(input, draft);
  if (!ex) return; // a check run, not an exception run
  const issue = await getIssue(asApp(), draft.issueKey);
  await setException(issue.id, ex);
};

// #55: the verdict, stored with the state hash taken when the run started, so the panel drops it
// once the work item changes (even mid-run).
hooks.verdictRecorded = async (v, input, runId) => {
  if (!input?.issueKey || input.rovo || input.guardrailId) return;
  const issue = await getIssue(asApp(), input.issueKey);
  const rec = verdictRecord(v, input, { issueId: issue.id, issueKey: issue.key, projectKey: issue.projectKey, runId }, await getVerdict(issue.id));
  if (!rec) return;
  // The link only, no title: someone viewing the panel may not be allowed to open the page.
  if (rec.decisionPageId) rec.pageUrl = await pageUrl(asApp(), rec.decisionPageId).catch(() => null);
  await setVerdict(issue.id, rec);
};

export const agent = createAgent({ ...agentConfig, canApprove: (args) => mayDecide(args), chat, kvs, api, queue: new Queue({ key: 'ddg-agent-steps' }) });
