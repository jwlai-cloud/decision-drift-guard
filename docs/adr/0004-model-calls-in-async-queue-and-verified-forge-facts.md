# 0004. Run model calls in an async queue; Forge facts checked on 2026-11-11

Date: 2026-11-11
Status: Accepted. Proven on the dev site on 2026-11-11.

## Context

We checked the Forge docs before writing the manifest. Three facts change how the app is built:

- A resolver called from the UI times out at 25 seconds. An Opus 5 extraction can take longer.
- Jira trigger events "may take up to 3 minutes" to arrive. The PRD promises a flag within 30 seconds.
- A Confluence draft page created as the app is not visible to the user.

## Decision

- **All model calls run in one async consumer** (`consumer` module, queue `ddg-jobs`, `timeoutSeconds: 300`). Resolvers and the trigger only push a job. The UI polls for the result.
- **The issue panel also starts a check when it opens**, if no result exists for the current text and guardrails. The trigger is still the main path; the panel covers a slow trigger.
- **The trigger has no `ignoreSelf` filter.** The app never edits work items, so it cannot loop, and the demo work item must be checked like any other.
- **Calls that act for a person use `asUser()`**: reading the decision page, creating the exception draft, loading demo data. The consumer reads work items with `asApp()`.
- **Scopes are wider than ADR 0003 planned**, because "Load demo data" creates a space, a page, a project and a work item:
  `storage:app`, `read:jira-work`, `write:jira-work`, `manage:jira-configuration`, `manage:jira-project`, `read:page:confluence`, `write:page:confluence`, `read:space:confluence`, `write:space:confluence`.
- **Not built yet:** the comment to the reporter, the overview page, marking guardrails "needs review" when the page changes.

## Forge facts we verified in the docs

| Topic | Fact |
|---|---|
| "Create guardrails" module | `confluence:contentAction`, UI Kit (`render: native`). Page ID is `context.extension.content.id`. This answers the PRD's open question. |
| Issue panel | `jira:issuePanel`. `icon` is required. Issue ID is `context.extension.issue.id`. |
| Demo page | `confluence:globalPage`, `route` required. |
| Forge LLM manifest | `modules.llm` with `model: [claude]`. One per app. Adding it is a major version, so existing installs must approve. |
| Forge LLM call | `import { chat } from '@forge/llm'`. Fields: `model`, `messages`, `max_completion_tokens`. There is no `system` field; use a `system` role message. Text is at `choices[0].message.content`. |
| Models | `claude-sonnet-5` and `claude-opus-5` are valid IDs. Both reject `temperature` and `top_p`. |
| LLM limits | 100 requests and 500,000 tokens per minute, per install and per model. |
| LLM price | No free allowance. Input credit $0.10, output credit $0.50. Sonnet 5 and Opus 5 credit rates are not listed yet. |
| Billing | Sits on the Developer Space. No spend limit exists, only usage alert emails. |
| Storage | Split per Atlassian app: the Confluence side cannot read what the Jira side wrote (ADR 0005). |
| Custom Entities | Declared under `app.storage.entities`. Use `@forge/kvs`. Queries by index are eventually consistent, max 100 per page. Index setup takes at least 5 minutes after the first deploy, and install is blocked until it finishes. |
| Async events | `consumer` module with `queue` and `function`. Handler gets `event.body`. Max 900 seconds. |
| Trigger events | `avi:jira:created:issue`, `avi:jira:updated:issue`, scope `read:jira-work`. The docs do not state the `changelog.items` field names, so the code accepts `field` or `fieldId`. |
| CLI | Forge CLI 15.1.0 needs Node 22.23.4 or newer. |

## Proven on the dev site (not stated in the docs we read)

- Jira `POST /rest/api/3/project` with `projectTypeKey: software` and `projectTemplateKey: com.pyxis.greenhopper.jira:gh-simplified-kanban-classic` creates the demo project.
- Confluence `POST /wiki/api/v2/spaces` and `POST /wiki/api/v2/pages` work. `status: draft` with `parentId` creates a draft child page; `_links.editui` opens it.
- The Forge bundler follows the npm workspace link to `packages/shared/llm`.
- Forge LLM calls work with no payment method on the Developer Space (as of today).
- A scope change is a major version: deploy needs `--approve MAJOR_VERSION_RULE`, then `forge install --upgrade` per product.
- UI Kit `Textfield` with `value` drops fast keystrokes. Use `defaultValue`.
- The issue panel is collapsed on each work item until someone opens it from the apps button.
- Forge storage is split per product. See ADR 0005.

## Consequences

- Flags do not depend on trigger speed when someone has the work item open.
- One more moving part (the queue), but no UI call can hit the 25 second limit.
- The wider scopes need a line each in the Marketplace security self-assessment.
