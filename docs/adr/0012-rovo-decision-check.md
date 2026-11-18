# 0012: Rovo "Decision Check" agent and "check against decisions" skill

Date: 2026-11-19. Status: accepted. The duplicate listing below is accepted for now; see Options.

## Context

Issues #7 and #19: a Rovo agent and a reusable `rovo:skill` let people, and other Rovo agents, check work against the team's decisions in chat. It must search decision pages, confirm each decision is current, and cite both sides. A judge should be able to try it in Rovo chat.

## Decision

- **Shared tools:** four `action` modules (`get_work_item`, `list_guardrails`, `search_decisions`, `get_decision_page`) reuse the Decision agent's read tools (`src/rovo/actions.js`), so chat and the background agent see the same data and rules.
- **Read-only:** only read tools are exposed, because Rovo has no approval gate (shared ADR 0008). Exceptions and notifications stay in the issue panel, where each write waits for approval.
- **Runs as the person chatting:** each action calls Jira and Confluence as that person (`asUser()`), so nobody can read a page or work item through Rovo that they can't open themselves.
- **Same input checks:** inputs pass the runtime's schema check (`checkArgs`), with the same key and page-ID patterns as the agent.
- **The agent:** "Decision Check" has a prompt in `prompts/decision-check.txt`. Its conversation starters work on the demo data: "Check DDGD-3 against our decisions".
- **The skill:** `skills/check-against-decisions/SKILL.md` lists the same tools, so other Rovo agents can run the same check.

## The duplicate listing (issue #7 comment)

Checked on the dev site (5.15.0): the Rovo agent picker lists **Decision Check twice**, once for the Jira install and once for the Confluence install. Provenance saw the same thing.

- **The usual fix:** `app.compatibility` (one shared installation, Provenance ADR 0007). The Forge docs say a Marketplace-listed app set up this way must be paid. DDG is the Marketplace entry, so we don't use it.
- **Both copies behave the same:** the actions call Jira and Confluence over REST from either install, so a judge gets the same answer whichever one they pick.
- **Options, for the coordinator:**
  1. Accept, and tell judges "either Decision Check works" in the README and the demo. This is the current choice.
  2. Use `app.compatibility` and give up a free listing. That needs a decision on the Marketplace bonus.
  3. Keep only one product's install for judges. That isn't possible, because DDG needs both: the Confluence page actions and the Jira panel.

## Consequences

- Rovo chat uses Rovo's own model, not the app's Forge LLM budget, so the app's daily cap doesn't apply.
- Not checked: a real Rovo chat answer. It needs a Rovo conversation, and this sprint has no paid runs. The actions are covered by unit tests.
