#!/usr/bin/env bash
# Print the path of the design-system checkout.
# Order: $DS_REPO, then the first line of .claude/ds-repo.local (git-ignored, per machine), then ~/Discuss-UI-Storybook.
# The path may contain spaces; callers must quote it.
set -euo pipefail
root="$(git rev-parse --show-toplevel)"
if [ -n "${DS_REPO:-}" ]; then printf '%s\n' "$DS_REPO"; exit 0; fi
if [ -s "$root/.claude/ds-repo.local" ]; then head -n1 "$root/.claude/ds-repo.local"; exit 0; fi
printf '%s\n' "$HOME/Discuss-UI-Storybook"
