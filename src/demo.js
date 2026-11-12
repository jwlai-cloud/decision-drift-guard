// "Load demo data" (shared ADR 0003). Runs as the current user, in three short steps
// so each stays well under the 25 s resolver limit. Safe to run twice.
import { asUser, route, jira, confluence, getPage, createPage } from './atlassian.js';
import { saveGuardrail } from './store.js';
import { storageToText, containsVerbatim } from './lib/text.js';

const SPACE_KEY = 'DDGDEMO';
const PROJECT_KEY = 'DDGD';
const PAGE_TITLE = 'ADR-012: Use Postgres for new services (demo data)';

const PAGE_BODY = `
<p><em>Demo data created by Decision Drift Guard. Safe to delete.</em></p>
<h2>Status</h2>
<p>Accepted, March 2026.</p>
<h2>Context</h2>
<p>Teams have started three different databases in the last year. On-call engineers cannot support all of them, and two incidents were made worse by a datastore nobody on call knew.</p>
<h2>Options considered</h2>
<ul>
<li>Postgres everywhere</li>
<li>MongoDB for document-shaped data, Postgres for the rest</li>
<li>Let each team choose</li>
</ul>
<h2>Decision</h2>
<p>All new services must use Postgres as their primary datastore. MongoDB and other document databases must not be added to new or existing services.</p>
<p>Every new service must publish its API through the shared API gateway. Services must not expose public endpoints directly.</p>
<h2>Consequences</h2>
<p>Document-shaped data goes into Postgres JSONB columns. A team that needs something else writes an exception request first.</p>
`.trim();

const GUARDRAILS = [
  {
    id: 'demo-postgres',
    text: 'Use Postgres for new services; no MongoDB or other document databases',
    quote: 'All new services must use Postgres as their primary datastore. MongoDB and other document databases must not be added to new or existing services.',
  },
  {
    id: 'demo-api-gateway',
    text: 'Publish APIs through the shared API gateway; no direct public endpoints',
    quote: 'Every new service must publish its API through the shared API gateway. Services must not expose public endpoints directly.',
  },
];

const adf = (...paragraphs) => ({
  type: 'doc',
  version: 1,
  content: paragraphs.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
});

// Step 1: a space (or the first one we can use) and the decision page.
export async function demoPage() {
  const user = asUser();
  let space = (await confluence(user, route`/wiki/api/v2/spaces?keys=${SPACE_KEY}`)).results?.[0];
  if (!space) {
    try {
      space = await confluence(user, route`/wiki/api/v2/spaces`, { body: { key: SPACE_KEY, name: 'Decision Drift Guard demo' } });
    } catch (e) {
      console.warn(`could not create demo space, using an existing one: ${e.message}`);
      space = (await confluence(user, route`/wiki/api/v2/spaces?type=global&limit=1`)).results?.[0];
      if (!space) throw new Error('No Confluence space found. Create any space, then load demo data again.');
    }
  }
  const existing = (await confluence(user, route`/wiki/api/v2/pages?space-id=${space.id}&title=${PAGE_TITLE}`)).results?.[0];
  const pageId = existing ? String(existing.id) : (await createPage(user, { spaceId: space.id, title: PAGE_TITLE, storage: PAGE_BODY })).id;
  const page = await getPage(user, pageId);
  return { pageId: page.id, pageTitle: page.title, pageUrl: page.url, siteUrl: page.siteUrl };
}

// Step 2: a Jira project and the confirmed guardrails scoped to it.
export async function demoProject({ pageId, accountId }) {
  const user = asUser();
  try {
    await jira(user, route`/rest/api/3/project/${PROJECT_KEY}`);
  } catch (e) {
    if (e.status !== 404) throw e;
    await jira(user, route`/rest/api/3/project`, {
      body: {
        key: PROJECT_KEY,
        name: 'Drift Guard Demo',
        projectTypeKey: 'software',
        projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic',
        leadAccountId: accountId,
      },
    });
  }
  const page = await getPage(user, pageId);
  const pageText = storageToText(page.storage);
  for (const g of GUARDRAILS) {
    // Same rule as real guardrails: the quote must be on the page.
    if (!containsVerbatim(pageText, g.quote)) throw new Error(`Demo quote not found on page ${page.id}. Delete the page and load again.`);
    // Fixed IDs and status 'active': loading again brings a retired demo guardrail back.
    await saveGuardrail({ ...g, status: 'active', pageId: page.id, pageTitle: page.title, pageUrl: page.url, projectKey: PROJECT_KEY }, g.id);
  }
  return { projectKey: PROJECT_KEY, guardrails: GUARDRAILS.length };
}

// Step 3: one work item that conflicts. It is checked for real, not seeded with a result.
export async function demoIssue({ siteUrl }) {
  const issue = await jira(asUser(), route`/rest/api/3/issue`, {
    body: {
      fields: {
        project: { key: PROJECT_KEY },
        issuetype: { name: 'Task' },
        summary: 'Add MongoDB as the session store for the checkout service',
        description: adf(
          'Checkout sessions are document-shaped, so we will stand up a MongoDB cluster and store sessions there.',
          'Demo data created by Decision Drift Guard.',
        ),
      },
    },
  });
  // No check is started here: this code runs on the Confluence side, whose storage the Jira
  // side cannot read. The issue-created trigger and the issue panel do the check.
  return { issueKey: issue.key, issueUrl: `${siteUrl}/browse/${issue.key}` };
}
