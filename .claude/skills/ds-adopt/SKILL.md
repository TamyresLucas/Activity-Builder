---
name: ds-adopt
description: After a design-system release is published, update Activity Builder to it — wait until the version is actually downloadable, install it (handling the pnpm release-age whitelist and the Vite cache), fix breaking changes, drop workarounds the release replaces, verify against the released package, commit, push and deploy to Vercel. Use when the user asks to adopt/update to a published release (e.g. "it's published, go ahead", "adopt 0.3.3"), and as the final step of a design-system change made in the same request, per the shipping policy (docs/shipping.md). If the user only reports a status ("the PR is merged") with no request, run the read-only checks and ask before installing, pushing or deploying.
argument-hint: [version] [--no-deploy]
---

# Adopt a published design-system release

Arguments: $ARGUMENTS (a version like `0.3.2`; default = npm `latest`). `--no-deploy` stops after pushing.

An explicit request to adopt (or `/ds-adopt`) authorizes: updating the dependency, committing and pushing to `main`, and a production deploy (unless `--no-deploy`). If the trigger was only a status update, do steps 1–2 (read-only) and ask before going further. Merging design-system PRs follows the standing rule at the end of this file: low-risk patch releases may be merged and published without asking; anything else needs the user.

1. **Status first**: run `.claude/scripts/ds-status.sh`.
   - If a "Version Packages" PR is still **open**: if it qualifies under the standing rule (patch bump, only reviewed changesets, mergeable), read its diff, merge it (`gh pr merge <n> --merge`) once its required `check` has passed, and continue (if its CI run shows "action required", the user must click **Approve and run** first: link them to the run and wait); otherwise stop and tell the user to merge it. Also, if a qualifying feature/fix PR of ours is still open, the release PR won't exist yet; merge that first under the same rule.
   - If the target version isn't greater than the installed one, say so and stop.
2. **Wait for the tarball, not just the metadata**: `.claude/scripts/ds-wait-release.sh <version>`. npm lists a version ~5 minutes before the file is served (404); installing early fails with `Tarball server returned HTTP 404`. If it times out, tell the user it's registry lag and to retry.
3. **Install**: `.claude/scripts/ds-install-release.sh <version>`.
   It whitelists the version in `pnpm-workspace.yaml` (`minimumReleaseAgeExclude`; pnpm blocks releases that are only minutes old — and `pnpm up --latest` alone says "up to date" from cached metadata, so install by exact version) and clears `node_modules/.vite`.
4. **Read what changed**: `node_modules/@discuss-ds/ui/CHANGELOG.md` for this version. Look for renames/removals (e.g. 0.2.0 renamed `RoleTag` → `Badge`) and behaviour changes. Run `pnpm exec tsc -b` and fix breakage.
5. **Drop superseded app workarounds** the release makes unnecessary (class overrides added only to compensate for the old component), keeping only what is still needed. Don't add new local styling that duplicates the design system.
   **Replace local stand-ins** the release ships: `grep -rnE "until the design system'?s? \`?[A-Za-z]+\`? is released" src` lists them. For each component now exported by `@discuss-ds/ui`, switch every import to it (and to any new slot it comes with), delete the local file, and compare behaviour: a difference the user chose for the stand-in goes to the design system (`/ds-change`, automatic follow-through), or keep the stand-in and say why. Tell the user what was replaced and any difference left.
6. **Restart the dev server** (`preview_list` → `preview_stop` → `rm -rf node_modules/.vite` → `preview_start` `dev`) and `localStorage.clear(); location.reload()` in the page. If `preview_start` says `reused: true`, or step 7 still shows the OLD behaviour, the server is stale: stop it, clear the cache, check `lsof -ti tcp:5173` for a leftover Vite process, and start again. Never report a result you measured on a stale server.
7. **Verify against the released package**, measured in the browser (see `ds-try-local` step 4): the behaviour the user asked for, in every relevant state. Say what you measured.
8. `pnpm test` and `pnpm build` must pass.
9. Add a `CHANGELOG.md` bullet under today's date: `Adopted @discuss-ds/ui <old> to <new>: <what it brings, in the researcher's terms>` (read the release notes or the design-system changeset). Commit with it (`Update @discuss-ds/ui to <v> (<what it brings>)` + the attribution trailer) and push.
10. Unless `--no-deploy`: follow the `deploy-app` skill's deploy + verification steps.
11. Report: installed version, what was verified (with numbers), the commit, the live URL, and the reminder to hard-refresh / "Reset to sample activity".

## Merging and releasing: standing rule
The user has authorized merging **low-risk** design-system PRs and publishing the release without asking each time. A change is low risk only if **all** of these hold; otherwise stop and ask:
- The changeset is **patch** (a visual tweak or fix), or **minor** that is purely **additive and backward compatible** and was requested by the user (e.g. a new optional prop; nothing removed, renamed or changed for existing callers). Breaking changes, removals, renames, token changes and `major` always need the user's OK.
- The PR is the one this workflow opened and verified: tests pass, it was measured in the app, and it touches only `packages/ui` source, its tests/stories and its changeset (no token changes, no removals or renames).
- `mergeable` is true and no check is failing.
- The release PR ("Version Packages") only bumps `@discuss-ds/ui` by a **patch** or an additive **minor** and its changelog lists only changesets you have already reviewed. Read its diff before merging.
Merge with `gh pr merge <n> --merge` (the repo uses merge commits). Say what was merged and why it qualified.
