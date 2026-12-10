import React, { useEffect, useRef, useState } from 'react';
import ForgeReconciler, { Text, Stack, Inline, Button, Link, SectionMessage, Spinner, TextArea, Heading, Lozenge, Em } from '@forge/react';
import { invoke } from '@forge/bridge';
import { AgentTimeline } from '@codegeist/agent/timeline.jsx';

const App = () => {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const [reason, setReason] = useState('');

  const [agentView, setAgentView] = useState(null);
  const [agentBusy, setAgentBusy] = useState(false);

  const agentCall = async (name, payload) => {
    setAgentBusy(true);
    setError(null);
    try {
      setAgentView(await invoke(name, payload));
      return true;
    } catch (e) {
      setError(e.message ?? String(e));
      return false;
    } finally {
      setAgentBusy(false);
    }
  };

  const run = async (name, payload) => {
    setBusy(true);
    setError(null);
    try {
      setState(await invoke(name, payload));
      return true;
    } catch (e) {
      setError(e.message ?? String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    run('getPanel');
    invoke('agentRun').then(setAgentView).catch(() => {});
  }, []);

  // Poll while the run is not finished. After an approval the run still says
  // "awaiting_approval" until its next step starts, so keep polling then too.
  const agentWorking = ['queued', 'running'].includes(agentView?.status);
  // A cancel is queued, so the run looks open for a few seconds more: say so, don't re-offer it.
  const [cancelling, setCancelling] = useState(false);
  useEffect(() => {
    if (!['queued', 'running', 'awaiting_approval'].includes(agentView?.status)) setCancelling(false);
  }, [agentView?.status]);
  // Someone else's run left open for a day doesn't block: starting a new one cancels it (#53).
  const agentOpen = (agentWorking || agentView?.status === 'awaiting_approval') && !agentView?.replaceable;
  // When a run finishes, read the panel again: a drafted exception shows as "Exception requested".
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !agentOpen) run('getPanel');
    wasOpen.current = agentOpen;
  }, [agentOpen]);
  useEffect(() => {
    if (!agentOpen) return undefined;
    const timer = setInterval(() => invoke('agentRun').then(setAgentView).catch(() => {}), 4000);
    return () => clearInterval(timer);
  }, [agentOpen]);

  // Poll while a check is running.
  const pending = state?.check?.status === 'pending';
  useEffect(() => {
    if (!pending) return undefined;
    const timer = setInterval(() => invoke('getPanel').then(setState).catch(() => {}), 3000);
    return () => clearInterval(timer);
  }, [pending]);

  if (!state && !error) return <Spinner label="Loading" />;
  const { check, guardrail, guardrailsInScope, agentVerdict } = state ?? {};

  return (
    <Stack space="space.150">
      {error && (
        <SectionMessage appearance="error" title="Something went wrong">
          <Text>{error}</Text>
        </SectionMessage>
      )}

      {pending && (
        <Inline space="space.100" alignBlock="center">
          <Spinner label="Checking" />
          <Text>Checking this work item against {guardrailsInScope} guardrail{guardrailsInScope === 1 ? '' : 's'}…</Text>
        </Inline>
      )}

      {check?.status === 'clear' && (
        <SectionMessage
          appearance={check.source === 'fallback' ? 'warning' : 'success'}
          title={check.source === 'fallback' ? 'Not checked yet' : 'No conflict with confirmed guardrails'}
        >
          <Text>{check.note}</Text>
        </SectionMessage>
      )}

      {check?.status === 'dismissed' && (
        <SectionMessage appearance="information" title="Marked as not a conflict">
          <Text>Guardrail: {guardrail?.text}</Text>
          <Text>Reason: {check.dismissReason}</Text>
          <Text>
            <Em>Future checks against this guardrail take this reason into account.</Em>
          </Text>
        </SectionMessage>
      )}

      {check?.status === 'conflict' && (
        <Stack space="space.150">
          <SectionMessage appearance="warning" title={`Conflicts with ${guardrail?.pageTitle ?? 'a team decision'}`}>
            <Text>{guardrail?.hidden ? "You can't open the decision page, so its words are hidden here." : check.reason}</Text>
          </SectionMessage>
          <Stack space="space.050">
            <Heading as="h4">Guardrail</Heading>
            <Text>{guardrail?.text}</Text>
          </Stack>
          <Stack space="space.050">
            <Heading as="h4">The decision says</Heading>
            {!guardrail?.hidden && (
              <Text>
                <Em>“{guardrail?.quote}”</Em>
              </Text>
            )}
            {guardrail?.pageUrl && (
              <Text>
                <Link href={guardrail.pageUrl} openNewTab>
                  {guardrail.pageTitle || 'Open the decision page'}
                </Link>
              </Text>
            )}
          </Stack>
          <Stack space="space.050">
            <Heading as="h4">This work item says</Heading>
            <Text>
              <Em>“{check.issueQuote}”</Em>
            </Text>
          </Stack>

          {check.exception ? (
            <SectionMessage appearance="discovery" title="Exception requested">
              <Text>
                <Link href={check.exception.url} openNewTab>
                  {check.exception.title}
                </Link>{' '}
                <Lozenge>Draft</Lozenge>
              </Text>
            </SectionMessage>
          ) : null}

          {dismissing ? (
            <Stack space="space.100">
              <Text>Why is this not a conflict? The reason is used in future checks.</Text>
              <TextArea defaultValue={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. This ticket removes MongoDB, it does not add it." />
              <Inline space="space.100">
                <Button appearance="primary" isDisabled={busy || !reason.trim()} onClick={() => run('dismiss', { reason }).then((ok) => ok && setDismissing(false))}>
                  Save reason
                </Button>
                <Button appearance="subtle" onClick={() => setDismissing(false)}>
                  Cancel
                </Button>
              </Inline>
            </Stack>
          ) : (
            <Stack space="space.100">
              <Text>Three ways out:</Text>
              <Inline space="space.100" shouldWrap>
                <Button appearance="primary" isDisabled={busy} onClick={() => run('recheck')}>
                  I changed the work: check again
                </Button>
                {!check.exception && (
                  <Button isDisabled={busy || agentBusy || agentOpen} onClick={() => agentCall('agentStart', { mode: 'exception' })}>
                    Request an exception with the agent
                  </Button>
                )}
                <Button isDisabled={busy} onClick={() => setDismissing(true)}>
                  Not a conflict
                </Button>
              </Inline>
            </Stack>
          )}
        </Stack>
      )}

      {check && check.status !== 'conflict' && !pending && (
        <Inline>
          <Button appearance="subtle" isDisabled={busy} onClick={() => run('recheck')}>
            Check again
          </Button>
        </Inline>
      )}

      {/* #55: the agent also reads decision pages without guardrails, so it can find what the fast check can't. */}
      {agentVerdict?.verdict === 'conflict' && (
        <SectionMessage appearance="warning" title="The Decision agent found a conflict with a decision">
          <Text>{agentVerdict.reason ?? 'A Decision agent run found that this work item goes against a decision page that has no guardrail yet.'}</Text>
          {agentVerdict.pageUrl && (
            <Text>
              <Link href={agentVerdict.pageUrl} openNewTab>Open the decision page</Link> and use ••• &gt; Create guardrails, so every change is checked against it.
            </Text>
          )}
        </SectionMessage>
      )}
      {agentVerdict && agentVerdict.verdict !== 'conflict' && (
        <Text>
          Decision agent: {agentVerdict.verdict === 'no_conflict' ? 'no conflict with any current decision' : 'could not check every decision'}. {agentVerdict.reason ?? ''}
        </Text>
      )}

      <Stack space="space.100">
        <Heading as="h4">Decision agent</Heading>
        <Text>The agent searches decision pages, checks they are current, and cites both sides. It asks before it changes anything.</Text>
        <Inline space="space.100" shouldWrap>
          <Button isDisabled={agentBusy || agentOpen} onClick={() => agentCall('agentStart', { mode: 'check' })}>
            Check with the agent
          </Button>
          {agentOpen && !agentView?.othersRun && (
            <Button appearance="subtle" isDisabled={agentBusy || cancelling} onClick={() => agentCall('agentCancel').then((ok) => ok && setCancelling(true))}>
              {cancelling ? 'Cancelling…' : 'Cancel the agent run'}
            </Button>
          )}
          {agentWorking && !agentView?.replaceable && <Spinner label="Agent working" />}
          {agentView?.waitingForQueue && <Text>Waiting for the queue. The run starts within about 10 minutes.</Text>}
        </Inline>
        {agentView?.othersRun && (
          <Text>
            {agentView.replaceable
              ? "Someone else's agent run has been open for over a day. Starting a new run cancels it."
              : "Someone else's agent run is open on this work item. If nobody finishes it, you can replace it after a day."}
          </Text>
        )}
        {/* Forge returns {} for a null resolver result, so check for rows, not truthiness. */}
        {agentView?.rows && (
          <AgentTimeline
            view={agentView}
            busy={agentBusy}
            onApprove={(callId) => agentCall('agentDecide', { callId, approve: true })}
            onReject={(callId) => agentCall('agentDecide', { callId, approve: false })}
          />
        )}
      </Stack>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
