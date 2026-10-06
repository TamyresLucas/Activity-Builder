#!/usr/bin/env bash
# Read-only snapshot: design-system PRs, published vs installed versions, last deploy.
# Usage: .claude/scripts/ds-status.sh
set -uo pipefail
DS_GH="TamyresLucas/Discuss-UI-Storybook"
PKG="@discuss-ds/ui"

echo "== Design system PRs (open) =="
gh pr list --repo "$DS_GH" --state open --json number,title,headRefName \
  --jq '.[] | "#\(.number)  \(.title)  [\(.headRefName)]"' 2>/dev/null || echo "(gh unavailable)"
echo "  (a 'Version Packages' PR is the release PR: merging it publishes to npm)"

echo; echo "== $PKG versions =="
echo "published: $(npm view "$PKG" versions --json 2>/dev/null | tr -d '\n ' )"
echo "latest:    $(npm view "$PKG" version 2>/dev/null)"
echo "app spec:  $(grep -o "\"$PKG\": *\"[^\"]*\"" package.json)"
echo "installed: $(node -p "require('$PKG/package.json').version" 2>/dev/null || echo 'not installed')"
if grep -q "\"$PKG\": *\"file:" package.json; then
  echo "WARNING: package.json points at a local tarball (file:). Run .claude/scripts/ds-local-restore.sh before committing."
fi

echo; echo "== Whitelisted for release-age check (pnpm-workspace.yaml) =="
grep -E "@discuss-ds" pnpm-workspace.yaml 2>/dev/null | sed 's/^ *- */  /' || true

echo; echo "== App git =="
git log --oneline -1
git status --short | head -5
echo "unpushed commits: $(git rev-list --count '@{u}..HEAD' 2>/dev/null || echo '?')"

echo; echo "== Last production deploy =="
vercel ls 2>&1 | grep -E "Production" | head -1 || echo "(vercel unavailable or not logged in)"
