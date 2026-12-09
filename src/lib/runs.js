// #53: an agent run nobody finishes must not block a work item forever. Like the review flow,
// an open run older than a day may be cancelled by the next person who starts one.
export const OPEN = ['queued', 'running', 'awaiting_approval'];
export const ABANDONED_MS = 24 * 60 * 60 * 1000;
// Real Atlassian account IDs never start with "app:", and resolvers only use context.accountId,
// so no person or client can act as this ID. It shows in the old run's timeline as who cancelled it.
export const STALE_CANCELLER = 'app:no activity for a day';

export const isOpen = (run) => OPEN.includes(run?.status);
// Measured from the run's last step (updatedAt), so a run someone is still moving is never abandoned.
export const isAbandoned = (run, now = Date.now()) => isOpen(run) && now - Date.parse(run.updatedAt ?? run.createdAt) > ABANDONED_MS;

// The agent's canApprove: the starter decides; the app may only cancel an abandoned run.
export const mayDecide = ({ run, action, accountId }, now = Date.now()) =>
  accountId === run.startedBy || (action === 'cancel' && accountId === STALE_CANCELLER && isAbandoned(run, now));
