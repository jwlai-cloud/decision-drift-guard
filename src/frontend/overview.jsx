import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Text, Stack, Inline, Heading, Link, Lozenge, SectionMessage, Spinner, Em } from '@forge/react';
import { invoke } from '@forge/bridge';

const Section = ({ title, count, empty, children }) => (
  <Stack space="space.100">
    <Heading as="h3">
      {title} ({count})
    </Heading>
    {count === 0 ? <Text>{empty}</Text> : children}
  </Stack>
);

const App = () => {
  const [o, setO] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    invoke('projectOverview').then(setO).catch((e) => setError(e.message ?? String(e)));
  }, []);

  if (error) {
    return (
      <SectionMessage appearance="error" title="Could not load the overview">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }
  if (!o) return <Spinner label="Loading" />;

  return (
    <Stack space="space.300">
      <Heading as="h2">Decision Drift Guard: {o.projectKey}</Heading>
      {o.truncated && (
        <SectionMessage appearance="warning" title="Partial list">
          <Text>This project has more flagged work items than the overview reads at once. Some may be missing.</Text>
        </SectionMessage>
      )}
      <Text>Only work items you can see are listed.</Text>

      <Section title="Guardrails" count={o.guardrails.length} empty="No guardrails yet. Create them from a decision page in Confluence (••• > Create guardrails).">
        {o.guardrails.map((g) => (
          <Inline key={g.id} space="space.100" alignBlock="center" shouldWrap>
            <Lozenge appearance={g.status === 'active' ? 'success' : 'removed'}>{g.status}</Lozenge>
            {g.needsReview && <Lozenge appearance="moved">Needs review</Lozenge>}
            <Text>{g.text}</Text>
            {g.pageUrl && (
              <Link href={g.pageUrl} openNewTab>
                Decision page
              </Link>
            )}
            {g.rulings > 0 && <Text><Em>{g.rulings} "not a conflict" ruling{g.rulings === 1 ? '' : 's'}</Em></Text>}
          </Inline>
        ))}
      </Section>

      <Section title="Open flags" count={o.openFlags.length} empty="No work item conflicts with a guardrail right now.">
        {o.openFlags.map((f) => (
          <Stack key={f.issueKey} space="space.025">
            <Inline space="space.100" alignBlock="center" shouldWrap>
              <Lozenge appearance="moved">Conflict</Lozenge>
              <Link href={`${o.siteUrl}/browse/${f.issueKey}`}>{f.issueKey}</Link>
              <Text>{f.guardrail}</Text>
            </Inline>
            <Text><Em>{f.reason}</Em></Text>
          </Stack>
        ))}
      </Section>

      <Section title="Conflicts the Decision agent found" count={(o.agentConflicts ?? []).length} empty="None. The agent runs when someone asks it to, from a work item's panel.">
        {(o.agentConflicts ?? []).map((v) => (
          <Inline key={v.issueKey} space="space.100" alignBlock="center" shouldWrap>
            <Link href={`${o.siteUrl}/browse/${v.issueKey}`}>{v.issueKey}</Link>
            <Text>conflicts with a decision page that has no guardrail yet. Open the work item for the page.</Text>
          </Inline>
        ))}
      </Section>

      <Section title="Exceptions requested" count={o.exceptions.length} empty="No exception requests.">
        {o.exceptions.map((e) => (
          <Inline key={e.issueKey} space="space.100" alignBlock="center" shouldWrap>
            <Lozenge appearance="new">Draft</Lozenge>
            <Link href={`${o.siteUrl}/browse/${e.issueKey}`}>{e.issueKey}</Link>
            {e.url ? (
              <Link href={e.url} openNewTab>
                Proposed exception page
              </Link>
            ) : (
              <Text>Proposed exception page</Text>
            )}
          </Inline>
        ))}
      </Section>

      <Section title="Marked as not a conflict" count={o.notAConflict.length} empty="None.">
        {o.notAConflict.map((d) => (
          <Inline key={d.issueKey} space="space.100" alignBlock="center" shouldWrap>
            <Link href={`${o.siteUrl}/browse/${d.issueKey}`}>{d.issueKey}</Link>
            <Text>{d.guardrail}:</Text>
            <Text><Em>{d.reason}</Em></Text>
          </Inline>
        ))}
      </Section>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
