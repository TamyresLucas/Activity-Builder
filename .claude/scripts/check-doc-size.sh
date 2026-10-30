#!/usr/bin/env bash
# CLAUDE.md is loaded into every session, so it has a hard size limit; each docs/ file has a looser one.
# Fails (exit 1) and names every file over its limit. Limits are env-overridable.
set -euo pipefail
cd "$(dirname "$0")/../.."
CLAUDE_MAX=${CLAUDE_MAX:-10000} DOC_MAX=${DOC_MAX:-35000}
fail=0
check() { # file max
  [ -f "$1" ] || return 0
  n=$(wc -m < "$1" | tr -d ' ')
  if [ "$n" -gt "$2" ]; then echo "TOO BIG: $1 is $n characters (limit $2). Move detail to a topic file; see /keep-docs-lean."; fail=1; fi
}
check CLAUDE.md "$CLAUDE_MAX"
while IFS= read -r f; do check "$f" "$DOC_MAX"; done < <(find docs -name '*.md' | sort)
[ "$fail" -eq 0 ] && echo "Doc sizes OK (CLAUDE.md $(wc -m < CLAUDE.md | tr -d ' ')/$CLAUDE_MAX)"
exit $fail
