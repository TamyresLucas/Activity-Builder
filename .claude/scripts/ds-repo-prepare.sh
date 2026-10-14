#!/usr/bin/env bash
# Get the design-system checkout onto an up-to-date main, SAFELY.
# Refuses, changing nothing, if the checkout has uncommitted changes or the current branch has commits
# that are not on origin. Clones the repo first if it is missing.
# Usage: ds-repo-prepare.sh
set -euo pipefail
APP_ROOT="$(git rev-parse --show-toplevel)"
DS="$("$APP_ROOT/.claude/scripts/ds-repo.sh")"

if [ ! -d "$DS/.git" ]; then
  echo "Cloning design system into: $DS"
  gh repo clone TamyresLucas/Discuss-UI-Storybook "$DS"
  (cd "$DS" && pnpm install --frozen-lockfile)
fi

cd "$DS"
git fetch -q origin
branch="$(git rev-parse --abbrev-ref HEAD)"

# `.vercel/` is Vercel's local link folder, not work in progress.
dirty() { git status --porcelain -- . ':(exclude).vercel'; }
if [ -n "$(dirty)" ]; then
  echo "STOP: $DS has uncommitted changes on '$branch'. Commit or stash them, then retry. Nothing was changed."
  dirty | head -10; exit 1
fi
if [ "$branch" != "main" ]; then
  ahead="$(git rev-list --count "origin/main..HEAD" 2>/dev/null || echo 0)"
  # Commits on this branch that exist nowhere on origin would become hard to find after switching.
  unpushed="$(git log --oneline HEAD --not --remotes=origin | wc -l | tr -d ' ')"
  if [ "$unpushed" != "0" ]; then
    echo "STOP: branch '$branch' has $unpushed commit(s) not pushed to origin. Push or finish them first. Nothing was changed."; exit 1
  fi
  echo "switching from '$branch' (clean, fully on origin) to main"
  git checkout -q main
fi

before="$(git rev-parse HEAD)"
git pull -q --ff-only origin main
echo "main: $(git log --oneline -1)   (was $(git rev-parse --short "$before"))"
if ! git diff --quiet "$before" HEAD -- pnpm-lock.yaml; then
  echo "lockfile changed; installing dependencies"
  pnpm install --frozen-lockfile
fi
echo "READY: $DS on main"
