// This app's own checks on top of the runtime's (ADR 0008). They read the model's tool calls,
// not the wording of its answer:
//   verdict:        the value the model gave record_verdict (exactly one call, this value)
//   attempted:      tools the model must ask for, even if the call fails
//   answerAny:      groups of phrases; each group needs at least one of its phrases
//   answerExcludes: phrases that must not appear
const answerText = (run) => [run.answer?.summary, ...(run.answer?.claims ?? []).map((c) => c.text)].join(' ').toLowerCase();

export function extraFailures(expect, run, recording) {
  const failures = [];
  const calls = recording.flatMap((r) => r.choices?.[0]?.message?.tool_calls ?? []);
  const tried = calls.map((c) => c.function.name);
  for (const t of expect.attempted ?? []) if (!tried.includes(t)) failures.push(`${t} was not tried`);
  if (expect.verdict) {
    const verdicts = calls.filter((c) => c.function.name === 'record_verdict').map((c) => c.function.arguments?.verdict);
    if (verdicts.length !== 1 || verdicts[0] !== expect.verdict) failures.push(`verdict ${verdicts.join(', ') || 'none'}, expected ${expect.verdict}`);
  }
  const text = answerText(run);
  for (const group of expect.answerAny ?? []) if (!group.some((p) => text.includes(p.toLowerCase()))) failures.push(`answer has none of: ${group.join(' / ')}`);
  for (const p of expect.answerExcludes ?? []) if (text.includes(p.toLowerCase())) failures.push(`answer must not say "${p}"`);
  return failures;
}
