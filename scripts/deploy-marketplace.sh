#!/usr/bin/env bash
# Deploys the Marketplace copy of Decision Drift Guard (ADR 0014).
# main's manifest keeps the judging app's ID; this script deploys the same code under the copy's ID
# from a temp folder, so the judging app is never touched.
#
#   scripts/deploy-marketplace.sh            deploy the copy to production
#   scripts/deploy-marketplace.sh register   one time: register the copy and print its ID
#   scripts/deploy-marketplace.sh forge ...  any other forge command for the copy, e.g.
#     scripts/deploy-marketplace.sh forge variables set -e production DDG_DAILY_CAP 20
set -euo pipefail

ORIGINAL_ID=4694d8f2-a1b7-480d-a197-9d3bc0d2a535 # judging app: never submit it to the Marketplace
COPY_ID=e80eb114-fb46-4647-ba19-9e3c822fb324     # Marketplace copy: set after `register`

root=$(cd "$(dirname "$0")/.." && pwd)
if [[ "${1:-}" != register && -z "$COPY_ID" ]]; then echo "COPY_ID is empty. Run: $0 register" >&2; exit 1; fi
if [[ "$COPY_ID" == "$ORIGINAL_ID" ]]; then echo "COPY_ID is the judging app's ID" >&2; exit 1; fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
# ponytail: -c clones files on APFS, so node_modules (over 1 GB) copies in seconds; plain copy elsewhere.
cp -Rc "$root"/. "$tmp"/ 2>/dev/null || cp -R "$root"/. "$tmp"/
rm -rf "$tmp"/.git "$tmp"/.forge "$tmp"/.env*
cd "$tmp"

if [[ "${1:-}" == register ]]; then
  # Interactive: the developer accepts the Atlassian Developer Terms here.
  forge register "Decision Drift Guard"
  new=$(grep -o 'app/[0-9a-f-]*' manifest.yml | cut -d/ -f2 || true)
  [[ -n "$new" && "$new" != "$ORIGINAL_ID" ]] || { echo "register did not change the app ID" >&2; exit 1; }
  echo "Copy app ID: $new. Put it in COPY_ID in scripts/deploy-marketplace.sh."
  exit 0
fi

perl -pi -e "s{app/$ORIGINAL_ID}{app/$COPY_ID}" manifest.yml
# Deploy only if the copy's ID is in and the judging app's ID is gone.
if ! grep -q "app/$COPY_ID" manifest.yml || grep -q "$ORIGINAL_ID" manifest.yml; then echo "could not set the copy's ID in manifest.yml" >&2; exit 1; fi
if [[ "${1:-}" == forge ]]; then "$@"; else forge deploy -e production --non-interactive ${@+"$@"}; fi
