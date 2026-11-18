// The guardrail review agent (#5) on the shared runtime. Runs start from the Confluence
// page-updated trigger, so there is no startedBy. Every write waits for a person, and the
// review resolvers check that person can edit the decision page before they approve (ADR 0011).
import { chat } from '@forge/llm';
import { kvs } from '@forge/kvs';
import { Queue } from '@forge/events';
import api from '@forge/api';
import { createAgent } from '@codegeist/agent';
import { reviewConfig } from './tools.js';
import { capFromEnv } from '../agent/config.js';

export const reviewAgent = createAgent({
  ...reviewConfig,
  chat,
  kvs,
  api,
  queue: new Queue({ key: 'ddg-review-steps' }),
  // The review resolver checks edit rights on the page before it approves or rejects. The trigger
  // cancels a stale run as 'app:stale-review'.
  canApprove: ({ accountId }) => Boolean(accountId),
  dailyCap: capFromEnv(process.env.DDG_DAILY_CAP),
});
