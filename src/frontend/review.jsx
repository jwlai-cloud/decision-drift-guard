import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Text, Stack, Inline, SectionMessage, Spinner, Heading, Lozenge } from '@forge/react';
import { invoke } from '@forge/bridge';
import { AgentTimeline } from '@codegeist/agent/timeline.jsx';

const OPEN = ['queued', 'running', 'awaiting_approval'];

const App = () => {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => invoke('reviewState').then(setState).catch((e) => setError(e.message ?? String(e)));
  useEffect(() => void load(), []);

  // Poll while the review is open. After an approval the run still says awaiting_approval until its next step.
  const open = OPEN.includes(state?.run?.status);
  useEffect(() => {
    if (!open) return undefined;
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  }, [open]);

  const decide = async (callId, approve) => {
    setBusy(true);
    setError(null);
    try {
      setState(await invoke('reviewDecide', { callId, approve }));
    } catch (e) {
      setError(e.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!state && !error) return <Spinner label="Loading" />;
  const guardrails = state?.guardrails ?? [];
  const toReview = guardrails.filter((g) => g.needsReview && g.status === 'active');

  return (
    <Stack space="space.200">
      <Heading as="h2">Review guardrails</Heading>
      {error && (
        <SectionMessage appearance="error" title="Something went wrong">
          <Text>{error}</Text>
        </SectionMessage>
      )}
      {guardrails.length === 0 && <Text>This page has no guardrails. Use "Create guardrails" to add some.</Text>}
      {guardrails.length > 0 && toReview.length === 0 && (
        <SectionMessage appearance="success" title="Nothing to review">
          <Text>Every guardrail's quote is still on this page word for word.</Text>
        </SectionMessage>
      )}
      {toReview.length > 0 && (
        <SectionMessage appearance="warning" title={`${toReview.length} guardrail${toReview.length === 1 ? '' : 's'} need${toReview.length === 1 ? 's' : ''} review`}>
          <Text>The page changed, and these quotes are no longer on it word for word. They keep flagging work until reviewed.</Text>
          {toReview.map((g) => (
            <Inline key={g.id} space="space.100" alignBlock="center">
              <Lozenge appearance="moved">Needs review</Lozenge>
              <Text>
                {g.text} ({g.projectKey})
              </Text>
            </Inline>
          ))}
        </SectionMessage>
      )}
      {state?.run?.waitingForQueue && <Text>Waiting for the queue. The review starts within about 10 minutes.</Text>}
      {/* Forge returns {} for a null resolver result, so check for rows. */}
      {state?.run?.rows && (
        <AgentTimeline view={state.run} busy={busy} onApprove={(callId) => decide(callId, true)} onReject={(callId) => decide(callId, false)} />
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
