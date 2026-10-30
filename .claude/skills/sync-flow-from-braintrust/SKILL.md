---
name: sync-flow-from-braintrust
description: Bring the Claude doc "Activity Builder: AI prompts, rules and skills" up to date with the prompts as they are saved in Braintrust: compare each saved prompt with the state the doc was last synced to, and for every prompt edited only in Braintrust update its tab, its Flow table and the AI flows tab. Runs every weekday at 10:00 as a local scheduled task, and whenever the user asks to sync the flow or the doc with Braintrust.
---

# Sync the Claude doc with Braintrust

Why: an edit made only in Braintrust (the `prompts-in-braintrust` skill, or someone editing it in Braintrust) never touches the code, so nothing in the repo notices it. This skill is the safety net (user, 2026-10-30): the doc must match what is saved in Braintrust, which is the source of truth. It edits the doc and two repo files only (`docs/ai-flow-sync.json`, `CHANGELOG.md`); never code, never Braintrust, never a tab other than the ones named below.

The doc: https://claude.ai/artifact/BGzH5ycHZorHpNCyp9GuiW (Claude Docs connector, project id `BGzH5ycHZorHpNCyp9GuiW`; read its guide `topic.index` and `topic.editing` first if you have not used the docs tools in this session). Work in `/Users/tamyreslucas/Activity Builder`.

## 1. Check (no AI cost when nothing changed)

```bash
FLOW_SYNC=check pnpm exec vitest run scripts/flow-sync.test.ts --reporter=verbose
```
It compares every saved prompt (text, model, reasoning effort) with `docs/ai-flow-sync.json`, the state the doc was last synced to. "no change since <date>": say so in one line and stop (no edits, no commit). Otherwise each CHANGED, NEW or REMOVED line names a slug, and the new text and settings of what changed are in the folder it prints (`<slug>.txt`, `<slug>.json`). Each line also says **who saved it**: a name and note when it was saved through the `prompts-in-braintrust` script, otherwise Zolin (the check says so: Tamy saves only through the script, and Zolin edits in Braintrust itself; the Braintrust API does not say who, so if Tamy ever edits in the Braintrust UI this is wrong, and the person can correct the Sync log row). **WARNING lines** (for every prompt, every run, until fixed) say an edit in Braintrust would break the app: a `{{{value}}}` the code does not give, stray braces, or a JSON reply field the app reads that the text no longer mentions. Put them first in your report and in the Sync log's Needs review; fixing them is the person's call (never edit Braintrust from here).

## 2. For each changed prompt, update the doc

Find its tab in `src/ai/promptFlows.ts` (`docTab`). Read the tab. The code block on it holds the text as last synced, so compare the new text with it: that diff is what changed.
1. **Text and settings (always):** replace the code block with the new text exactly (a guarded replace, as the doc guide says), and the slug/model table's model and effort rows with the new ones. A prompt that shares a tab (intake-clarify, improve-repair, populate-repair) has its own block there.
2. **Input and Output (when the text says so):** if the new text uses or drops a `{{{value}}}` or section, or changes the reply shape (JSON fields) or a limit it states, fix the tab's Trigger (input) and Output paragraphs and the Flow table's Input row to match. Say only what the text and the code state; read the call site (`calledFrom` in `promptFlows.ts`) when unsure.
3. **Flow rows that depend on the code (Decision, Closes with, If no model answers, Researcher control):** a Braintrust edit cannot change them, but it can make them wrong (a new rule the app does not check, a new reply field the parser ignores). Do not guess: append to the row "Needs review after a Braintrust edit on <date>: <one line on what changed in the text>".
4. **Diagrams:** change a diagram in the AI flows tab only when the edit clearly adds, removes or reorders a step it draws (a new AI call, a different decision). Then change the label by id, or `draft-edit` and publish, as the doc `diagram` guide says. Otherwise leave it and say so in the sync log.
5. **A model or effort change:** update the table, and the Overview or Prompts index row if it shows the model.
6. **NEW prompt (saved in Braintrust, in the code's `PROMPTS`, not yet synced):** its tab exists; do steps 1 to 3. **REMOVED prompt:** do not delete its tab; add "Removed from Braintrust on <date>" at its top and list it for the user. A prompt in Braintrust that is not in `PROMPTS` cannot be seen by the check: if you notice one, report it.

**Editors' notes:** Zolin works in Braintrust with Claude (not Claude Code) and does not touch the repo. He leaves a one-line reason for a change in the **Notes from editors** table on the Working together tab (Date, Prompt, Editor, Why). Read it and, for each changed prompt, use the note of that prompt dated since the last sync in the Sync log row (Why in the change cell); no note means say so ("no note left").

Then add one row per prompt to the **Sync log** table at the end of the AI flows tab (create it with the columns Date, Prompt, Saved by, What changed in Braintrust, Updated, Needs review if it is missing; an existing table without Saved by keeps its columns and you put who in the change cell): the date, the slug, who saved it (from the check), a one-line description of the change, what you updated, and what is left for a person, WARNING lines included.

## 3. Record and commit

Only for the prompts whose doc edits all succeeded:
```bash
FLOW_SYNC=record FLOW_SLUGS=slug-one,slug-two pnpm exec vitest run scripts/flow-sync.test.ts
```
Then add one changelog bullet under today's date, "Claude doc updated, synced from Braintrust: <slugs and what changed in a few words>", and commit **only** `docs/ai-flow-sync.json` and `CHANGELOG.md` (`git add` those two paths; leave anything else in the working tree alone, and if `CHANGELOG.md` already has other uncommitted edits, stage only your line with `git add -p` or skip the commit and say so). No push, no deploy. If a doc edit failed, do not record that slug: the next run tries again. Say which.

## 4. Report

One short message: which prompts changed in Braintrust and what, what you updated in the doc, what needs a person's review (the "Needs review" rows and any diagram you did not touch), and anything that failed. Quiet days: one line.

## Rules
- Braintrust is the source of truth. Never edit a prompt in Braintrust or the code from here; a difference between the code's text and Braintrust's is expected.
- Edit only: the changed prompts' tabs, the AI flows tab's Sync log and diagrams, and (new or removed prompt) the Overview and Prompts index counts.
- The doc is shared: guarded edits, read back what you changed, never overwrite a person's edit (a `guard_mismatch` means read again).
- Scheduled runs have no one to ask: when something is ambiguous, leave it and flag it in the report and the sync log.
