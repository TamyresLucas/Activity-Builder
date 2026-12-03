---
name: ds-change
description: Make a design-system change that Activity Builder needs — implement it in the Discuss-UI-Storybook repo (component, tests, story, changeset), verify it locally in this app, open the PR, restore the app, and hand back the exact merge steps. Use when the user asks for a change to how a design-system component looks or behaves (e.g. "on hover the border should be 1px") rather than app-level code. Also use, without asking first, when the user asks for a look or behaviour change to an app component that is a local stand-in for (or the same as) a design-system component, so the design system gets the same change (standing permission, Tamy 2026-12-03).
argument-hint: <what should change in the design system>
---

# Change the design system for Activity Builder

Request: $ARGUMENTS

**Automatic follow-through (standing rule, Tamy 2026-12-03):** when the user asks for a look or behaviour change to something that also exists in the design system (a `@discuss-ds/ui` component, or an app file that is a local stand-in for one, e.g. "until the design system's X is released"), do not ask whether to change the design system too: make the app fix, then run this skill in the same turn for the design-system component (batched with any other open design-system work). Ask first only if the change would make the component product-specific, or it is not low risk under the standing rule below. Say in the reply that the design system got the change and link the PR.

An explicit request for a design-system change (or `/ds-change`), or the automatic follow-through above, authorizes: pushing a branch and opening a PR in `TamyresLucas/Discuss-UI-Storybook`.
Merging, publishing and deploying are separate: see the standing rule below. A change that is not low risk is never merged by you.

## 0. Batch, don't release per tweak
Every release costs several minutes of unavoidable waiting (PR merge, the release PR, npm's ~5 min lag before the file is downloadable) plus a full verify + deploy. So:
- If the user gives **several** design-system changes, or a branch for this app is already open, put them on **one branch, one PR, one changeset** and verify them all in **one** local install. Do not release between them.
- Do the **app-only** changes (no design-system involvement) in the same turn; they need no release and ship with the adopt.
- Only release a single tweak on its own if the user says they need it live now.
- Verify locally once. After the release, adopt with a short smoke check of what changed, not a full re-measure of everything.

## 1. Decide where the change belongs
If it is about how a `@discuss-ds/ui` component looks or behaves, it belongs in the design system, not as class overrides in the app. If it needs a *consumer-only* tweak (spacing around a component), do that in the app instead and say so.

**Proposal check (before any code).** Read the design system's contribution criteria: `"$(.claude/scripts/ds-repo.sh)/.context/CONTRIBUTION_CRITERIA.md"` (if the checkout doesn't have it yet, `gh api repos/TamyresLucas/Discuss-UI-Storybook/contents/.context/CONTRIBUTION_CRITERIA.md --jq .content | base64 -d`). For a **new component, variant or prop**, check the three proposal points and say the result in one line each:
1. **Free of product content:** it makes sense with other text and data; no Activity Builder types, state, copy or AI calls. Otherwise it is a *recipe* and stays in the app.
2. **Shared need:** where it is or will be used (two or more places in this app, another product, or a gap the system already plans, such as a `status:todo` placeholder story). A single use with nothing planned is a *snowflake*.
3. **Unique:** the existing component it is closest to. If one is close, propose a variant or optional prop on that component instead of a new one.

If all three pass, go on. If one fails, **stop before step 2**: tell the user which point failed, the level it points to (recipe, snowflake, or "change X instead") and what you'd do instead, and build it only if they say to go ahead anyway. A fix or visual tweak to an existing component skips points 2 and 3, but still must not make the component product-specific. Stories-only and docs-only changes skip the check.
Figma is optional (criterion 4): components are often designed directly in code. If a Figma design exists, cite it in the component's comment and the PR; if not, the Storybook page is the design to review, and the PR links it. Neither blocks the PR, the merge or the release.

