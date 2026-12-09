// #20: an exception request the agent drafted is stored under its own key (exception:<issueId>),
// not inside the check, so a recheck can never overwrite it or be overwritten by it. It belongs
// to the guardrail it answers: it shows only while the work item still conflicts with that one.

export function withException(check, ex) {
  if (!check || check.exception) return check; // older checks carried it inline
  if (check.status !== 'conflict' || !ex || ex.guardrailId !== check.guardrailId) return check;
  return { ...check, exception: { pageId: ex.pageId, url: ex.url, title: ex.title } };
}

// Only an exception run carries the conflicting guardrail in its input; a check run records nothing.
export function exceptionRecord(input, draft) {
  if (!input?.guardrailId || !draft?.pageId) return null;
  return { issueKey: draft.issueKey, guardrailId: input.guardrailId, pageId: String(draft.pageId), url: draft.url ?? null, title: draft.title ?? '', at: new Date().toISOString() };
}
