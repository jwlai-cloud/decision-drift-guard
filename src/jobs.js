// The two model-backed jobs. Both run in the async consumer, not in a UI resolver
// (UI resolvers time out at 25 s; the consumer has 300 s).
import { capFromEnv } from './agent/config.js';
import { chat } from '@forge/llm';
import { Queue } from '@forge/events';
import { createLlm, MODELS, hash } from '@codegeist/llm';
import { asApp, getIssue, addComment, logError } from './atlassian.js';
import { kvs, getCheck, setCheck, setJob, guardrailsForProject } from './store.js';
import { issueText } from './lib/text.js';
import { inScope } from './lib/scope.js';
import { supersededPages } from './agent/allowlist.js';
import { EXTRACT_SYSTEM, extractUser, validateProposals, verifyProposals, fallbackProposals } from './lib/extract.js';
import { CHECK_SYSTEM, checkUser, validateCheck, resolveCheck } from './lib/check.js';

// 50 model calls per install per day keeps a runaway loop to a few dollars at most.
// Test knobs (forge variables): DDG_DAILY_CAP=0 forces the cap fallback, DDG_MODEL_DOWN=1 makes every model call fail.
const modelDown = async () => {
  throw new Error('model down (DDG_MODEL_DOWN is set)');
};
const dailyCap = capFromEnv(process.env.DDG_DAILY_CAP);
if (process.env.DDG_MODEL_DOWN === '1' || dailyCap !== 50) console.warn(`DDG test knobs on: DDG_MODEL_DOWN=${process.env.DDG_MODEL_DOWN ?? ''} dailyCap=${dailyCap}`);
const llm = createLlm({ chat: process.env.DDG_MODEL_DOWN === '1' ? modelDown : chat, store: kvs, dailyCap });
const queue = new Queue({ key: 'ddg-jobs' });

export const enqueue = (body, delayInSeconds) => queue.push({ body, ...(delayInSeconds ? { delayInSeconds } : {}) });

// Everything a check depends on. `hash` changes when the text, the guardrails in
// scope or their "not a conflict" rulings change.
export async function issueState(issueId) {
  const issue = await getIssue(asApp(), issueId);
  const text = issueText(issue.summary, issue.description);
  const all = (await guardrailsForProject(issue.projectKey)).filter((g) => inScope(g, issue));
  // #75: a superseded decision no longer binds work, as in the agent. One CQL search per state, as the app.
  // If the search fails, keep every guardrail: a missed flag is worse than a stale one.
  const superseded = new Set(
    await supersededPages(asApp(), all.map((g) => g.pageId)).catch((e) => (console.warn(`superseded check failed: ${logError(e)}`), [])),
  );
  const guardrails = all.filter((g) => !superseded.has(String(g.pageId))).sort((a, b) => a.id.localeCompare(b.id));
  const fingerprint = guardrails.map((g) => `${g.id}:${(g.dismissReasons ?? []).length}`).join(',');
  return { issue, text, guardrails, hash: hash(`${text}|${fingerprint}`) };
}

export async function runCheck(issueId) {
  const { issue, text, guardrails, hash: stateHash } = await issueState(issueId);
  const previous = await getCheck(issue.id);
  if (previous && previous.hash === stateHash && previous.status !== 'pending') return previous; // already checked

  const base = { hash: stateHash, issueKey: issue.key, projectKey: issue.projectKey, checkedAt: new Date().toISOString() };
  if (!guardrails.length) {
    const check = { ...base, status: 'clear', note: 'No guardrails cover this work item.' };
    await setCheck(issue.id, check);
    return check;
  }

  const { value, source, reason } = await llm({
    model: MODELS.default,
    system: CHECK_SYSTEM,
    user: checkUser(text, guardrails),
    validate: validateCheck,
    fallback: () => ({ conflict: false, guardrailId: '', issueQuote: '', reason: '' }),
  });
  const conflict = resolveCheck(value, guardrails, text);
  const check = conflict
    ? { ...base, status: 'conflict', ...conflict, source }
    : {
        ...base,
        status: 'clear',
        source,
        note:
          source === 'fallback'
            ? `Could not check this work item (${reason}). Use "Check again" later.`
            : `Checked against ${guardrails.length} guardrail${guardrails.length === 1 ? '' : 's'}. No conflict.`,
      };
  await setCheck(issue.id, check);
  // Tell people on the work item, once per new flag. The panel is collapsed until someone opens it.
  const before = previous?.status === 'pending' ? previous.prev : previous;
  if (conflict && !(before?.status === 'conflict' && before.guardrailId === conflict.guardrailId)) {
    const g = guardrails.find((x) => x.id === conflict.guardrailId);
    await addComment(asApp(), issue.id, [
      ['Decision Drift Guard: this work item may conflict with a team decision.'],
      ['Guardrail: ', g.text],
      // #74: everyone who can see the work item sees this comment, so no decision quote or page title:
      // Confluence checks access when the link is opened. The panel shows the quote to people who can open the page.
      ...(g.pageUrl ? [[{ text: 'Open the decision', href: g.pageUrl }]] : []),
      ['This work item says: \u201c', conflict.issueQuote, '\u201d'],
      ['Open the Decision Drift Guard panel on this work item to change the work, request an exception or mark it as not a conflict.'],
    ]).catch((e) => console.warn(`could not comment on ${issue.key}: ${logError(e)}`));
  }
  console.log(`check ${issue.key}: ${check.status} (${source}${reason ? `: ${reason}` : ''})`);
  return check;
}

export async function runExtract({ jobId, page, projectKeys }) {
  const { value, source, reason } = await llm({
    model: MODELS.long,
    system: EXTRACT_SYSTEM,
    user: extractUser(page, projectKeys),
    validate: validateProposals,
    fallback: () => fallbackProposals(page.text),
    timeoutMs: 240_000,
  });
  const proposals = verifyProposals(value.guardrails, page.text).map((p) => ({
    ...p,
    projectKey: projectKeys.includes(p.projectKey) ? p.projectKey : '',
  }));
  console.log(`extract page ${page.id}: ${proposals.length}/${value.guardrails.length} kept (${source}${reason ? `: ${reason}` : ''})`);
  await setJob(jobId, { status: 'done', proposals, dropped: value.guardrails.length - proposals.length, source, reason });
}
