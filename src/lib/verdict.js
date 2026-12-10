// #55: the Decision agent's verdict, kept per work item so the panel and the overview show it.
// It holds only while the work item and its guardrails are unchanged since the run started.
// Its reason is the model's own text and may quote a page the run's starter could open, so only
// the starter sees it; everyone else gets a fixed sentence and the page link (Confluence checks it).

const VERDICTS = ['conflict', 'no_conflict', 'could_not_check'];

// input: the run's input (agentStart puts the work item's state hash in it, taken at start).
// prev: the verdict stored before, if any.
export function verdictRecord(v, input, { issueId, issueKey, projectKey, runId }, prev, at = new Date().toISOString()) {
  if (!input?.issueKey || input.rovo || input.guardrailId) return null; // check runs only: not Rovo, not exception runs
  if (!input.stateHash || !VERDICTS.includes(v?.verdict)) return null;
  // Within one run a conflict stands: a later "could not check" or "no conflict" doesn't erase it.
  if (prev?.runId && prev.runId === runId && prev.verdict === 'conflict' && v.verdict !== 'conflict') return null;
  // A page outside the run's allowlist is never stored.
  const allowed = Array.isArray(input.allowedPages) && v.decisionPageId && input.allowedPages.includes(String(v.decisionPageId));
  return {
    verdict: v.verdict,
    decisionPageId: allowed ? String(v.decisionPageId) : null,
    reason: String(v.reason ?? '').slice(0, 300),
    by: input.startedBy ?? null,
    runId: runId ?? null,
    issueId: String(issueId),
    issueKey,
    projectKey,
    hash: input.stateHash,
    at,
  };
}

// What the panel shows for the work item's current state: null when there is none or it's stale;
// the reason only for the person who ran the agent.
export function currentVerdict(v, stateHash, viewer) {
  if (!v || v.hash !== stateHash) return null;
  const { verdict, pageUrl, at } = v;
  return { verdict, pageUrl: pageUrl ?? null, at, reason: viewer && v.by === viewer ? v.reason : null };
}

// Overview: conflicts the agent found on open work the viewer can see, still matching the last
// check of that work item (same state hash), newest first. No reasons: see above.
export const agentConflicts = (verdicts, projectKey, visible, checkHashByKey) =>
  verdicts
    .filter((v) => v?.verdict === 'conflict' && v.projectKey === projectKey && visible.has(v.issueKey) && !visible.get(v.issueKey).done)
    .filter((v) => checkHashByKey.get(v.issueKey) === v.hash)
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
    .map((v) => ({ issueKey: v.issueKey, at: v.at }));

// #74: for a viewer who can't open the decision page. Keeps the rule and the link (Confluence checks
// access when it is opened); drops the quote, the page title and the model's reason, which can restate the decision.
export const hideDecision = (g, check) => ({
  guardrail: { id: g.id, text: g.text, pageUrl: g.pageUrl, status: g.status, hidden: true },
  check: { ...check, reason: '' },
});
