# 0014: A separate Forge app for the Marketplace listing

Date: 21 Dec 2026. Status: accepted. Issue: #82.

## Context

Codegeist judges install Decision Drift Guard from its sharing link. The Marketplace bonus needs the app submitted for Marketplace review, and once an app is submitted, its sharing link stops working. One app can't do both before judging ends.

## Decision

- Two Forge apps run the same code:
  - **Judging app** (`4694d8f2-a1b7-480d-a197-9d3bc0d2a535`): the ID in `manifest.yml` on `main`. Its sharing link goes to the judges. It is never submitted to the Marketplace.
  - **Marketplace copy** (`e80eb114-fb46-4647-ba19-9e3c822fb324`, registered 21 Dec in the "Codegeist 2026" developer space): its ID is `COPY_ID` in `scripts/deploy-marketplace.sh`. Only this app gets a Marketplace listing.
- `scripts/deploy-marketplace.sh` copies the repo to a temp folder, swaps the app ID and deploys the copy to production. `main` never holds the copy's ID, so `forge deploy` from the repo always deploys the judging app.
- The copy runs at `DDG_DAILY_CAP` 20 with no `EVAL_TOKEN`, as the listing says. The judging app runs at 50 during recording and judging.

## Consequences

- Every production release is two deploys: `forge deploy -e production` for the judging app, then `scripts/deploy-marketplace.sh` for the copy.
- Installs, storage, variables and logs are separate per app. Data on a site with the judging app doesn't move to the copy.
- An app ID is not a secret, so it is committed.
- After judging, the copy can become the only app and the judging app can be retired.
