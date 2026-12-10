// "Load demo data" (shared ADR 0003). Runs as the current user, in three short steps
// so each stays well under the 25 s resolver limit. Safe to run twice.
import { asUser, route, jira, confluence, getPage, createPage, logError } from './atlassian.js';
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
<p>This decision replaces ADR-007, which kept catalogue data in MongoDB.</p>
`.trim();

// Two more decisions, so the agent and Rovo can show both checks: a superseded decision is never
// a conflict, and a current decision with no confirmed guardrail still is.
export const EXTRA_PAGES = [
  {
    title: 'ADR-007: Use MongoDB for catalogue data (demo data)',
    labels: ['adr', 'superseded'],
    storage: `<p><em>Demo data created by Decision Drift Guard. Safe to delete.</em></p>
<h2>Status</h2><p>Superseded by ADR-012 in March 2026.</p>
<h2>Decision</h2><p>Catalogue data is stored in MongoDB.</p>`,
  },
  {
    title: 'ADR-015: Scheduled jobs run on the shared job queue (demo data)',
    labels: ['adr'],
    storage: `<p><em>Demo data created by Decision Drift Guard. Safe to delete.</em></p>
<h2>Status</h2><p>Accepted, April 2026.</p>
<h2>Decision</h2><p>Scheduled and background jobs run on the shared job queue. Cron jobs must not be added to application servers.</p>`,
  },
];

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

// A page by title in the space, created once. Labels are added every time (adding one twice is a no-op).
// A label that can't be added (no edit rights, or a site that hasn't accepted the label scope yet)
// doesn't stop the load: the page still works, and the warning says what is missing.
export async function ensurePage(user, spaceId, { title, storage, labels }, warnings = []) {
  const existing = (await confluence(user, route`/wiki/api/v2/pages?space-id=${spaceId}&title=${title}`)).results?.[0];
  let id = existing && String(existing.id);
  if (!id) {
    try {
      id = (await createPage(user, { spaceId, title, storage })).id;
    } catch (e) {
      // Usually a page with this title is in the trash: the v2 lookup above only sees current pages.
      throw new Error(`Could not create "${title}" (${e.status ?? e.message}). If a page with that title is in the space's trash, restore or purge it, then load demo data again.`);
    }
  }
  try {
    await confluence(user, route`/wiki/rest/api/content/${id}/label`, { body: labels.map((name) => ({ prefix: 'global', name })) });
  } catch (e) {
    warnings.push(`Could not label "${title}" as ${labels.join(', ')} (${e.status ?? 'error'}). ${labels.includes('superseded') ? 'Until it has the superseded label, the agent treats it as current.' : ''}`.trim());
  }
  return id;
}

// Step 1: a space (or the first one we can use) and the decision pages.
export async function demoPage() {
  const user = asUser();
  let space = (await confluence(user, route`/wiki/api/v2/spaces?keys=${SPACE_KEY}`)).results?.[0];
  if (!space) {
    try {
      space = await confluence(user, route`/wiki/api/v2/spaces`, { body: { key: SPACE_KEY, name: 'Decision Drift Guard demo' } });
    } catch (e) {
      console.warn(`could not create demo space, using an existing one: ${logError(e)}`);
      space = (await confluence(user, route`/wiki/api/v2/spaces?type=global&limit=1`)).results?.[0];
      if (!space) throw new Error('No Confluence space found. Create any space, then load demo data again.');
    }
  }
  const warnings = [];
  const pageId = await ensurePage(user, space.id, { title: PAGE_TITLE, storage: PAGE_BODY, labels: ['adr'] }, warnings);
  for (const extra of EXTRA_PAGES) await ensurePage(user, space.id, extra, warnings);
  const page = await getPage(user, pageId);
  return { pageId: page.id, pageTitle: page.title, pageUrl: page.url, siteUrl: page.siteUrl, warnings };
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

// Step 3: three work items, one per check, created once each (matched by summary). On an empty
// project they are DDGD-1, DDGD-2 and DDGD-3, which the Rovo conversation starters name.
// ponytail: Jira's search index can lag a few seconds after a create, so a double click right
// after a load may create a duplicate. Harmless for a demo.
export const DEMO_ISSUES = [
  {
    summary: 'Add MongoDB as the session store for the checkout service',
    text: 'Checkout sessions are document-shaped, so we will stand up a MongoDB cluster and store sessions there.',
    shows: 'conflicts with a confirmed guardrail (ADR-012)',
  },
  {
    summary: 'Add a nightly cron job on the checkout server to clear expired carts',
    text: 'A crontab entry on each checkout server will delete carts older than 7 days every night.',
    shows: 'conflicts with a current decision that has no guardrail yet (ADR-015)',
  },
  {
    summary: 'Move catalogue data from MongoDB to Postgres',
    text: 'Migrate the catalogue collections into Postgres tables.',
    shows: 'goes against ADR-007, which is superseded, so no conflict',
  },
];

export async function demoIssue({ siteUrl }) {
  const user = asUser();
  const items = [];
  // No check is started here: this code runs on the Confluence side, whose storage the Jira
  // side cannot read. The issue-created trigger and the issue panel do the check.
  for (const d of DEMO_ISSUES) {
    const jql = `project = "${PROJECT_KEY}" AND summary ~ "${d.summary.replace(/["\\]/g, '')}" ORDER BY created ASC`;
    const found = (await jira(user, route`/rest/api/3/search/jql?jql=${jql}&maxResults=5&fields=summary`)).issues?.find((i) => i.fields?.summary === d.summary);
    const key = found?.key ?? (await jira(user, route`/rest/api/3/issue`, {
      body: { fields: { project: { key: PROJECT_KEY }, issuetype: { name: 'Task' }, summary: d.summary, description: adf(d.text, 'Demo data created by Decision Drift Guard.') } },
    })).key;
    items.push({ key, url: `${siteUrl}/browse/${key}`, summary: d.summary, shows: d.shows });
  }
  return { issueKey: items[0].key, issueUrl: items[0].url, items };
}
