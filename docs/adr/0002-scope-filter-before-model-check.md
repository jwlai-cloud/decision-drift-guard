# 0002. Filter by scope in code before any model check

Date: 2026-11-11
Status: Accepted

## Context

Every Jira create or update could trigger a `claude-sonnet-5` call, and Forge bills model usage to us (shared ADRs 0002 and 0004). Forge LLMs allow 100 prompts per minute per app. Most updates (status, assignee, comments) cannot create a decision conflict.

## Decision

On a Forge Jira issue-created or issue-updated event trigger:

1. Skip unless the event is a create, or the summary or description changed.
2. Find `active` guardrails whose scope matches the work item's project, components or labels. Skip if none.
3. Skip if the same text hash was already checked against the same guardrail set (cached result).
4. Otherwise call `claude-sonnet-5` with the work item text and the matching guardrails. The output must name the guardrail ID and quote the conflicting part of the work item, or it is treated as "no conflict".

## Alternatives considered

- **Model check on every event.** Too costly and would hit rate limits on bulk edits.
- **Embedding similarity pre-filter.** More moving parts than a scope match, and Forge has no built-in vector store.

## Consequences

- Guardrails without a scope never fire. The confirm step (ADR 0001) requires a scope.
- Bulk edits of many issues queue through async events, so flags may appear after a short delay.
