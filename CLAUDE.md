# CLAUDE.md

Activity Builder: authoring tool for AI-moderated research activities. Derived from (but far smaller than) github.com/TamyresLucas/New-Survey-builder.

## Commands
`pnpm dev` (port 5173) · `pnpm build` (tsc + vite) · `pnpm test` (vitest) · `pnpm lint` (oxlint)

## Architecture
Core files (the rest is in `docs/architecture/`, read the file for the area you are about to change, not all of them):
- `src/types.ts` — `Activity`, `Question`. `QuestionKind` mirrors the design system's `QuestionType` (`open-end | select-one | select-multiple | ranking | rating`) so DS icons and nav items map 1:1.
- `src/state/activityReducer.ts` — single reducer for every edit (UI **and** AI). Undo snapshots (max 10) for delete/move/change-kind. `useActivity` autosaves to localStorage (`activity-builder:activities:v3`).

| Area | Read first |
|---|---|
| `src/ai/`, `api/chat.ts`, `server/`: AI chat and tools, Braintrust prompts and models (the only provider), rules when no model answers | [docs/architecture/ai-pipeline.md](docs/architecture/ai-pipeline.md) |
| `src/intake/`: the New activity chat, Auto and Manual, guardrails | [docs/architecture/intake.md](docs/architecture/intake.md) |
| `ScratchSetup.tsx`, `src/scratch*.ts`: Create from scratch | [docs/architecture/scratch.md](docs/architecture/scratch.md) |
| `src/ai/attachedFile.ts`, `src/scratchImport.ts`, `src/importRecap.ts`: attached files, Start from a file | [docs/architecture/files.md](docs/architecture/files.md) |
| `src/translation.ts`, `src/translate/`: the summary's language selector | [docs/architecture/translation.md](docs/architecture/translation.md) |
| `src/researchTypes.ts`: research methods, populate from a method, perfectStudy, improveContent, the Inferred tag | [docs/architecture/research-types.md](docs/architecture/research-types.md) |
| `src/quality/`: severities, learning objectives, audience profile, repetition guardrails | [docs/architecture/quality-objectives.md](docs/architecture/quality-objectives.md) |
| Notes on the text, Fix/Apply, Quality check bar, chat click messages, Shorten, stat cards | [docs/architecture/text-notes-ux.md](docs/architecture/text-notes-ux.md) |
| `src/components/`, chat conversations, three-column layout | [docs/architecture/ui-layout.md](docs/architecture/ui-layout.md) |

## Design system rules
- Use `@discuss-ds/ui` components; don't hand-roll buttons/inputs/cards. Icons: `@phosphor-icons/react`.
- Building from a screenshot of another product or any new UI: map each element to a design-system primitive first, compose the rest, never restyle to copy the other look; a new generic element goes through `/ds-change` (procedure in [ui-layout.md](docs/architecture/ui-layout.md), "primitives first").
- A look or behaviour change asked for a component that also exists in the design system (a DS component, or a local stand-in for one) is made in the design system too, **without asking** (standing permission, Tamy 2026-12-03): run `/ds-change` in the same turn, batched, besides the app fix. Ask only if it would make the DS component product-specific or isn't low risk.
- The DS resets Tailwind's theme scales, so only token utilities exist (`bg-background`, `bg-card`, `text-card-foreground`, `text-muted-foreground`, `border-border`, `text-primary`, `rounded-md`, …). No raw palette colours or arbitrary colour values.
- `text-foreground` is the brand purple; body text is `text-card-foreground`.
- Page background is `bg-background`; `bg-surface` is white.
- The DS has an absolutely-positioned `sr-only` element; the app root uses `overflow-clip` so it can't extend the document.
- Don't `scrollIntoView` (it scrolls ancestors); scroll the container (see `scrollTo` in `App.tsx`).

## Out of scope (intentionally)
Blocks, logic/branching, diagram, blueprint, print, pagination. (Preview opens the study in the Respondent Experience, in a new tab: `src/respondentPreview.ts`.)

## Shipping policy
Full rules in [docs/shipping.md](docs/shipping.md); read it before committing or deploying. In short: one request = one batch; commit every verified request locally and run `.claude/scripts/deploy-backlog.sh`; deploy only on a trigger (user says ship/deploy, the work is big or old, it touches a risky path, or the user is wrapping up); never deploy when the user said to hold, when something failed or wasn't verified, or for a risky design-system change. Always say plainly what was and wasn't shipped.

