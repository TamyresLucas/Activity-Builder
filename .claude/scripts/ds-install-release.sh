#!/usr/bin/env bash
# Install a PUBLISHED @discuss-ds/ui version into the app.
# Handles the pnpm release-age check (the version must be whitelisted in pnpm-workspace.yaml)
# and clears Vite's stale pre-bundle (a stale cache gives a blank page / missing-export errors).
# Usage: ds-install-release.sh <version>
set -euo pipefail
v="${1:?usage: ds-install-release.sh <version>}"
pkg="@discuss-ds/ui"
entry="  - '$pkg@$v'"

if grep -q "\"$pkg\": *\"file:" package.json; then
  echo "package.json points at a local tarball; run .claude/scripts/ds-local-restore.sh first."; exit 1
fi
# pnpm-workspace.yaml excludes '@discuss-ds/*' from the release-age check, so no per-version edit is needed.
# Older checkouts without that wildcard still get an exact-version entry.
if ! grep -qF "'@discuss-ds/*'" pnpm-workspace.yaml && ! grep -qF "$entry" pnpm-workspace.yaml; then
  grep -q "minimumReleaseAgeExclude" pnpm-workspace.yaml || echo "minimumReleaseAgeExclude:" >> pnpm-workspace.yaml
  printf "%s\n" "$entry" >> pnpm-workspace.yaml
  echo "whitelisted $pkg@$v in pnpm-workspace.yaml"
fi

pnpm add "$pkg@$v"
installed="$(node -p "require('$pkg/package.json').version")"
if [ "$installed" != "$v" ]; then echo "ERROR: installed $installed, expected $v"; exit 1; fi
rm -rf node_modules/.vite
echo "INSTALLED: $pkg@$installed (Vite cache cleared; restart the dev server)"
