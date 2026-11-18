// Live evals: the shared handlers (hub liveEvalHandlers) with this app's own checks. The shared
// handler logs one cost line per scenario (hub #46), so this app adds no cost log of its own.
import { liveEvalHandlers } from '@codegeist/agent/evals.js';
import { agentConfig } from '../config.js';
import { scenarios as golden } from './scenarios.js';
import { liveChecks } from './checks.js';

export const liveEvals = ({ chat, kvs, queue, scenarios = golden, ...rest }) =>
  liveEvalHandlers({ agentConfig, scenarios, chat, kvs, queue, checks: liveChecks, ...rest });
