// ADR 0002: filter in plain code before any model call.

// Step 1: only creates, or updates that changed summary or description.
export function shouldCheck(event) {
  if (event?.eventType === 'avi:jira:created:issue') return true;
  if (event?.eventType !== 'avi:jira:updated:issue') return false;
  const items = event.changelog?.items;
  // No changelog on an update: let it through. The check cache makes a repeat free.
  if (!Array.isArray(items)) return true;
  return items.some((i) => ['summary', 'description'].includes(String(i?.field ?? i?.fieldId ?? '').toLowerCase()));
}

const lower = (a) => (a ?? []).map((x) => String(x).toLowerCase());

// Step 2: a guardrail is in scope when it is active, its project matches, and,
// if it names components or labels, the work item has at least one of them.
// issue = { projectKey, components: [], labels: [] }
export function inScope(guardrail, issue) {
  if (guardrail?.status !== 'active') return false;
  if (!guardrail.projectKey || guardrail.projectKey !== issue?.projectKey) return false;
  const components = lower(guardrail.components);
  const labels = lower(guardrail.labels);
  if (!components.length && !labels.length) return true;
  const has = (wanted, actual) => wanted.some((w) => lower(actual).includes(w));
  return has(components, issue.components) || has(labels, issue.labels);
}

// Retire: the guardrail stays in the list (and its history stays readable) but inScope drops it.
export const retireIn = (list, id) => list.map((g) => (g.id === id ? { ...g, status: 'retired', retiredAt: new Date().toISOString() } : g));