## 2. Prepare the DS repo
Run `.claude/scripts/ds-repo-prepare.sh`. It finds the checkout (see `ds-repo.sh`: `$DS_REPO`, then the git-ignored `.claude/ds-repo.local`, then `~/Discuss-UI-Storybook`; the path may contain spaces, always quote it), clones it if missing, and moves it to an up-to-date `main`.
It **refuses without changing anything** if the checkout has uncommitted changes or the current branch has commits not on origin. If it refuses, tell the user what is in the way; never stash, reset or discard their work to get past it.
Then create a branch: `fix/<slug>` (visual/behaviour tweak) or `feat/<slug>` (new API).
This is the user's own working checkout, so after the PR is opened leave it on the feature branch only if they want; otherwise switch back to `main` and say so.
Read the repo's `CLAUDE.md` constraints. The ones that bite:
- **No arbitrary values**: no hex colours, no `[13px]`. Use token utilities (`border-input`, `border-accent-foreground`, `pb-1.25` …). If a token is missing, add it to `packages/tokens` first.
- **Component-first docs**: every change ships with its **test**, **story** and a **changeset** (`.changeset/<slug>.md`, front-matter `"@discuss-ds/ui": patch|minor`, written from the consumer's point of view).
- Hooks go at the top of a component, never inside an `if`.
- Components in `packages/ui/src/components/<Group>/<Name>.tsx`; `cn()` is tailwind-merge, so a later class wins.
- Keep layout stable between states (a thicker border needs matching padding so the text doesn't jump).

## 3. Implement and check in the DS repo (`packages/ui`)
`pnpm exec vitest run` · `pnpm exec oxlint src` · `pnpm exec tsup`.
Update existing tests that pinned old behaviour. One lint error already exists in `InlineEdit.stories.tsx` (`Controlled` story, `useState` in an inline render): do not count it as yours, but say it is pre-existing.

## 4. Verify in the real app
Follow the `ds-try-local` skill (install the working tree → restart dev server → measure each state → **restore**). Report measured values, not impressions. If you could not check something visually, say so.
If the app doesn't render the design-system component yet (it still uses a local stand-in), make the same change in the stand-in so the app matches now, and measure the design-system component on the PR's Vercel Storybook preview (`getComputedStyle` on its story) instead; say that the app itself shows the stand-in until `/ds-adopt`.

## 5. Commit, push, PR
Commit message ends with the trailer from the session's attribution reminder (`Co-Authored-By: …`); the PR body ends with the `🤖 Generated with [Claude Code]` line.
`git push -u origin <branch>` then `gh pr create --base main` with sections: **What**, **Behaviour changes for consumers**, **Checked** (tests count + the measurements). Mention the changeset type.

## 6. Restore and hand back
`.claude/scripts/ds-local-restore.sh`, restart the dev server, confirm `git status` is clean of `package.json`/lockfile changes.
Then tell the user, concretely:
1. Merge PR #N.
2. Click **Approve and run** on the CI run of the **"Version Packages"** PR that the release workflow opens, then merge it (this publishes to npm).
3. Run `/ds-adopt` (or tell you it's published).
State that the live site is **unchanged** until then.

## Merging and releasing: standing rule
The user has authorized merging **low-risk** design-system PRs and publishing the release without asking each time. A change is low risk only if **all** of these hold; otherwise stop and ask:
- The changeset is **patch** (a visual tweak or fix), or **minor** that is purely **additive and backward compatible** and was requested by the user (e.g. a new optional prop; nothing removed, renamed or changed for existing callers). Breaking changes, removals, renames, token changes and `major` always need the user's OK.
- The PR is the one this workflow opened and verified: tests pass, it was measured in the app, and it touches only `packages/ui` source, its tests/stories and its changeset (no token changes, no removals or renames).
- `mergeable` is true and no check is failing.
- The release PR ("Version Packages") only bumps `@discuss-ds/ui` by a **patch** or an additive **minor** and its changelog lists only changesets you have already reviewed. Read its diff before merging.
Merge with `gh pr merge <n> --merge` (the repo uses merge commits). Say what was merged and why it qualified.

After the PR is opened and verified, if it qualifies as low risk you may merge it, wait for the "Version Packages" PR, check it qualifies, merge it once `check` has passed, then continue with the `ds-adopt` steps. If it does not qualify, hand back the merge steps below. Its CI run waits for the user to click **Approve and run** in GitHub Actions (a bot-opened PR; Claude can't approve it): link the user to that run (`gh run list -R TamyresLucas/Discuss-UI-Storybook --branch changeset-release/main`) and wait for their word before checking `check` and merging.
