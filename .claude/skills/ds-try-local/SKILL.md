---
name: ds-try-local
description: Temporarily install the design-system working tree (an unreleased change) into this app to see and measure it, then restore the published version. Use when the user explicitly wants to preview a design-system branch in Activity Builder before it is merged/released (ds-change also uses these steps).
---

# Try an unreleased design-system change in the app

Installs the DS repo's current working tree into this app as a local tarball. Reversible: always restore before committing the app.

DS repo: resolved by `.claude/scripts/ds-repo.sh` (`$DS_REPO`, then `.claude/ds-repo.local`, then `~/Discuss-UI-Storybook`; quote the path, it may contain spaces). The branch you want to try must be checked out there; this installs its current working tree.

1. `.claude/scripts/ds-local-install.sh`
   - Refuses if `package.json`/`pnpm-lock.yaml` have uncommitted changes (restore would discard them).
   - Builds and packs with a **unique path each run**; pnpm silently reuses a stale cached tarball if the path repeats.
2. **Restart the dev server**: `preview_list` → `preview_stop` the running one → `preview_start` name `dev`. A stale Vite pre-bundle gives a blank page or "does not provide an export named …".
3. Reset sample data if needed: in the page run `localStorage.clear(); location.reload()`.
4. Verify by **measuring**, not eyeballing: `javascript_exec` with `getComputedStyle`, `getBoundingClientRect`, `matches(':hover')`.
   - For hover, use `find` to get a `ref`, then `computer` `hover` with that `ref`. Raw coordinates miss when the pane size changes.
   - A hover reading only counts if `el.matches(':hover')` is **true** in the same read. If it says `false`, the pointer missed (the layout moved): re-`find` a fresh `ref`, hover again, and re-measure. Never report a `hovered:false` reading as a hover result.
   - Hover transitions take ~150ms: wait ~500ms before reading colours.
   - Check every state (rest, hover, focus, selected) and that nothing shifts (height / text top identical).
5. **Always finish with** `.claude/scripts/ds-local-restore.sh`, then restart the dev server again. Confirm `git status` shows no `package.json`/lockfile change.

The install script only checks `package.json`/`pnpm-lock.yaml`; other uncommitted app changes are fine, so **don't `git stash`** around install/restore (popping the stash brings the temporary `file:` dependency back).

Never commit or deploy the app while a `file:` dependency is installed (`ds-status.sh` warns about it).
