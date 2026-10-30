---
name: keep-docs-lean
description: Add, move or trim documentation in Activity Builder without letting CLAUDE.md grow past its limit (10,000 characters; 35,000 per file in docs/). Use whenever a change needs a new rule, decision or architecture note recorded, when CLAUDE.md or a docs file is near or over its limit, or when asked to split or reorganize CLAUDE.md.
---

# Keep CLAUDE.md small

CLAUDE.md is loaded into every session; the `docs/` files are read only when needed. Limits: **CLAUDE.md 10,000 characters, each `docs/` file 35,000** (`.claude/scripts/check-doc-size.sh`, also run by `.githooks/pre-commit`).

1. **Where does it go?** A rule or detail about one area goes in that area's file: `docs/architecture/{ai-pipeline,intake,translation,research-types,quality-objectives,text-notes-ux,ui-layout}.md`, `docs/shipping.md` or `docs/workflows.md`. **Why** a decision was made, and when, goes in `docs/decisions.md`. A new area gets a new file in `docs/architecture/` and one row in CLAUDE.md's table. Never put detail in CLAUDE.md: at most a one-line pointer.
2. **Keep the dating and the user's name** the way the entries already have them ("user, 2026-10-30").
3. **Moves are verbatim.** Never shorten, merge or drop a rule to make room; move the whole paragraph. Trimming wording is a separate request.
4. **A file over 35,000 characters is split by topic** (not by size), with a pointer line at the top of each part and the table row updated.
5. If the change touches a prompt (text, slug, model or effort) or how a prompt is called (when it runs, guards, validation, fallback), **update the Claude doc yourself in the same piece of work** (standing permission, user 2026-10-30): the prompt's tab and its Flow table, and the diagram in the AI flows tab when a step, decision or fallback changes; follow the `prompts-in-braintrust` skill's After section. If it touches a skill, a rule in CLAUDE.md or `docs/`, or the chat tools, the changelog bullet ends with "Claude doc needs update" and you offer to update it (the Claude doc "Activity Builder: AI prompts, rules and skills", https://claude.ai/artifact/BGzH5ycHZorHpNCyp9GuiW), never unasked.
6. Run `.claude/scripts/check-doc-size.sh`; it must print `Doc sizes OK`. Then add the changelog bullet and commit.
7. If the commit builds (or partly builds) an item in `docs/build-list.md`, mark the item DONE (or PARTLY DONE) and add or extend its `Done in:` line with the commit hash (the item's own commit, so add the hash in a follow-up commit or by amending an unpushed one).