## Workflows (shared plugins, not project skills)
All skills come from the shared plugins repo [Discuss-AI-DesignOps](https://github.com/TamyresLucas/Discuss-AI-DesignOps), installed in `.claude/settings.json`; this repo's values are in `.claude/{ds-workflow,dev-handoff,deploy,braintrust}.json` and its rules for them in [docs/skill-notes.md](docs/skill-notes.md). No skills in `.claude/skills/`: a new or changed skill goes to that repo, generic (rule in [docs/workflows.md](docs/workflows.md), with the gotchas). Skills run when the user explicitly asks or via the slash command.

| Skill | Use it to |
|---|---|
| `/ds-change <what should change>` | Check it against the design system's contribution criteria (stops if it fails), then implement the change in the design-system repo (component + test + story + changeset), verify it in this app with a local build, open the PR, restore the app. Merges and releases only under the low-risk standing rule; runs on its own for a change to a design-system-backed component. |
| `/ds-triage [repo] [--report-only]` | Sort an app's components against the design system's contribution criteria (likely design system, unclear, app-only), review the unclear ones and record decisions. Never builds; promoted items go through `/ds-change`. |
| `/ds-try-local` | Preview an unreleased design-system branch here, then restore. |
| `/ds-status` | See open PRs, published vs installed version, and the last deploy; says the next action. |
| `/ds-adopt [version] [--no-deploy]` | After the release PR is merged: wait for the package, install, fix breakage, verify, commit, push, deploy. |
| `/ds-publish-claude-design [version]` | Republish the Claude Design system from a release; runs at the end of `/ds-adopt`. |
| `/deploy-app` | Test, build, commit, push and deploy to Vercel production. |
| `/prompts-in-braintrust` | Change a prompt's text, rule or model directly in Braintrust (show the saved text, edit, save a new version, verify). No commit or deploy. |
| `/dev-handoff-doc <sub-feature> [--qa]` | Write or update a feature's engineer handoff as a sub-tab in the Claude doc [AI guided setup: Design handoff](https://claude.ai/artifact/Q9MSs1dwnpN7qAcP7eWiA1) (links the PMs' Confluence PRD, never edits it), or run design QA on it. |
| `/keep-docs-lean` | Add or move documentation without growing CLAUDE.md past its limit. |
| `/sync-flow-from-braintrust` | Bring the Claude doc up to date with prompts edited only in Braintrust. Runs as a local scheduled task every weekday at 10:00 (see docs/workflows.md). |

## Changelog (standing rule, user 2026-10-30)
Every commit adds its entry to `CHANGELOG.md` **in that same commit**: one past-tense bullet under today's `## YYYY-MM-DD` (add the section at the top if missing), saying what the researcher or the app now does, no hash (a commit can't name its own). One bullet per commit of a request. Entries before 2026-10-30 were generated from `git log`, with hashes; don't rewrite old ones. The `.githooks/pre-commit` hook blocks a commit that doesn't stage `CHANGELOG.md` (`SKIP_CHANGELOG=1` to bypass, rarely). Three more records, each written by the skill that does the work: **deploys** (`deploy-app` tags `deploy-YYYY-MM-DD[-n]` and adds a "Deployed" line to the changelog), **prompt edits in Braintrust** (`prompts-in-braintrust` adds a changelog line and commits it), **design-system adoptions** (`ds-adopt` writes the version and what it brought). **Claude doc:** the Claude doc "Activity Builder: AI prompts, rules and skills" (https://claude.ai/artifact/BGzH5ycHZorHpNCyp9GuiW) indexes the prompts, rules, chat tools and project skills; **a change to a prompt (its text in Braintrust or the code, slug, model or effort) or to how it is called (when it runs, its guards, its validation or fallback) always updates the doc in the same piece of work, standing permission (user, 2026-10-30): the prompt's tab and its Flow table, and the diagram in the AI flows tab when a step, decision or fallback changes (`prompts-in-braintrust` and `keep-docs-lean` say how; `src/ai/promptFlows.ts` and its test fail until every prompt has a flow); the changelog bullet says "Claude doc updated".** A change to a skill, a rule in CLAUDE.md or `docs/`, or the chat tools adds "Claude doc needs update" to its bullet and the doc is brought up to date when the user agrees (it is shared). **Why** a decision was made goes in `docs/decisions.md` (dated, with who asked); CLAUDE.md and the docs keep the rule, not the history.

## Keep this file small (standing rule, user 2026-10-30)
CLAUDE.md is loaded into every session, so it stays **at or under 10,000 characters**, and each file in `docs/` at or under 35,000. New detail goes in a topic file (`docs/architecture/`, `docs/shipping.md`, `docs/workflows.md`), with at most a one-line pointer here. `.claude/scripts/check-doc-size.sh` checks the limits and the `pre-commit` hook runs it; run it before committing doc changes. Follow `/keep-docs-lean` when adding or moving documentation. Moves are verbatim: never shorten or drop a rule to fit.

## Pending design changes
`docs/build-list.md` lists the changes to make from the design specs (Oct 19, 2026), per file, with what is Decided, Recommended or needs a Check with the PM before building. The Confluence PRD is the source of truth for scope. Each built item has a `Done in:` line with its commit hashes, added by whoever builds it. Read it before changing the quality rules, probes, question types, messages, research type or intake.
