# CLAUDE.md

Activity Builder: authoring tool for AI-moderated research activities. Derived from (but far smaller than) github.com/TamyresLucas/New-Survey-builder.

## Commands
`pnpm dev` (port 5173) · `pnpm build` (tsc + vite) · `pnpm test` (vitest) · `pnpm lint` (oxlint)

## Architecture
- `src/types.ts` — `Activity`, `Question`. `QuestionKind` mirrors the design system's `QuestionType` (`open-end | select-one | select-multiple | ranking | rating`) so DS icons and nav items map 1:1.
- `src/state/activityReducer.ts` — single reducer for every edit (UI **and** AI). Undo snapshots (max 10) for delete/move/change-kind. `useActivity` autosaves to localStorage (`activity-builder:activity:v1`).
- `src/ai/` — Gemini chat. `tools.ts` declares function tools and `createToolRunner`, which applies tool calls through the same reducer (questions are addressed by 1-based number). `useGeminiChat.ts` runs the tool loop. The model call goes through `api/chat.ts` (a Vercel function, also served by the Vite dev server), which holds the key as `GEMINI_API_KEY` (server-side, never a `VITE_` variable, so it is not in the bundle); the browser only posts the conversation to `/api/chat`. **Fallback rule:** when Gemini can't answer (rate limit incl. the daily one, busy, key rejected, no key) and `OPENROUTER_API_KEY` + `OPENROUTER_MODELS` are set (comma separated, tried in order; the older `QWEN_*` names still work), the same request goes to those models over OpenRouter's OpenAI-compatible API (`server/openrouter.ts` converts the request, tool calls and reply; replies carry `provider: 'openrouter'` and the `model`). **Only free models are ever called** on OpenRouter (ids ending `:free` or `openrouter/free`; anything else is dropped, and with none left the fallback is off). Other rate-limited services fall back too: the free translation service (`src/translate/engine.ts`) hands what it couldn't translate to `/api/chat` (Gemini, then the free OpenRouter models), and the LanguageTool typo check just leaves its own marks out while the local pattern checks keep working.
- `src/intake/system.ts` + `src/intake/flow.ts` — creating an activity (the New activity chat). The system answers by rules and only calls the AI where understanding is needed: a document that doesn't say what the researcher is trying to learn (`inferFromDocument`: goal, audience, name; a PDF goes to the full AI), Auto mode's missing answer options (`proposeOptions`, one call), and free-form requests for changes. Everything else is the system in the AI's voice: the first message is read by rules (`readMessage`: goal wording, question list, audience, settings), questions are parsed and typed by rules (`parseQuestions`), gaps are asked one at a time (`nextAsk`: scale and options in Manual, then goal, then audience), answers are applied by rules (`applyAnswer`), and the reply is the same `Proposal` the chat already renders. `useIntake` drives it through `advanceIntake`.
- `src/translation.ts` + `src/ai/translate.ts` + `src/translate/engine.ts` — the summary's language selector views the activity in another language: `Activity.translations[lang]` holds only the respondent-facing text (welcome/goodbye, question text, options, rating labels), translated by a free service (MyMemory's public API, not AI; split into ≤450-character pieces, cached in localStorage, daily quota) and then editable. The first switch into a language translates everything; later switches only show it. What changed in the written language since (`outOfSync`) is not translated automatically: the card shows a Translate button (`TranslateNotice`, scoped to that question or message). `translatedView` builds what the canvas shows; `routeAction` sends edits made in that view to the translation (adding, removing or reordering options is also applied to the written language, so structure never drifts). Questions, order, types and settings are shared.
- `src/components/` — `TopBar`, `ActivityPanel`, `OutlinePanel`, `Canvas`, `ChatPanel`, `EditQuestionPanel`, `ActivitySummary`, `questions/QuestionBody`.
- Layout (three columns): the outline on the left (its collapse button is left of the label), the canvas, and a right column that shows the activity panel (`ActivityPanel`: Summary / Settings / AI Moderator tabs) or, in its place, the AI chat (the floating AI button at the bottom right opens it; its X returns to the tabs). Selecting a question or the goodbye message replaces the right column's content with its settings drawer (and closes the chat). A collapsed panel leaves no strip: its expand button floats at the canvas's top corner. Header: back arrow, breadcrumb, Design / Launch tabs (Launch is disabled), Export, Preview.

## Design system rules
- Use `@discuss-ds/ui` components; don't hand-roll buttons/inputs/cards. Icons: `@phosphor-icons/react`.
- The DS resets Tailwind's theme scales, so only token utilities exist (`bg-background`, `bg-card`, `text-card-foreground`, `text-muted-foreground`, `border-border`, `text-primary`, `rounded-md`, …). No raw palette colours or arbitrary colour values.
- `text-foreground` is the brand purple; body text is `text-card-foreground`.
- Page background is `bg-background`; `bg-surface` is white.
- The DS has an absolutely-positioned `sr-only` element; the app root uses `overflow-clip` so it can't extend the document.
- Don't `scrollIntoView` (it scrolls ancestors); scroll the container (see `scrollTo` in `App.tsx`).

## Out of scope (intentionally)
Blocks, logic/branching, diagram, blueprint, print, pagination, respondent preview (Preview button is disabled).

