---
name: ds-adopt
description: After a design-system release is published, update Activity Builder to it — wait until the version is actually downloadable, install it (handling the pnpm release-age whitelist and the Vite cache), fix breaking changes, drop workarounds the release replaces, verify against the released package, commit, push and deploy to Vercel. Use when the user says a design-system release/Version Packages PR is merged or published, or asks to update/adopt the latest @discuss-ds/ui.
argument-hint: [version] [--no-deploy]
disable-model-invocation: true
---

# Adopt a published design-system release

Arguments: $ARGUMENTS (a version like `0.3.2`; default = npm `latest`). `--no-deploy` stops after pushing.

The user invoking this skill authorizes: updating the dependency, committing and pushing to `main`, and a production deploy (unless `--no-deploy`).

1. **Status first**: run `.claude/scripts/ds-status.sh`.
   - If a "Version Packages" PR is still **open**, stop: the release isn't published until the user merges it. Do not merge it for them.
   - If the target version isn't greater than the installed one, say so and stop.
2. **Wait for the tarball, not just the metadata**: `.claude/scripts/ds-wait-release.sh <version>`. npm lists a version ~5 minutes before the file is served (404); installing early fails with `Tarball server returned HTTP 404`. If it times out, tell the user it's registry lag and to retry.
3. **Install**: `.claude/scripts/ds-install-release.sh <version>`.
   It whitelists the version in `pnpm-workspace.yaml` (`minimumReleaseAgeExclude`; pnpm blocks releases that are only minutes old — and `pnpm up --latest` alone says "up to date" from cached metadata, so install by exact version) and clears `node_modules/.vite`.
4. **Read what changed**: `node_modules/@discuss-ds/ui/CHANGELOG.md` for this version. Look for renames/removals (e.g. 0.2.0 renamed `RoleTag` → `Badge`) and behaviour changes. Run `pnpm exec tsc -b` and fix breakage.
5. **Drop superseded app workarounds** the release makes unnecessary (class overrides added only to compensate for the old component), keeping only what is still needed. Don't add new local styling that duplicates the design system.
6. **Restart the dev server** (`preview_list` → `preview_stop` → `preview_start` `dev`) and `localStorage.clear(); location.reload()` in the page.
7. **Verify against the released package**, measured in the browser (see `ds-try-local` step 4): the behaviour the user asked for, in every relevant state. Say what you measured.
8. `pnpm test` and `pnpm build` must pass.
9. Commit (`Update @discuss-ds/ui to <v> (<what it brings>)` + the attribution trailer) and push.
10. Unless `--no-deploy`: follow the `deploy-app` skill's deploy + verification steps.
11. Report: installed version, what was verified (with numbers), the commit, the live URL, and the reminder to hard-refresh / "Reset to sample activity".
