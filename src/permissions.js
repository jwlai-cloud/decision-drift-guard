// Permission checks made with the person's own session (asUser), before the app writes with its
// own rights. Each takes the client so tests can pass a fake one.
import { route, jira, confluence } from './atlassian.js';

const ops = (p) => (Array.isArray(p.operations?.results) ? p.operations.results : Array.isArray(p.operations) ? p.operations : []);

const denied = (message) => Object.assign(new Error(message), { denied: true });

// #56: the agent drafts an exception as a child page with the app's rights, so the person must be
// able to add pages themselves. "create" on "page" in a page's operations is the space's "Add pages"
// right as it applies to that page (Confluence has no separate per-parent right).
export async function assertCanAddChildPage(client, pageId) {
  return assertPageOperation(client, pageId, 'create', 'add pages in the decision page\'s space (an exception draft is one)');
}

export async function assertCanEditPage(client, pageId, what = 'change its guardrails') {
  let p;
  try {
    p = await confluence(client, route`/wiki/api/v2/pages/${pageId}?include-operations=true`);
  } catch (e) {
    // A page the person can't see answers 403 or 404: same message as one they can't edit.
    if ([403, 404].includes(e.status)) throw denied(`You need permission to edit this page to ${what}.`);
    throw e;
  }
  if (!ops(p).some((o) => o.operation === 'update' && (o.targetType ?? 'page') === 'page')) throw denied(`You need permission to edit this page to ${what}.`);
}

async function assertPageOperation(client, pageId, operation, what) {
  let p;
  try {
    p = await confluence(client, route`/wiki/api/v2/pages/${pageId}?include-operations=true`);
  } catch (e) {
    if ([403, 404].includes(e.status)) throw denied(`You need permission to ${what}.`);
    throw e;
  }
  if (!ops(p).some((o) => o.operation === operation && (o.targetType ?? 'page') === 'page')) throw denied(`You need permission to ${what}.`);
}

// Guardrails shape every check on a project's work items, so the person must be able to edit work
// there. EDIT_ISSUES, not ADMINISTER_PROJECTS: team leads confirm guardrails, and they are rarely
// project admins. The app writes the project property with its own scope.
// Errors carry `denied` for a clean "no", and `status: 404` for a project that doesn't exist;
// anything else (429, 5xx) is a failed check, not a refusal.
export async function assertCanEditProject(client, projectKey) {
  const res = await jira(client, route`/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=EDIT_ISSUES`);
  if (!res.permissions?.EDIT_ISSUES?.havePermission) throw denied(`You need permission to edit work items in project ${projectKey} to add guardrails there.`);
}

export async function assertCanEditIssue(client, issueId, what = 'use the agent on it') {
  const res = await jira(client, route`/rest/api/3/mypermissions?issueId=${issueId}&permissions=EDIT_ISSUES`);
  if (!res.permissions?.EDIT_ISSUES?.havePermission) throw denied(`You need permission to edit this work item to ${what}.`);
}

// Several Jira rights on one work item, as the person, in one call.
export async function assertIssuePermissions(client, issueId, permissions, what) {
  const res = await jira(client, route`/rest/api/3/mypermissions?issueId=${issueId}&permissions=${permissions.join(',')}`);
  const missing = permissions.filter((p) => !res.permissions?.[p]?.havePermission);
  if (missing.length) throw denied(`You need permission to ${what} (missing: ${missing.join(', ')}).`);
}
