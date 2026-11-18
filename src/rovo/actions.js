// #7, #19: Rovo actions for "check against decisions". They reuse the Decision agent's read tools,
// so Rovo chat and the background agent see the same data. Rovo has no approval gate, so only
// read tools are exposed (shared ADR 0008). Each call acts as the person chatting (asUser), so
// Jira and Confluence enforce their access. Guardrails (a Jira property) are filtered to pages the
// person can open (ADR 0012).
import { route } from '@forge/api';
import { defineTools, checkArgs } from '@codegeist/agent';
import * as tools from '../agent/tools.js';
import { confluence, readProjectGuardrails } from '../atlassian.js';

const defined = defineTools(Object.values(tools));

// The citation token is the item's own ID (work item key, page ID, guardrail ID), so Rovo can show it.
const ctxFor = (client, input) => ({ runId: 'rovo', callId: 'rovo', input: { rovo: true, ...input }, idempotencyKey: 'rovo', cite: (id) => String(id), asApp: () => client, log() {} });

// Guardrails live in a Jira project property, so Jira alone would show a guardrail's quote to anyone
// who can browse the project. In Rovo, keep only guardrails whose decision page this person can open.
// ponytail: first 30 distinct pages per project; check in batches if a project has more.
async function openablePages(client, projectKey) {
  const ids = [...new Set((await readProjectGuardrails(client, projectKey)).map((g) => String(g.pageId)).filter((id) => /^\d+$/.test(id)))].slice(0, 30);
  const ok = await Promise.all(ids.map((id) => confluence(client, route`/wiki/api/v2/pages/${id}`).then(() => id, () => null)));
  return ok.filter(Boolean);
}

// The model sees this text: a short, status-based message, not the upstream response body.
const errorText = (e) => (e?.status === 404 || e?.status === 403 ? `Not found, or you don't have access (${e.status}).` : e?.status ? `The request failed (${e.status}).` : 'The request failed.');

export function rovoAction(tool, getClient) {
  if (tool.effect !== 'read') throw new Error(`${tool.name} is not a read tool`);
  return async (payload) => {
    const props = tool.schema.properties;
    // Rovo may send IDs as numbers: text fields get text, number fields get numbers. Extra keys are dropped.
    const args = Object.fromEntries(
      Object.keys(props)
        .filter((k) => payload?.[k] != null && payload[k] !== '')
        .map((k) => [k, props[k].type === 'string' ? String(payload[k]) : Number(payload[k])]),
    );
    const checked = checkArgs(defined.get(tool.name), args); // same schema and patterns as the agent runtime
    if (!checked.ok) return { error: checked.error };
    const value = checked.value ?? args;
    try {
      const client = getClient();
      const input = tool === tools.listGuardrails ? { allowedPages: await openablePages(client, value.projectKey) } : {};
      return await tool.run(value, ctxFor(client, input));
    } catch (e) {
      return { error: errorText(e) };
    }
  };
}

export const ROVO_TOOLS = [tools.getWorkItem, tools.listGuardrails, tools.searchDecisions, tools.getDecisionPage];
