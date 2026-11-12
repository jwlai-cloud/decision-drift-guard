import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Text, Stack, Inline, Box, Button, SectionMessage, Spinner, Textfield, Heading, Label, Em, Lozenge, Select } from '@forge/react';
import { invoke, view } from '@forge/bridge';

const App = () => {
  const [info, setInfo] = useState(null); // { jobId, projectKeys, existing, page }
  const [items, setItems] = useState(null); // editable proposals
  const [job, setJob] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);
  const [retiring, setRetiring] = useState(null);
  const active = (info?.existing ?? []).filter((g) => g.status === 'active');

  const retire = async (id) => {
    setRetiring(id);
    setError(null);
    try {
      const existing = await invoke('retireGuardrail', { id });
      setInfo((i) => ({ ...i, existing }));
    } catch (e) {
      setError(e.message ?? String(e));
    } finally {
      setRetiring(null);
    }
  };

  useEffect(() => {
    invoke('startExtract')
      .then(setInfo)
      .catch((e) => setError(e.message ?? String(e)));
  }, []);

  // Poll the extraction job.
  useEffect(() => {
    if (!info || items) return undefined;
    const timer = setInterval(async () => {
      const j = await invoke('getJob', { jobId: info.jobId }).catch(() => null);
      if (!j || j.status === 'pending') return;
      clearInterval(timer);
      if (j.status === 'error') return setError(j.error);
      setJob(j);
      const only = info.projectKeys.length === 1 ? info.projectKeys[0] : '';
      setItems(j.proposals.map((p, i) => ({ ...p, n: i, projectKey: p.projectKey || only, components: p.components.join(', '), labels: p.labels.join(', ') })));
    }, 2500);
    return () => clearInterval(timer);
  }, [info, items]);

  const edit = (n, field, value) => setItems((list) => list.map((it) => (it.n === n ? { ...it, [field]: value } : it)));
  const drop = (n) => setItems((list) => list.filter((it) => it.n !== n));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      setResult(await invoke('saveGuardrails', { items }));
    } catch (e) {
      setError(e.message ?? String(e));
    } finally {
      setSaving(false);
    }
  };

  if (result) {
    return (
      <Stack space="space.200">
        <SectionMessage appearance="success" title={`${result.saved} guardrail${result.saved === 1 ? '' : 's'} saved`}>
          <Text>New and changed Jira work items in scope are now checked against {result.saved === 1 ? 'it' : 'them'}.</Text>
          {result.rejected.length > 0 && <Text>Not saved (no project, or quote not on the page): {result.rejected.join('; ')}</Text>}
        </SectionMessage>
        <Inline>
          <Button appearance="primary" onClick={() => view.close()}>
            Done
          </Button>
        </Inline>
      </Stack>
    );
  }

  const options = (info?.projects ?? []).map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }));
  const missingScope = (items ?? []).some((it) => !it.projectKey.trim() || (options.length > 0 && !options.some((o) => o.value === it.projectKey)));

  return (
    <Stack space="space.200">
      <Heading as="h2">Create guardrails{info ? ` from “${info.page.title}”` : ''}</Heading>
      {error && (
        <SectionMessage appearance="error" title="Something went wrong">
          <Text>{error}</Text>
        </SectionMessage>
      )}
      {info?.existing?.length > 0 && (
        <SectionMessage appearance="information" title={active.length ? `This page already has ${active.length} active guardrail${active.length === 1 ? '' : 's'}` : 'All guardrails from this page are retired'}>
          {info.existing.map((g) => (
            <Inline key={g.id} space="space.100" alignBlock="center" spread="space-between">
              <Text>
                {g.text} <Lozenge>{g.projectKey}</Lozenge> {g.status !== 'active' && <Lozenge appearance="removed">Retired</Lozenge>}
              </Text>
              {g.status === 'active' && (
                <Button appearance="subtle" isDisabled={retiring === g.id} onClick={() => retire(g.id)}>
                  Retire
                </Button>
              )}
            </Inline>
          ))}
          <Text>A retired guardrail stops flagging work items. It stays listed here.</Text>
        </SectionMessage>
      )}
      {!items && !error && (
        <Inline space="space.100" alignBlock="center">
          <Spinner label="Reading" />
          <Text>Reading the page and proposing guardrails. This can take up to a minute.</Text>
        </Inline>
      )}
      {items && job?.source === 'fallback' && (
        <SectionMessage appearance="warning" title="The model was not available">
          <Text>{items.length > 0 ? 'These proposals are sentences from the page that read like rules. Edit them before saving.' : 'Try again later.'}</Text>
        </SectionMessage>
      )}
      {items && items.length === 0 && job?.source !== 'fallback' && (
        <SectionMessage appearance="information" title="No guardrails proposed">
          <Text>No clear decision with an exact quote was found on this page.</Text>
        </SectionMessage>
      )}
      {items && items.length > 0 && (
        <Text>
          Confirm, edit or drop each one. Only confirmed guardrails are checked.
          {job?.dropped > 0 ? ` ${job.dropped} proposal${job.dropped === 1 ? ' was' : 's were'} dropped because the quote was not on the page word for word.` : ''}
        </Text>
      )}
      {(items ?? []).map((it) => (
        <Box key={it.n} padding="space.150" backgroundColor="color.background.neutral">
          <Stack space="space.100">
            <Label labelFor={`text-${it.n}`}>Guardrail</Label>
            <Textfield id={`text-${it.n}`} defaultValue={it.text} onChange={(e) => edit(it.n, 'text', e.target.value)} />
            <Text>
              From the page: <Em>“{it.quote}”</Em>
            </Text>
            <Inline space="space.100" alignBlock="end">
              <Stack space="space.050">
                <Label labelFor={`project-${it.n}`}>Jira project (required)</Label>
                {options.length > 0 ? (
                  <Select
                    inputId={`project-${it.n}`}
                    options={options}
                    value={options.find((o) => o.value === it.projectKey) ?? null}
                    onChange={(o) => edit(it.n, 'projectKey', o?.value ?? '')}
                    placeholder="Choose a project"
                    isSearchable
                  />
                ) : (
                  // ponytail: project list failed to load; typing the key still works.
                  <Textfield id={`project-${it.n}`} defaultValue={it.projectKey} onChange={(e) => edit(it.n, 'projectKey', e.target.value)} placeholder="e.g. PAY" />
                )}
              </Stack>
              <Stack space="space.050">
                <Label labelFor={`components-${it.n}`}>Components (optional)</Label>
                <Textfield id={`components-${it.n}`} defaultValue={it.components} onChange={(e) => edit(it.n, 'components', e.target.value)} placeholder="comma separated" />
              </Stack>
              <Stack space="space.050">
                <Label labelFor={`labels-${it.n}`}>Labels (optional)</Label>
                <Textfield id={`labels-${it.n}`} defaultValue={it.labels} onChange={(e) => edit(it.n, 'labels', e.target.value)} placeholder="comma separated" />
              </Stack>
              <Button appearance="subtle" onClick={() => drop(it.n)}>
                Drop
              </Button>
            </Inline>
          </Stack>
        </Box>
      ))}
      {items && (
        <Inline space="space.100">
          {items.length > 0 && (
            <Button appearance="primary" isDisabled={saving || missingScope} onClick={save}>
              {`Confirm ${items.length} guardrail${items.length === 1 ? '' : 's'}`}
            </Button>
          )}
          <Button appearance="subtle" onClick={() => view.close()}>
            Cancel
          </Button>
        </Inline>
      )}
      {items && missingScope && <Text>Every guardrail needs a Jira project. A guardrail without a scope never fires.</Text>}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
