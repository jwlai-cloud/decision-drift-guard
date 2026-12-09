import React, { useState } from 'react';
import ForgeReconciler, { Text, Stack, Inline, Button, Link, SectionMessage, Spinner, Heading, List, ListItem } from '@forge/react';
import { invoke } from '@forge/bridge';

const App = () => {
  const [step, setStep] = useState('');
  const [done, setDone] = useState(null);
  const [error, setError] = useState(null);

  const load = async () => {
    setError(null);
    setDone(null);
    try {
      setStep('Creating the decision pages…');
      const page = await invoke('demoPage');
      setStep('Creating the Jira project and guardrails…');
      const project = await invoke('demoProject', { pageId: page.pageId });
      setStep('Creating three work items…');
      const issue = await invoke('demoIssue', { siteUrl: page.siteUrl });
      setDone({ ...page, ...project, ...issue });
    } catch (e) {
      setError(e.message ?? String(e));
    } finally {
      setStep('');
    }
  };

  return (
    <Stack space="space.200">
      <Heading as="h1">Decision Drift Guard</Heading>
      <Text>Your decisions, checked on every change. Confirmed decisions become guardrails. Every new or changed Jira work item in scope is checked against them.</Text>
      <Heading as="h3">How to use it</Heading>
      <List type="ordered">
        <ListItem>Open a decision page in Confluence. In the page's more actions (•••) menu, choose "Create guardrails".</ListItem>
        <ListItem>Confirm, edit or drop each proposed guardrail and give it a Jira project.</ListItem>
        <ListItem>Create or edit a work item in that project. Open it and look at the Decision Drift Guard panel.</ListItem>
      </List>
      <Heading as="h3">Try it with demo data</Heading>
      <Text>Creates three decision pages (ADR-012, a superseded ADR-007, and ADR-015 with no guardrail), two confirmed guardrails from ADR-012, a Jira project (DDGD) and three work items, one per check. All marked as demo data. You need to be a site admin to create the project.</Text>
      <Inline space="space.100" alignBlock="center">
        <Button appearance="primary" isDisabled={!!step} onClick={load}>
          Load demo data
        </Button>
        {step && <Spinner label="Loading" />}
        {step && <Text>{step}</Text>}
      </Inline>
      {error && (
        <SectionMessage appearance="error" title="Could not load demo data">
          <Text>{error}</Text>
        </SectionMessage>
      )}
      {done && (
        <SectionMessage appearance="success" title="Demo data is ready">
          <Text>
            Decision page:{' '}
            <Link href={done.pageUrl} openNewTab>
              {done.pageTitle}
            </Link>
          </Text>
          <Text>Work items, one per check (open each and look at the Decision Drift Guard panel):</Text>
          {(done.items ?? [{ key: done.issueKey, url: done.issueUrl, shows: 'conflicts with a team decision' }]).map((it) => (
            <Text key={it.key}>
              <Link href={it.url} openNewTab>
                {it.key}
              </Link>{' '}
              {it.shows}
            </Text>
          ))}
          <Text>In Rovo chat, pick the Decision Check agent and ask "Check {done.items?.[0]?.key ?? done.issueKey} against our decisions".</Text>
          {(done.warnings ?? []).map((w) => (
            <Text key={w}>Warning: {w}</Text>
          ))}
          <Text>Then try your own: create a work item in project {done.projectKey} that adds MongoDB, or one that exposes a public endpoint.</Text>
        </SectionMessage>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
