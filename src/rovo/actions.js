// #7, #19: Rovo actions for "check against decisions". They reuse the Decision agent's read tools,
// so Rovo chat and the background agent see the same data. Rovo has no approval gate, so only
// read tools are exposed (shared ADR 0008). Each call acts as the person chatting (asUser), so
// Jira and Confluence permissions apply: nobody can read a page or work item through Rovo that they
// can't open themselves.
import { defineTools, checkArgs } from '@codegeist/agent';
import * as tools from '../agent/tools.js';

const defined = defineTools(Object.values(tools));

// The citation token is the item's own ID (work item key, page ID, guardrail ID), so Rovo can show it.
const ctxFor = (client) => ({ runId: 'rovo', callId: 'rovo', input: {}, idempotencyKey: 'rovo', cite: (id) => String(id), asApp: () => client, log() {} });

export function rovoAction(tool, getClient) {
  if (tool.effect !== 'read') throw new Error(`${tool.name} is not a read tool`);
  return async (payload) => {
    const props = Object.keys(tool.schema.properties);
    const args = Object.fromEntries(props.filter((k) => payload?.[k] != null && payload[k] !== '').map((k) => [k, k === 'limit' ? Number(payload[k]) : payload[k]]));
    const checked = checkArgs(defined.get(tool.name), args); // same schema and patterns as the agent runtime
    if (!checked.ok) return { error: checked.error };
    try {
      return await tool.run(checked.value ?? args, ctxFor(getClient()));
    } catch (e) {
      return { error: e.message };
    }
  };
}

export const ROVO_TOOLS = [tools.getWorkItem, tools.listGuardrails, tools.searchDecisions, tools.getDecisionPage];
