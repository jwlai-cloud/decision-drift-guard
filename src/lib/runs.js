// #53: an agent run nobody finishes must not block a work item forever. Like the review flow,
// an open run older than a day may be cancelled by the next person who starts one.
export const OPEN = ['queued', 'running', 'awaiting_approval'];
export const ABANDONED_MS = 24 * 60 * 60 * 1000;
export const STALE_CANCELLER = 'app:abandoned-run'; // never a real account ID (those have no colon prefix "app:")

export const isOpen = (run) => OPEN.includes(run?.status);
export const isAbandoned = (run, now = Date.now()) => isOpen(run) && now - Date.parse(run.createdAt) > ABANDONED_MS;

// The agent's canApprove: the starter decides; the app may only cancel an abandoned run.
export const mayDecide = ({ run, action, accountId }, now = Date.now()) =>
  accountId === run.startedBy || (action === 'cancel' && accountId === STALE_CANCELLER && isAbandoned(run, now));
