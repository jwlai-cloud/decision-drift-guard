# 0003. Keep everything on Atlassian to ease Marketplace review

Date: 2026-11-11
Status: Accepted. The storage and scope parts are out of date: see "Update, 10 Dec 2026" below.

## Context

Decision Drift Guard targets the Marketplace bonus, which needs a listing submitted or published, with the review ticket linked. Marketplace review asks about data handling and security. An app that sends no data outside Atlassian has the simplest answers and qualifies for the "Runs on Atlassian" badge.

## Decision

- No external fetch, no `remotes`, no outside services.
- Models through `@forge/llm` only; storage in Forge Custom Entities only.
- Scopes limited to what the flow needs: read Jira work items, write comments, read and create Confluence pages, storage.

## Alternatives considered

- **Outside model or vector database.** Better retrieval, but adds egress, a privacy policy burden and a slower review.

## Consequences

- Simple privacy policy and security self-assessment.
- Partner account and listing work start by 1 Dec; submission by 8 Dec so the ticket exists well before 22 Dec.

## Update, 10 Dec 2026

Two parts of the decision above are no longer true. The first part still holds: no external fetch, no `remotes`, no outside services, and models only through `@forge/llm`.

- **Storage is not Custom Entities only.**
  - The shared copy of each guardrail is a Jira project property, `ddg-guardrails` (ADR 0005). It stays inside Atlassian.
  - The Confluence side keeps a Custom Entity copy of each guardrail, to list a page's guardrails.
  - Checks, jobs, agent runs, verdicts, exceptions and the "needs review" flags are plain keys in Forge storage (`@forge/kvs`).
- **Scopes are wider than the flow alone needs.** `manifest.yml` asks for 13 scopes. The extra ones are for "Load demo data" and for the agent's writes:
  - `manage:jira-project` and `manage:jira-configuration`: create the demo project and write the guardrails project property.
  - `write:space:confluence`: create the demo space.
  - `write:page:confluence`, `read:label:confluence` and `write:label:confluence`: the demo decision pages, the proposed exception page and its label, and the decision labels the agent reads.
  - `search:confluence`: the agent and Rovo search decision pages.

The Marketplace security self-assessment (#8) must list all 13 scopes and say why each is needed. Dropping the demo-only scopes would need a separate demo setup, which judges would then have to run.
