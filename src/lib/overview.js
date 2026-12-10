// #6: one view of a project's guardrails, open flags and exceptions. Pure, so it is tested
// under `node --test`; the resolver feeds it the project property and the stored checks.

// guardrails: the project property rows. checks: stored check values (they carry projectKey).
// visible: Map issueKey -> { done }, from a Jira search run as the viewer. Work items the viewer
// can't see are left out, and so are deleted ones (no search hit).
// openable: page IDs the viewer can open. The model's reason is left out for other pages (#74).
// superseded: page IDs labelled superseded. Their flags are not open flags (#75).
export function projectOverview(projectKey, guardrails, checks, visible, { truncated = false, openable, superseded = new Set() } = {}) {
  const byId = new Map(guardrails.map((g) => [g.id, g]));
  const mine = checks.filter((c) => c?.projectKey === projectKey && visible.has(c.issueKey));
  const live = (c) => byId.get(c.guardrailId)?.status === 'active' && !superseded.has(String(byId.get(c.guardrailId)?.pageId)) && !visible.get(c.issueKey).done;
  const flag = (c) => ({
    issueKey: c.issueKey,
    guardrailId: c.guardrailId,
    guardrail: byId.get(c.guardrailId)?.text ?? '(guardrail no longer exists)',
    reason: !openable || openable.has(String(byId.get(c.guardrailId)?.pageId)) ? (c.reason ?? '') : '',
    checkedAt: c.checkedAt,
  });
  const newestFirst = (a, b) => String(b.checkedAt ?? '').localeCompare(String(a.checkedAt ?? ''));
  return {
    projectKey,
    guardrails: guardrails
      // No page titles: a viewer may not have access to the decision page. Confluence checks the link.
      .map((g) => ({ id: g.id, text: g.text, pageUrl: g.pageUrl, status: g.status, needsReview: Boolean(g.needsReview), rulings: (g.dismissReasons ?? []).length }))
      .sort((a, b) => (a.status === b.status ? String(a.text).localeCompare(String(b.text)) : a.status === 'active' ? -1 : 1)),
    // Open flags: unanswered conflicts on open work, against a guardrail that is still active.
    openFlags: mine.filter((c) => c.status === 'conflict' && !c.exception && live(c)).sort(newestFirst).map(flag),
    exceptions: mine.filter((c) => c.status === 'conflict' && c.exception).sort(newestFirst).map((c) => ({ ...flag(c), url: c.exception.url ?? null })),
    truncated,
    notAConflict: mine.filter((c) => c.status === 'dismissed').sort(newestFirst).map((c) => ({ ...flag(c), reason: c.dismissReason ?? '' })),
  };
}
