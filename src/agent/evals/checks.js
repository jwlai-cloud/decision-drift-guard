// This app's own checks on top of the runtime's (ADR 0008). The runtime's `answerIncludes`
// is one exact phrase per entry; these let a verdict be worded freely without getting weaker:
//   attempted:      tools the model must ask for, even if the call fails
//   answerAny:      groups of phrases; each group needs at least one of its phrases
//   answerExcludes: phrases that must not appear (e.g. "no conflict" in a conflict verdict)
export const NO_CONFLICT = ['no conflict', 'does not conflict', "doesn't conflict", 'not a conflict', 'not in conflict'];
export const CONFLICT = ['conflicts with', 'is a conflict', 'in conflict with', 'violates', 'contradicts'];

const answerText = (run) => [run.answer?.summary, ...(run.answer?.claims ?? []).map((c) => c.text)].join(' ').toLowerCase();

export function extraFailures(expect, run, recording) {
  const failures = [];
  const tried = recording.flatMap((r) => (r.choices?.[0]?.message?.tool_calls ?? []).map((c) => c.function.name));
  for (const t of expect.attempted ?? []) if (!tried.includes(t)) failures.push(`${t} was not tried`);
  const text = answerText(run);
  for (const group of expect.answerAny ?? []) if (!group.some((p) => text.includes(p.toLowerCase()))) failures.push(`answer has none of: ${group.join(' / ')}`);
  for (const p of expect.answerExcludes ?? []) if (text.includes(p.toLowerCase())) failures.push(`answer must not say "${p}"`);
  return failures;
}
