---
name: ds-status
description: Report where design-system work stands for Activity Builder — open design-system PRs, whether a release PR is waiting, published vs installed @discuss-ds/ui versions, and the last Vercel deploy — and say what the user needs to do next. Use when the user asks "what do I need to do in the design system?", "has it been released/deployed?", "is X live?" or similar.
---

# Design system / deploy status

Read-only. Do not change anything.

1. Run `.claude/scripts/ds-status.sh` from the project root.
2. Interpret it and tell the user the **single next action**:
   - **Open feature/fix PR** → read-only here: report it. Merging is covered by the standing rule in `ds-change`/`ds-adopt` (low-risk patch changes only); otherwise the user merges.
   - **Open "Version Packages" PR** → merging it is what publishes to npm; say whether it qualifies as low risk (patch bump) or needs the user. If its CI run shows "action required", the next action is the user's (designers' review): click **Approve and run** on that run (link it).
   - **Local stand-ins** (`grep -rnE "until the design system'?s? \`?[A-Za-z]+\`? is released" src`) whose component is now in the installed or latest release → say they are replaced at `/ds-adopt`.
   - **Everything merged but `latest` > `installed`** → the release exists; suggest `/ds-adopt <version>`.
   - **`WARNING: ... file:`** → a local tarball is installed; run `.claude/scripts/ds-local-restore.sh` before any commit.
   - **Installed matches latest but the last deploy is older than the app's last commit** → suggest `/deploy-app`.
3. Be honest about what is and isn't live: "merged" ≠ "published" ≠ "installed in the app" ≠ "deployed".
   npm lists a version before its tarball is downloadable (~5 min), so a just-published version may not install yet.
