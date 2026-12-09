// #55: the Decision agent's verdict, kept per work item so the panel and the overview show it.
// It holds only while the work item and its guardrails are unchanged (same state hash).

export function verdictRecord(v, input, { issueId, issueKey, projectKey, hash }, at = new Date().toISOString()) {
  if (!input?.issueKey || input.rovo) return null; // panel runs only; Rovo chats are the person's own
  if (!['conflict', 'no_conflict', 'could_not_check'].includes(v?.verdict)) return null;
  // A page outside the run's allowlist is never stored: the panel would link it to everyone.
  const allowed = Array.isArray(input.allowedPages) && v.decisionPageId && input.allowedPages.includes(String(v.decisionPageId));
  return { verdict: v.verdict, decisionPageId: allowed ? String(v.decisionPageId) : null, reason: String(v.reason ?? '').slice(0, 300), issueId: String(issueId), issueKey, projectKey, hash, at };
}

// The verdict to show for the work item's current state, or null when there is none or it's stale.
export const currentVerdict = (v, stateHash) => (v && v.hash === stateHash ? v : null);

// Overview: conflicts the agent found on work the viewer can see and that is still open, newest first.
export const agentConflicts = (verdicts, projectKey, visible) =>
  verdicts
    .filter((v) => v?.verdict === 'conflict' && v.projectKey === projectKey && visible.has(v.issueKey) && !visible.get(v.issueKey).done)
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
    .map((v) => ({ issueKey: v.issueKey, reason: v.reason, decisionPageId: v.decisionPageId, at: v.at }));
