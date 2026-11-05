---
name: prompts-in-braintrust
description: Change what the app's AI is told or which model answers, directly in Braintrust — a prompt's text or rules, its model or reasoning effort, or a new prompt. Use whenever the user asks to change, tune, fix, add or review a prompt, a rule inside a prompt, the wording the AI follows, or the model a prompt runs on (including "make the AI stop doing X", "add a rule to the wording review", "use a cheaper model for Y"). Prompt changes are made in Braintrust, not in the code; the code is only touched when the values a prompt takes or the reply shape a parser reads change. Not for code changes to parsers, checks or the interface.
---

# Change prompts in Braintrust

The prompts are managed in Braintrust (user, 2026-10-29). The server reads each saved prompt by slug when `BRAINTRUST_API_KEY` is set (`server/prompts.ts`, cached for a minute) and uses its saved model, so **a change saved in Braintrust is live within a minute, with no commit and no deploy**. The text in `src/ai/` is only the fallback (used when Braintrust cannot be reached or has no such prompt) and the seed for a prompt that does not exist there yet. Do not make a behaviour change in the code's prompt text: it would not reach the app.

The 22 prompts, their slugs and the values each takes (`{{{value}}}` and `{{#section}}` tags) are in `src/ai/promptRegistry.ts`; each prompt's model and reasoning effort when it was pushed are in `MODEL_SETTINGS` there. The project is `BRAINTRUST_PROJECT_NAME` (default "AI Guided Setup - AI Interviews"). The key is `BRAINTRUST_API_KEY` in `.env.local`: never print it, never ask the user to paste it in chat. If it is missing, give them the hidden-input command: `cd "/Users/tamyreslucas/Activity Builder" && { [ -z "$(tail -c1 .env.local)" ] || echo >> .env.local; } && read -rs "K?Braintrust API key: " && echo && printf 'BRAINTRUST_API_KEY=%s\n' "$K" >> .env.local && unset K`.

The tool is `scripts/braintrust-prompt.test.ts` (a vitest file that does nothing unless `PROMPT_ACTION` is set), run with `pnpm exec vitest run scripts/braintrust-prompt.test.ts`.

**A writing model per prompt (decided 2026-11-04):** a prompt's metadata may hold `writing_model` and `writing_effort`; the server uses them instead of the saved model for a call the app marks as writing plan content (today only `intake-agent`: its turns that write the goal, objectives or questions, see `turnWrites` in `src/intake/agent.ts`), so the saved model can be the cheaper default. `set` keeps them through a save; `PROMPT_WRITING_MODEL` and `PROMPT_WRITING_EFFORT` set them, `show` prints them. Without them every call runs on the saved model, as before.

## 1. Find the prompt and see where things stand

- Which prompt? Match the request to a slug in `promptRegistry.ts` (its `description` says where it is used). A rule that appears in several prompts (for example the spelling rule, the card header rule, the character limits) lives inside each of them: change each one that has it. Read them with `show` and search the text.
- `PROMPT_ACTION=status pnpm exec vitest run scripts/braintrust-prompt.test.ts --reporter=verbose` lists every prompt with its saved model and reasoning effort, and whether its text is the code's, was **edited in Braintrust** (differs from the code: that is normal now), or is missing. It also warns when a saved prompt uses a value the code does not give.
- Say what you found before changing anything.

## 2. Change the text

