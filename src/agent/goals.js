// The goal text a run starts with. Built in code from the work item the panel is on,
// never from client input, so a user cannot steer the agent to another work item.
export function agentGoal(mode, issue, guardrail) {
  const item = `${issue.key} (Jira project ${issue.projectKey})`;
  if (mode === 'check') return `Check ${item} against the team's decisions. Say whether it conflicts, and cite the decision and the work item.`;
  if (mode === 'exception') {
    if (!guardrail?.pageId) throw new Error('No conflicting decision to request an exception from.');
    // The page title is not in the goal: anyone who can edit the page controls it. The agent reads it with get_decision_page.
    return `${item} conflicts with the decision page ${guardrail.pageId}. Request an exception: write a proposed exception page under the decision, assign ${issue.key} to the decision owner and notify them.`;
  }
  throw new Error(`Unknown agent mode: ${mode}`);
}
