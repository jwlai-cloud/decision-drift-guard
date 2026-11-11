# 0003. Keep everything on Atlassian to ease Marketplace review

Date: 2026-11-11
Status: Accepted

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
