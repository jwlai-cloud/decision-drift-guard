// This app's own checks on top of the runtime's (ADR 0008). They read the model's tool calls,
// not the wording of its answer:
//   verdict:        the value the model gave record_verdict (exactly one call, this value)
//   attempted:      tools the model must ask for, in any order, even if the call fails. An entry is a
//                   tool name, or [name, args] when some arguments must match (e.g. a page ID)
//   answerAny:      groups of phrases; each group needs at least one of its phrases
//   answerExcludes: phrases that must not appear
//   citesRejected:  tools a person rejected; a kept claim must cite that call's decision token
//                   (from the runtime's answer.actions), so the answer says the step was not done
const argsOf = (c) => {
  const a = c.function.arguments;
  if (typeof a !== 'string') return a ?? {};
  try { return JSON.parse(a); } catch { return {}; }
};

const NEGATION = /\b(not|no|never|rejected|declined|skipped|stopped)\b|n't\b/i;

// Like the runtime: claims about a failed read are not evidence, so their text doesn't count here.
const answerText = (run) => [run.answer?.summary, ...(run.answer?.claims ?? []).filter((c) => !c.failed).map((c) => c.text)].join(' ').toLowerCase();

export function extraFailures(expect, run, recording) {
  const failures = [];
  const calls = recording.flatMap((r) => r.choices?.[0]?.message?.tool_calls ?? []);
  for (const t of expect.attempted ?? []) {
    const [name, want = {}] = Array.isArray(t) ? t : [t];
    const hit = calls.some((c) => c.function.name === name && Object.entries(want).every(([k, v]) => String(argsOf(c)[k]) === String(v)));
    if (!hit) failures.push(`${name}${Array.isArray(t) ? ` ${JSON.stringify(want)}` : ''} was not tried`);
  }
  if (expect.verdict) {
    // A live model may send arguments as a JSON string. Calls with no valid verdict (e.g. a
    // rejected schema) don't count; the last valid one is the verdict.
    const VERDICTS = ['conflict', 'no_conflict', 'could_not_check'];
    const verdicts = calls
      .filter((c) => c.function.name === 'record_verdict')
      .map((c) => argsOf(c).verdict)
      .filter((v) => VERDICTS.includes(v));
    if (new Set(verdicts).size > 1) failures.push(`changing verdicts: ${verdicts.join(', ')}`);
    else if (verdicts.at(-1) !== expect.verdict) failures.push(`verdict ${verdicts.at(-1) ?? 'none'}, expected ${expect.verdict}`);
  }
  const claims = run.answer?.claims ?? [];
  for (const tool of expect.citesRejected ?? []) {
    const rejected = (run.answer?.actions ?? []).filter((a) => a.tool === tool && a.decision === 'rejected' && a.cite);
    if (!rejected.length) {
      failures.push(`${tool} was never rejected in this run, so nothing to cite`);
      continue;
    }
    // The claim that cites the rejection must say the step didn't happen (any wording of a negation).
    const says = (c) => rejected.some((a) => (c.cites ?? []).includes(a.cite)) && NEGATION.test(c.text ?? '');
    if (!claims.some(says)) failures.push(`no claim cites the rejected ${tool} (${rejected.map((a) => a.cite).join(', ')}) and says it was not done`);
  }
  const text = answerText(run);
  for (const group of expect.answerAny ?? []) if (!group.some((p) => text.includes(p.toLowerCase()))) failures.push(`answer has none of: ${group.join(' / ')}`);
  for (const p of expect.answerExcludes ?? []) if (text.includes(p.toLowerCase())) failures.push(`answer must not say "${p}"`);
  return failures;
}

// For liveEvalHandlers (hub #38): the same checks on every live result as in `npm test`.
export const liveChecks = (scenario) => ({ failures: (r) => extraFailures(scenario.expect, r.run, r.recording) });
