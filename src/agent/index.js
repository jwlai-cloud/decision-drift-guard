// The Decision agent on the shared runtime. No `policy`: every write waits for a person.
// No `canApprove`: only the person who started a run may approve, reject or cancel it.
// The resolvers also check that person can edit the work item (ADR 0009).
import { chat } from '@forge/llm';
import { kvs } from '@forge/kvs';
import { Queue } from '@forge/events';
import api from '@forge/api';
import { createAgent } from '@codegeist/agent';
import { agentConfig } from './config.js';

export const agent = createAgent({ ...agentConfig, chat, kvs, api, queue: new Queue({ key: 'ddg-agent-steps' }) });
