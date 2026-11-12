// The goal text a run starts with. Built in code from the work item the panel is on,
// never from client input, so a user cannot steer the agent to another work item.
const one = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);

export function agentGoal(mode, issue, guardrail) {
  const item = `${issue.key} (Jira project ${issue.projectKey})`;
  if (mode === 'check') return `Check ${item} against the team's decisions. Say whether it conflicts, and cite the decision and the work item.`;
  if (mode === 'exception') {
    if (!guardrail?.pageId) throw new Error('No conflicting decision to request an exception from.');
    return `${item} conflicts with the decision page ${guardrail.pageId} ("${one(guardrail.pageTitle)}"). Request an exception: draft the superseding decision, assign ${issue.key} to the decision owner and notify them.`;
  }
  throw new Error(`Unknown agent mode: ${mode}`);
}
