// This app's own checks on top of the runtime's (ADR 0008). They read the model's tool calls,
// not the wording of its answer:
//   verdict:        the value the model gave record_verdict (exactly one call, this value)
//   attempted:      tools the model must ask for, even if the call fails
//   answerAny:      groups of phrases; each group needs at least one of its phrases
//   answerExcludes: phrases that must not appear
const argsOf = (c) => {
  const a = c.function.arguments;
  if (typeof a !== 'string') return a ?? {};
  try { return JSON.parse(a); } catch { return {}; }
};

const answerText = (run) => [run.answer?.summary, ...(run.answer?.claims ?? []).map((c) => c.text)].join(' ').toLowerCase();

export function extraFailures(expect, run, recording) {
  const failures = [];
  const calls = recording.flatMap((r) => r.choices?.[0]?.message?.tool_calls ?? []);
  const tried = calls.map((c) => c.function.name);
  for (const t of expect.attempted ?? []) if (!tried.includes(t)) failures.push(`${t} was not tried`);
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
  const text = answerText(run);
  for (const group of expect.answerAny ?? []) if (!group.some((p) => text.includes(p.toLowerCase()))) failures.push(`answer has none of: ${group.join(' / ')}`);
  for (const p of expect.answerExcludes ?? []) if (text.includes(p.toLowerCase())) failures.push(`answer must not say "${p}"`);
  return failures;
}
