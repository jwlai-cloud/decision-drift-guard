// Jira and Confluence REST calls. Product APIs only: no outside fetch (ADR 0003).
import api, { route } from '@forge/api';

export { route };
export const asApp = () => api.asApp();
export const asUser = () => api.asUser();

async function call(client, product, path, options) {
  const res = await client[product](path, {
    method: options?.method ?? (options?.body ? 'POST' : 'GET'),
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    ...(options?.body ? { body: JSON.stringify(options.body) } : {}),
  });
  const text = await res.text();
  if (!res.ok) {
    // Status only: a response body can echo page or work item text, names or account IDs, and this
    // message reaches logs and screens (Marketplace security requirement 6).
    const err = new Error(`${product} ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return text ? JSON.parse(text) : null;
}

// For logs: the HTTP status, or the error's type. Never the message, which may quote site content.
export const logError = (e) => (Number.isInteger(e?.status) ? `HTTP ${e.status}` : (e?.name ?? 'error'));

export const jira = (client, path, options) => call(client, 'requestJira', path, options);
export const confluence = (client, path, options) => call(client, 'requestConfluence', path, options);

// -> { id, key, summary, description (ADF), projectKey, components: [names], labels: [] }
export async function getIssue(client, idOrKey) {
  const i = await jira(client, route`/rest/api/3/issue/${idOrKey}?fields=summary,description,project,labels,components`);
  return {
    id: i.id,
    key: i.key,
    summary: i.fields.summary,
    description: i.fields.description,
    projectKey: i.fields.project?.key,
    components: (i.fields.components ?? []).map((c) => c.name),
    labels: i.fields.labels ?? [],
  };
}

// -> { id, title, spaceId, storage, url, siteUrl }
export async function getPage(client, pageId) {
  const p = await confluence(client, route`/wiki/api/v2/pages/${pageId}?body-format=storage`);
  const base = p._links?.base ?? '';
  return {
    id: String(p.id),
    title: p.title,
    spaceId: p.spaceId,
    storage: p.body?.storage?.value ?? '',
    url: base + (p._links?.webui ?? ''),
    siteUrl: base.replace(/\/wiki$/, ''),
  };
}

// A page's web link, without fetching its body.
export async function pageUrl(client, pageId) {
  const p = await confluence(client, route`/wiki/api/v2/pages/${pageId}`);
  return (p._links?.base ?? '') + (p._links?.webui ?? '');
}

// -> { id, url, editUrl }
export async function createPage(client, { spaceId, parentId, title, storage, draft = false }) {
  const p = await confluence(client, route`/wiki/api/v2/pages`, {
    body: {
      spaceId,
      status: draft ? 'draft' : 'current',
      title,
      ...(parentId ? { parentId } : {}),
      body: { representation: 'storage', value: storage },
    },
  });
  const base = p._links?.base ?? '';
  return { id: String(p.id), url: base + (p._links?.webui ?? ''), editUrl: base + (p._links?.editui ?? p._links?.webui ?? '') };
}

// Guardrails live in a Jira project property, not only in Forge storage.
// Forge storage is split per Atlassian app: what the Confluence side writes, the Jira
// side cannot read (ADR 0005). A project property is reachable from both through REST.
// ponytail: one property holds all of a project's guardrails. Jira caps a property
// value at 32,768 characters (about 40 guardrails). Split by page if a project outgrows it.
const PROPERTY = 'ddg-guardrails';

export async function readProjectGuardrails(client, projectKey) {
  try {
    const p = await jira(client, route`/rest/api/3/project/${projectKey}/properties/${PROPERTY}`);
    return Array.isArray(p?.value?.guardrails) ? p.value.guardrails : [];
  } catch (e) {
    if (e.status === 404) return [];
    throw e;
  }
}

export const writeProjectGuardrails = (client, projectKey, guardrails) =>
  jira(client, route`/rest/api/3/project/${projectKey}/properties/${PROPERTY}`, { method: 'PUT', body: { guardrails } });

// Comment on a work item as the app. `parts` is a list of paragraphs; each paragraph is a
// list of strings or { text, href } links.
export function addComment(client, issueId, parts) {
  const body = {
    type: 'doc',
    version: 1,
    content: parts.map((p) => ({
      type: 'paragraph',
      content: p.map((x) =>
        typeof x === 'string' ? { type: 'text', text: x } : { type: 'text', text: x.text, marks: [{ type: 'link', attrs: { href: x.href } }] },
      ),
    })),
  };
  return jira(client, route`/rest/api/3/issue/${issueId}/comment`, { body: { body } });
}
