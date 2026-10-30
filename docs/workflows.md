# Workflows, skills and gotchas

Moved from CLAUDE.md (verbatim). Read before using a project skill or touching the design system, Vercel or deploys.

The design system lives in a separate repo (`TamyresLucas/Discuss-UI-Storybook`) and is consumed from npm, so a visual/behaviour change goes through a release before it can reach this app. These skills automate that loop; the fiddly steps are scripts in `.claude/scripts/`.

Skills run when you explicitly ask in chat ("adopt it", "deploy", "make that change in the design system") or via the slash command. A status remark alone ("the PR is merged") only triggers read-only checks and a question. Standing rule: low-risk design-system changes (patch, or additive backward-compatible minor; verified; only `packages/ui` source/tests/stories) are merged and released automatically, including the "Version Packages" PR; breaking/major or anything unusual always asks you first.

| Skill | Use it to |
|---|---|
| `/ds-change <what should change>` | Implement the change in the design-system repo (component + test + story + changeset), verify it in this app with a local build, open the PR, restore the app. Never merges. |
| `/ds-try-local` | Preview an unreleased design-system branch here, then restore. |
| `/ds-status` | See open PRs, published vs installed version, and the last deploy; says the next action. |
| `/ds-adopt [version] [--no-deploy]` | After the release PR is merged: wait for the package, install, fix breakage, verify, commit, push, deploy. |
| `/deploy-app` | Test, build, commit, push and deploy to Vercel production. |
| `/prompts-in-braintrust` | Change a prompt's text, rule or model directly in Braintrust (show the saved text, edit, save a new version, verify). No commit or deploy. |

The design-system checkout path is per machine: set it in the git-ignored `.claude/ds-repo.local` (or `$DS_REPO`); `.claude/scripts/ds-repo-prepare.sh` only switches it to `main` when it has no uncommitted or unpushed work.

Gotchas these encode: pnpm blocks brand-new releases until whitelisted in `pnpm-workspace.yaml` (`minimumReleaseAgeExclude`); npm lists a version ~5 min before its tarball is downloadable; pnpm reuses a cached `file:` tarball if its path doesn't change; clear `node_modules/.vite` and restart the dev server after any design-system change; verify visuals by measuring computed styles, hovering by element `ref` rather than coordinates.
Deploy smoke test (2026-10-16): a 200 for the page proves nothing: a module-level crash gives a blank page with a 200 (the readability rule once crashed every load because `QualityContext` evaluates a bare activity with no `options`). After every deploy, load the live URL in the browser, check it renders (`[aria-label^="Question title"]` count) and that the console has no new errors from the new bundle. Rules must tolerate a bare activity (`evaluate({questions: [], goal: 'x', audienceDescription: 'x', method: 'ai-interview'})`).
Vercel function gotchas (2026-10-16): `api/chat.ts` must import `../server/*.js` (not `.ts`; today `../server/openrouter.js`), or the function crashes on load with `ERR_MODULE_NOT_FOUND` (the site still returns 200, so check `curl -X POST …/api/chat` with a real body after any deploy that touches `api/` or `server/`). After fixing a function's imports deploy with `vercel deploy --prod --yes --force`: the build cache keeps the old compiled `api/chat.js`. Runtime logs: `npx vercel@latest logs --since 10m` (the installed CLI 62 shows none).
Design-system CI gotchas (2026-10-16): the repo's branch protection requires only `check` (the `risk` check was removed from the required list: the deploy-grouping risk assessment is mine, per the shipping policy above, not a CI gate). CI runs on the bot-opened "Version Packages" PR wait for a human to click **Approve and run** in the Actions tab (I can't approve them), and that PR has no changeset, so `check`'s "Changeset present" step must skip `changeset-release/main` (PR #115). A change to `.github/workflows` is flagged high risk by the Risk workflow: ask before merging it. App commits can use design-system props before they are released, but then `tsc`/build fail: ship the adoption and those commits together.
