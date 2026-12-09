// Permission checks made with the person's own session (asUser), before the app writes with its
// own rights. Each takes the client so tests can pass a fake one.
import { route, jira, confluence } from './atlassian.js';

const ops = (p) => (Array.isArray(p.operations?.results) ? p.operations.results : Array.isArray(p.operations) ? p.operations : []);

export async function assertCanEditPage(client, pageId, what = 'change its guardrails') {
  const p = await confluence(client, route`/wiki/api/v2/pages/${pageId}?include-operations=true`);
  if (!ops(p).some((o) => o.operation === 'update' && (o.targetType ?? 'page') === 'page')) throw new Error(`You need permission to edit this page to ${what}.`);
}

// Guardrails comment on a project's work items, so the person must be able to edit work there.
export async function assertCanEditProject(client, projectKey) {
  const res = await jira(client, route`/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=EDIT_ISSUES`);
  if (!res.permissions?.EDIT_ISSUES?.havePermission) throw new Error(`You need permission to edit work items in project ${projectKey} to add guardrails there.`);
}

export async function assertCanEditIssue(client, issueId, what = 'use the agent on it') {
  const res = await jira(client, route`/rest/api/3/mypermissions?issueId=${issueId}&permissions=EDIT_ISSUES`);
  if (!res.permissions?.EDIT_ISSUES?.havePermission) throw new Error(`You need permission to edit this work item to ${what}.`);
}
