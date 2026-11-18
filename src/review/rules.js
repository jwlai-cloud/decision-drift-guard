// #5: when a decision page changes, code decides first (ADR 0011). A guardrail whose quote is
// still on the page word for word is unchanged and needs nothing. Only the others are marked
// "needs review" and handed to the review agent.
import { containsVerbatim } from '../lib/text.js';

export function guardrailsToReview(guardrails, pageText) {
  return guardrails.filter((g) => g.status === 'active' && !containsVerbatim(pageText, g.quote ?? ''));
}

// The quote is back on the page (e.g. an edit was undone): the flag can go, no model needed.
export function guardrailsBackOnPage(guardrails, pageText) {
  return guardrails.filter((g) => g.status === 'active' && g.needsReview && containsVerbatim(pageText, g.quote ?? ''));
}

export const reviewGoal = (pageId, ids) =>
  `Decision page ${pageId} was edited. The quotes of these guardrails are no longer on the page word for word: ${ids.join(', ')}. For each one, read the page and the guardrail, then propose keep, edit or retire.`;

export const OPEN_RUN = ['queued', 'running', 'awaiting_approval'];
