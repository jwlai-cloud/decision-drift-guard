# Decision Drift Guard PRD

Your decisions, checked on every change.

- **Category:** Apps for Software Teams
- **Bonus:** Best Marketplace published app
- **Status:** Draft, 2026-11-11

## Pitch

Teams write decisions down in Confluence (ADRs, DACI pages), then forget them. Three months later a ticket quietly does the opposite. Decision Drift Guard turns confirmed decisions into guardrails and checks every new or changed Jira work item against them. When work conflicts, it shows the exact decision and quote, and offers two ways out: change the work, or record an exception that updates the decision.

## Problem

- Decisions live in pages nobody rereads.
- New people and AI agents never saw them.
- Drift is found in code review or production, when it is expensive.
- Decision Director (Rovo) helps write decisions. Nothing checks work against them.

## Users

- **Primary: tech lead or architect** who owns the team's decisions.
- **Secondary: anyone creating work**, human or agent, who gets told before they build the wrong thing.

## Goals

- Turn a decision page into one or more guardrails in under a minute, with a human confirming each.
- Check every new or changed work item in scope automatically.
- Show a conflict with evidence: the guardrail, the quote, the page link.
- Keep decisions current: an exception creates a draft superseding decision.

## Non-goals

- Code review or PR checks. That is Rovo Dev, and Tenure covers PRs.
- Writing decisions from scratch. Decision Director does that.

## Core flow

1. **Pin:** on a Confluence decision page, the lead clicks "Create guardrails". Opus 5 proposes guardrails (e.g. "Use Postgres for new services; no MongoDB"), each with the source quote and a scope (Jira project, component or labels). The lead confirms, edits or drops each one.
2. **Check:** when a work item in scope is created, or its summary or description changes, the app runs a Sonnet 5 check against the guardrails in scope.
3. **Flag:** the issue panel shows "Conflicts with ADR-012: 'Use Postgres for new services'", the quote and a link. The reporter gets a comment.
4. **Resolve:** three buttons:
   - **Change the work** (dismisses the flag when the work item is edited and rechecked)
   - **Request exception** (creates a draft Confluence page that supersedes the decision, linked both ways, owner notified)
   - **Not a conflict** (dismiss with a reason; the reason is fed into future checks for that guardrail)
5. **Overview:** a project page lists guardrails, open conflicts, exceptions and guardrails nobody has hit in 90 days (candidates to retire).

## Scope

**Must**
- Guardrail extraction from a Confluence page with human confirmation
- Automatic check on Jira create and update, with a scope filter in plain code first
- Issue panel with evidence and the three resolve actions
- Exception flow that drafts a superseding decision page
- Load demo data: decision pages, guardrails, and work items that conflict
- Marketplace listing submitted (privacy policy, security self-assessment, support contact)

**Should**
- Project overview page
- Reusable `rovo:skill` "check against decisions" so other agents can call it

**Could**
- Check Confluence spec pages, not only Jira work items
- Jira workflow validator that blocks moving to "In Progress" with an open conflict

## Demo (under 5 minutes)

1. **0:00** Story: a real drift we hit (anonymised), cost in days.
2. **0:40** Open a decision page, create guardrails, confirm two.
3. **1:40** Create a ticket that adds MongoDB. Within seconds the panel flags it with the quote.
4. **2:30** Click "Request exception". A superseding decision draft appears in Confluence, linked.
5. **3:20** Another ticket, flagged wrongly. Dismiss with a reason; the recheck passes.
6. **4:00** Overview page. Marketplace listing. Close.

## Success criteria (for judging)

- On a fresh install with demo data, a judge creates a conflicting ticket and sees the flag in under 30 seconds.
- Every flag shows the exact quote and links to the page.
- Marketplace review ticket exists before 22 Dec.

## Risks and kill criteria

- **Biggest risk:** false positives make the demo look noisy. Mitigation: only pinned guardrails, scope filter before the model, evidence quote required in the model's output or the flag is dropped.
- "Rovo could do this if asked." The pitch leads with "nobody asks; this checks every change".
- Marketplace review may ask for changes we can't make in time. The bonus only needs the submission ticket.
- **Kill criterion:** by 25 Nov, extraction plus one correct flag must work end to end on the dev site, or the squad joins another squad.

## Open questions

- Exact Confluence module for the "Create guardrails" action (content action or byline item). Check docs in week 1.
- Do we need a partner account per entrant or one for the team?
