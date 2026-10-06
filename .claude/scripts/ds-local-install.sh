#!/usr/bin/env bash
# TEMPORARILY install the design-system WORKING TREE into this app, to verify an unreleased change.
# Always revert with ds-local-restore.sh before committing the app.
# DS repo location: see ds-repo.sh ($DS_REPO, .claude/ds-repo.local, or ~/Discuss-UI-Storybook; cloned on first use).
# Usage: ds-local-install.sh
set -euo pipefail
APP="$(git rev-parse --show-toplevel)"
DS_REPO="$("$APP/.claude/scripts/ds-repo.sh")"

if [ ! -d "$DS_REPO/.git" ]; then
  echo "Cloning design system into $DS_REPO ..."
  gh repo clone TamyresLucas/Discuss-UI-Storybook "$DS_REPO"
  (cd "$DS_REPO" && pnpm install --frozen-lockfile)
fi

cd "$APP"
if ! git diff --quiet -- package.json pnpm-lock.yaml; then
  echo "package.json/pnpm-lock.yaml have uncommitted changes; commit or stash them first (restore would discard them)."; exit 1
fi

# A unique directory per run: pnpm reuses a cached copy when the tarball path is unchanged.
out="${TMPDIR:-/tmp}/ds-local-$(date +%s)"
mkdir -p "$out"
(cd "$DS_REPO/packages/ui" && pnpm exec tsup >/dev/null && pnpm pack --pack-destination "$out" >/dev/null)
tgz="$(ls "$out"/discuss-ds-ui-*.tgz | head -1)"
pnpm add "file:$tgz"
rm -rf node_modules/.vite
echo "LOCAL BUILD INSTALLED from $(git -C "$DS_REPO" rev-parse --abbrev-ref HEAD) @ $(git -C "$DS_REPO" rev-parse --short HEAD)"
echo "Restart the dev server, verify, then run .claude/scripts/ds-local-restore.sh"
