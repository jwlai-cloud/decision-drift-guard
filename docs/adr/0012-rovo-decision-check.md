# 0012: Rovo "Decision Check" agent and "check against decisions" skill

Date: 2026-11-18. Status: accepted. The duplicate listing is kept (coordinator decision, 18 Nov).

## Context

Issues #7 and #19: a Rovo agent and a reusable `rovo:skill` let people, and other Rovo agents, check work against the team's decisions in chat. It must search decision pages, confirm each decision is current, and cite both sides. A judge should be able to try it in Rovo chat.

## Decision

- **Shared tools:** four `action` modules (`get_work_item`, `list_guardrails`, `search_decisions`, `get_decision_page`) reuse the Decision agent's read tools (`src/rovo/actions.js`), so chat and the background agent see the same data and rules.
- **Read-only:** only read tools are exposed, because Rovo has no approval gate (shared ADR 0008). Exceptions and notifications stay in the issue panel, where each write waits for approval.
- **Runs as the person chatting:** each action calls Jira and Confluence as that person (`asUser()`), so Jira and Confluence enforce their access.
- **Guardrails:** they live in a Jira project property, which anyone who can browse the project could read. So `list_guardrails` in Rovo keeps only guardrails whose decision page this person can open, checked as them (first 30 pages per project).
- **Scope:** wider than the background agent's. In Rovo, `search_decisions` and `get_decision_page` read any page the person can open, not only the run's allowlist of decision-labelled pages. That is permission-safe, but up to 6,000 characters of a page's text can reach Rovo's model.
- **Same input checks:** inputs pass the runtime's schema check (`checkArgs`), with the same key and page-ID patterns as the agent.
- **The agent:** "Decision Check" has a prompt in `prompts/decision-check.txt`. Its conversation starters work on the demo data: "Check DDGD-3 against our decisions".
- **The skill:** `skills/check-against-decisions/SKILL.md` lists the same tools, so other Rovo agents can run the same check.

## The duplicate listing (issue #7 comment)

Checked on the dev site (5.15.0): the Rovo agent picker lists **Decision Check twice**, once for the Jira install and once for the Confluence install. Provenance saw the same thing.

- **The usual fix:** `app.compatibility` (one shared installation, Provenance ADR 0007). Provenance ADR 0007 says the Forge app-compatibility docs require a Marketplace-listed app set up this way to be paid. Not re-checked here. DDG is the Marketplace entry, so we don't use it.
- **Both copies should behave the same:** the actions call Jira and Confluence over REST from either install, so a judge should get the same answer whichever they pick. Checked on 18 Nov with one chat in each.
- **Decision (coordinator, 18 Nov):** keep the duplicate. Per Provenance ADR 0007, `app.compatibility` requires a paid listing for Marketplace apps, and DDG is our Marketplace entry.
- **For judges:** the picker shows "Decision Check" twice. **Pick either one**: both run the same actions as the person chatting and give the same answer. Checked 18 Nov: both copies answered "Check DDGD-3 against our decisions" with "Conflicts with ADR-012", citing both sides. The README and the demo say so.

## Consequences

- Rovo chat uses Rovo's own model, not the app's Forge LLM budget, so the app's daily cap doesn't apply.
- Checked: a real Rovo chat on both copies (18 Nov). Not checked: another Rovo agent calling the skill.