## Shipping policy (standing rules, so you don't have to ask each time)
- **One request = one batch.** Do every change in a request together: all app changes, plus all design-system changes on **one** branch / PR / changeset, verified in **one** local install, released **once**, adopted **once**, deployed **once**. Never release or deploy per tweak inside a request.
- **Commit every verified request locally; deploy only on a trigger.** Commits are cheap, deploys are the slow part, so don't deploy after every request. Deploy (and push) when **any** of these is true:
  1. the user says "ship it" / "deploy";
  2. the undeployed work is **big or old**: more than **150 changed lines**, more than **8 files**, **5 or more commits**, or the oldest undeployed commit is **over 24 h** old;
  3. the undeployed work touches a **risky path** (`api/`, `package.json`/lockfile, `vercel.json`/`vite.config`, `src/state/`, or a design-system adoption): ship it **alone**, right away, so a failure is easy to pin down;
  4. the user is wrapping up ("that's all", "done for today") or asks if something is live.
  Before deploying a batch: typecheck, tests and build pass and the visual/behavioural changes were measured in the browser. Then merge the low-risk design-system PR and its release PR (if any), adopt, push, deploy, and report the live URL, the commits included and what was verified.
  After every commit run `.claude/scripts/deploy-backlog.sh` (sizes the work since `origin/main`; prints `DEPLOY` or `HOLD`; thresholds are env-overridable). Report its one-line summary when you hold ("2 commits, +40/-12, holding"). `origin/main` only moves when we ship, so don't push without deploying.
- **Purely cosmetic / copy tweaks** (spacing, labels, moving a control) always wait for a trigger. Never deploy them on their own.
- **Don't ship** when: the user says to hold ("don't deploy", "locally only", "I want to review first"), the request was only a question or exploration, anything failed or couldn't be verified, or the design-system change is not low risk (breaking change, removals/renames, token changes, major version) — then ask first. Additive, backward-compatible **minor** releases the user asked for (a new optional prop) are low risk and ship automatically (approved by the user on 2026-10-06).
- **User override:** "hold" / "locally only" disables triggers 2 and 4 until they say "ship it"; "ship each one" deploys per request.
- Always say plainly what was and wasn't shipped. Merged ≠ published ≠ installed ≠ deployed.

## Workflows (project skills in `.claude/skills/`)
The design system lives in a separate repo (`TamyresLucas/Discuss-UI-Storybook`) and is consumed from npm, so a visual/behaviour change goes through a release before it can reach this app. These skills automate that loop; the fiddly steps are scripts in `.claude/scripts/`.

Skills run when you explicitly ask in chat ("adopt it", "deploy", "make that change in the design system") or via the slash command. A status remark alone ("the PR is merged") only triggers read-only checks and a question. Standing rule: low-risk design-system changes (patch, or additive backward-compatible minor; verified; only `packages/ui` source/tests/stories) are merged and released automatically, including the "Version Packages" PR; breaking/major or anything unusual always asks you first.

| Skill | Use it to |
|---|---|
| `/ds-change <what should change>` | Implement the change in the design-system repo (component + test + story + changeset), verify it in this app with a local build, open the PR, restore the app. Never merges. |
| `/ds-try-local` | Preview an unreleased design-system branch here, then restore. |
| `/ds-status` | See open PRs, published vs installed version, and the last deploy; says the next action. |
| `/ds-adopt [version] [--no-deploy]` | After the release PR is merged: wait for the package, install, fix breakage, verify, commit, push, deploy. |
| `/deploy-app` | Test, build, commit, push and deploy to Vercel production. |

The design-system checkout path is per machine: set it in the git-ignored `.claude/ds-repo.local` (or `$DS_REPO`); `.claude/scripts/ds-repo-prepare.sh` only switches it to `main` when it has no uncommitted or unpushed work.

Gotchas these encode: pnpm blocks brand-new releases until whitelisted in `pnpm-workspace.yaml` (`minimumReleaseAgeExclude`); npm lists a version ~5 min before its tarball is downloadable; pnpm reuses a cached `file:` tarball if its path doesn't change; clear `node_modules/.vite` and restart the dev server after any design-system change; verify visuals by measuring computed styles, hovering by element `ref` rather than coordinates.
Vercel function gotchas (2026-10-16): `api/chat.ts` must import `../server/*.js` (not `.ts`; today `../server/openrouter.js`), or the function crashes on load with `ERR_MODULE_NOT_FOUND` (the site still returns 200, so check `curl -X POST …/api/chat` with a real body after any deploy that touches `api/` or `server/`). After fixing a function's imports deploy with `vercel deploy --prod --yes --force`: the build cache keeps the old compiled `api/chat.js`. Runtime logs: `npx vercel@latest logs --since 10m` (the installed CLI 62 shows none).
Design-system CI gotchas (2026-10-16): the repo's branch protection requires only `check` (the `risk` check was removed from the required list: the deploy-grouping risk assessment is mine, per the shipping policy above, not a CI gate). CI runs on the bot-opened "Version Packages" PR wait for a human to click **Approve and run** in the Actions tab (I can't approve them), and that PR has no changeset, so `check`'s "Changeset present" step must skip `changeset-release/main` (PR #115). A change to `.github/workflows` is flagged high risk by the Risk workflow: ask before merging it. App commits can use design-system props before they are released, but then `tsc`/build fail: ship the adoption and those commits together.
