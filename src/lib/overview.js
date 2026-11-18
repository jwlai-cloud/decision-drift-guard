// #6: one view of a project's guardrails, open flags and exceptions. Pure, so it is tested
// under `node --test`; the resolver feeds it the project property and the stored checks.

// guardrails: the project property rows. checks: stored check values (they carry projectKey).
export function projectOverview(projectKey, guardrails, checks) {
  const byId = new Map(guardrails.map((g) => [g.id, g]));
  const mine = checks.filter((c) => c?.projectKey === projectKey);
  const flag = (c) => ({
    issueKey: c.issueKey,
    guardrailId: c.guardrailId,
    guardrail: byId.get(c.guardrailId)?.text ?? '(guardrail no longer exists)',
    reason: c.reason ?? '',
    checkedAt: c.checkedAt,
  });
  const newestFirst = (a, b) => String(b.checkedAt ?? '').localeCompare(String(a.checkedAt ?? ''));
  return {
    projectKey,
    guardrails: guardrails
      .map((g) => ({ id: g.id, text: g.text, pageTitle: g.pageTitle, pageUrl: g.pageUrl, status: g.status, needsReview: Boolean(g.needsReview), rulings: (g.dismissReasons ?? []).length }))
      .sort((a, b) => (a.status === b.status ? String(a.text).localeCompare(String(b.text)) : a.status === 'active' ? -1 : 1)),
    // Open flags: conflicts nobody has answered yet. A requested exception is listed below instead.
    openFlags: mine.filter((c) => c.status === 'conflict' && !c.exception).sort(newestFirst).map(flag),
    exceptions: mine.filter((c) => c.status === 'conflict' && c.exception).sort(newestFirst).map((c) => ({ ...flag(c), title: c.exception.title, url: c.exception.url })),
    notAConflict: mine.filter((c) => c.status === 'dismissed').sort(newestFirst).map((c) => ({ ...flag(c), reason: c.dismissReason ?? '' })),
  };
}
