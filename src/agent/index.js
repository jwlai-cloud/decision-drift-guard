// The Decision agent on the shared runtime. No `policy`: every write waits for a person.
// No `canApprove`: only the person who started a run may approve, reject or cancel it.
// The resolvers also check that person can edit the work item (ADR 0009).
import { chat } from '@forge/llm';
import { kvs } from '@forge/kvs';
import { Queue } from '@forge/events';
import api from '@forge/api';
import { createAgent } from '@codegeist/agent';
import { agentConfig } from './config.js';
import { hooks } from './hooks.js';
import { asApp, getIssue } from '../atlassian.js';
import { getCheck, setCheck } from '../store.js';

// The exception the agent drafted becomes the work item's exception request (#20), so the panel
// and the project overview show it, the same as the old template button did.
hooks.draftCreated = async ({ issueKey, pageId, url, title }) => {
  const issue = await getIssue(asApp(), issueKey);
  const check = await getCheck(issue.id);
  if (check?.status === 'conflict' && !check.exception) await setCheck(issue.id, { ...check, exception: { pageId, url, title } });
};

export const agent = createAgent({ ...agentConfig, chat, kvs, api, queue: new Queue({ key: 'ddg-agent-steps' }) });