1. `PROMPT_ACTION=show PROMPT_SLUG=<slug> PROMPT_OUT=<scratchpad file> pnpm exec vitest run scripts/braintrust-prompt.test.ts` writes the **saved** text (not the code's) to a file. Always start from the saved text: someone may have edited it in Braintrust. `show` also prints the **version** of what you are reading (`PROMPT_BASE`), who saved it when it was saved through this script, and WARNING lines if the saved text would break the app.
2. Edit that file. Keep every `{{{value}}}` and `{{#section}}…{{/section}}` tag the prompt has, and use no other value: the code fills in only the values in the registry's template for that slug. Use only triple braces for values (Braintrust escapes quotes in double braces). Keep the reply-shape lines (the `Reply with JSON only: {…}` part) as they are unless the parser changes too (see 4): the code reads exactly those fields.
3. Show the user the change (a short before and after of the lines that changed) before saving, unless they already gave the exact text.
4. `PROMPT_ACTION=set PROMPT_SLUG=<slug> PROMPT_FILE=<file> PROMPT_BASE=<version from show> PROMPT_NOTE="<why, one line>" pnpm exec vitest run scripts/braintrust-prompt.test.ts` saves a new version. It refuses a value the code does not give and stray braces, and reads the prompt back to check it. The earlier version stays in Braintrust's history, so a change can be undone from there (or by `set` with the old text). **Two people edit these prompts (Zolin and Tamy):** `set` refuses without `PROMPT_BASE`, and refuses when the prompt was saved by someone else since that version (it says who and when): read it again with `show`, merge their change into your text and set again; `PROMPT_BASE=latest` skips the check, only on an explicit request. The save records who and why (`PROMPT_BY`, default "Claude for Tamy", and the note) so the Sync log and `status` can say who changed what.

## 3. Change the model or reasoning effort

`PROMPT_ACTION=set PROMPT_SLUG=<slug> PROMPT_MODEL=<model> PROMPT_EFFORT=<none|low|medium|high> pnpm exec vitest run scripts/braintrust-prompt.test.ts` (no `PROMPT_FILE`: the text stays as saved). Models are the ones Braintrust's proxy offers; prices per 1M tokens (input / output) at the time of writing: `gpt-6-luna` $0.10 / $0.50, `gpt-6.1-terra` $1 / $5, `gpt-6-sol` $2 / $10. Do not save a temperature: the reasoning models reject it. To compare models on this app's own functions, `EVAL_MODELS=1 EVAL_TASKS=<ids> EVAL_REPEATS=3 pnpm exec vitest run scripts/eval-models.test.ts` (see the file's header); it spends API credit, so say so first.

## 4. Verify, then report

- `CHECK_MANAGED=1 pnpm exec vitest run scripts/check-managed.test.ts --reporter=verbose` asks every managed prompt through the server's own path and shows the model that answered. For a behaviour change, also run the app function it affects (or the matching `EVAL_TASKS` task) and look at the result.
- Record it, because a prompt edit changes behaviour and leaves nothing in git: add a `CHANGELOG.md` bullet under today's date (`Prompt <slug> edited in Braintrust: <what changed, in one sentence>; model <model>, effort <effort>`), commit only that file (`Prompt <slug>: <what changed>` + the attribution trailer) and do not deploy (nothing in the app changed; the shipping policy's triggers still count it as docs only).
- Report: the slug, what changed (before and after), the model and effort now saved, how it was checked, and that it is live within a minute with nothing to deploy (the changelog line is the only commit).

## When the code does change

Only when something a prompt depends on changes, and then Braintrust and the code change together:
- **A value a prompt takes** (a new `{{{value}}}` or section, or one removed): the call site in `src/ai/` passes `vars`, and the template in the code gets the same tag (`promptRegistry.test.ts` checks the code's templates render the text the code sends). Update Braintrust with `set` after the code is committed.
- **The reply shape a parser reads** (a field added to or dropped from the JSON): change the parser and the shape lines in the code, update the prompt in Braintrust with the same lines, and add a test with a hand-written model answer.
- **A new prompt:** add it to `PROMPTS` and `MODEL_SETTINGS` in `promptRegistry.ts`, pass `{ slug, vars }` at its `askJson` call site, then `PUSH_PROMPTS=1 pnpm exec vitest run scripts/push-prompts.test.ts` (it creates only the prompts that are missing). Run the tests, commit, and deploy as the shipping policy says (a call-site change is code).
- Never run `PUSH_PROMPTS=force`: it replaces what is in Braintrust with the code's text, losing every edit made there. Only on an explicit request, and say that is what it does.

The code's fallback text will drift from Braintrust: that is expected and not a bug. Mention it only if Braintrust is likely to be unreachable for long.

## After: the flow in the Claude doc is updated in the same piece of work (standing rule, user 2026-10-30)

The Claude doc "Activity Builder: AI prompts, rules and skills" (https://claude.ai/artifact/BGzH5ycHZorHpNCyp9GuiW) shows how each prompt works: its tab holds a copy of the saved Braintrust text, slug and model (Braintrust is the source of truth; the copy is as of its last update), and a **Flow** table (Pattern, Opens when, Input, Decision, Closes with, If no model answers, Researcher control), and the **AI flows** tab draws the journeys as diagrams. Any change to a prompt (text, rule inside it, model or effort, a new prompt, a removed one) or to how it is called (when it runs, a guard, validation, a retry, the fallback) **must update the doc before the work is reported done, without asking**:
1. Replace the text copy and the slug/model table on the prompt's tab with what `show` now prints.
2. Re-read the prompt's Flow table against the new text and the code that calls it (`src/ai/`, `server/`); fix every row that is no longer true (a new input variable, a different reply shape, a new guard, a different fallback). Pattern names: Routing, Prompt chaining, Parallelization, Evaluator-optimizer, Tool loop, Guardrail, Human in the loop, Fallback chain.
3. If a step, decision or fallback changed, redraw the diagram in the AI flows tab that shows it (follow the doc `diagram` guide: change the label by id for a word, `draft-edit` for a small change, then publish).
4. A new or removed prompt: add or remove its tab, its Prompts index row, its entry in `src/ai/promptFlows.ts` (the test `promptFlows.test.ts` fails until every prompt in `PROMPTS` has one) and the counts on the Overview.
5. Record the sync state so the weekday sync does not redo this: `FLOW_SYNC=record FLOW_SLUGS=<slug> pnpm exec vitest run scripts/flow-sync.test.ts` (updates `docs/ai-flow-sync.json`).
6. Changelog line: what changed and "Claude doc updated". Commit that line (and `docs/ai-flow-sync.json`, and any `promptFlows.ts` change); still no deploy for a prompt text change.
