#!/usr/bin/env bash
# Size of the undeployed work (commits since origin/main, which only moves when we ship).
# Prints a summary and "DEPLOY" if a threshold is crossed, else "HOLD".
set -euo pipefail
cd "$(dirname "$0")/../.."
MAX_LINES=${MAX_LINES:-150} MAX_FILES=${MAX_FILES:-8} MAX_COMMITS=${MAX_COMMITS:-5} MAX_AGE_H=${MAX_AGE_H:-24}
range=origin/main..HEAD
commits=$(git rev-list --count $range)
[ "$commits" -eq 0 ] && { echo "Nothing undeployed. HOLD"; exit 0; }
read -r files ins del < <(git diff --numstat $range | awk '{f++; i+=$1; d+=$2} END{print f+0, i+0, d+0}')
lines=$((ins+del))
age_h=$(( ( $(date +%s) - $(git log --reverse --format=%ct $range | head -1) ) / 3600 ))
risky=$(git diff --name-only $range | grep -E '^(api/|package\.json|pnpm-lock\.yaml|vercel\.json|vite\.config|src/state/)' || true)
echo "$commits commit(s), $files file(s), +$ins/-$del ($lines lines), oldest ${age_h}h old"
[ -n "$risky" ] && echo "risky paths touched:" && echo "$risky" | sed 's/^/  /'
if [ -n "$risky" ] || [ "$lines" -gt "$MAX_LINES" ] || [ "$files" -gt "$MAX_FILES" ] || [ "$commits" -ge "$MAX_COMMITS" ] || [ "$age_h" -ge "$MAX_AGE_H" ]; then echo DEPLOY; else echo HOLD; fi
