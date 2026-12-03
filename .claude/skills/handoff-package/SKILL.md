---
name: handoff-package
description: Write or update a feature's design handoff for engineers as a tab in the Claude doc "AI guided setup: Design handoff" — scope linked to the PMs' Confluence PRD, the flow, POC scenario links per state, design-system components with story links, behaviour and copy, accessibility, acceptance criteria, open questions and design QA, frozen at a POC deploy tag and a design-system version. Use when the user asks to hand off a feature, prepare or update a handoff, mark a feature ready for dev, or run design QA on a handed-off feature. Never changes the PRD or scope; never builds product code.
argument-hint: "<feature name> [--qa]"
---

# Design handoff for a feature

Request: $ARGUMENTS

**Where it goes:** the Claude doc [AI guided setup: Design handoff](https://claude.ai/artifact/Q9MSs1dwnpN7qAcP7eWiA1) (doc id `bb6cbd54-b7bc-4a48-9d74-e29b31468a66`). Its **Overview** tab holds the fixed parts (sources of truth, port/rebuild/ignore, versions, the feature-tab template, how handoff works, sources) — read it first and follow it; it is the template. Tabs come in two levels: a **parent tab per big feature**, named after its PRD capability (e.g. "Chat-based creation flow"), and **one sub-tab per sub-feature** under it (e.g. "Ask AI comments"). The parent holds what the sub-features share: PRD link and PM, the sub-feature status table, scope, the end-to-end flow, shared components and prompts, accessibility rules and acceptance criteria for every sub-feature, whole-feature open questions, the end-to-end QA pass. A sub-tab keeps the ten sections but writes "See the parent tab" for anything the parent already says, and adds its row to the parent's status table. A request names the sub-feature; find its parent (or create it, placed with a project patch `subtabOf`/`order`) before writing the sub-tab. Use the docs connector (load the `docs` skill / its `guide` first); this doc is shared, so read the tab with `sinceRev` before editing and never overwrite others' edits.

**Why this shape** (specialists, cited in the Overview's Sources): handoff is continuous, not a drop (Friedman, Smashing 2023); the working prototype is the living spec, so link POC states instead of describing screens; specify the states a mockup hides, accessibility and real-world variance (Figma, 2025); map design to code through stories (Storybook, 2022); one consistent spec format so intent isn't a treasure hunt (Curtis, 2023).

**When to run it (token efficiency, Tamy 2026-12-03):** the parent once, when the big feature's shape is stable (its flow and which sub-features it has); a sub-tab once that sub-feature is validated, not for every change while the design moves; updates only when an engineer is about to pick a sub-feature up or something they rely on changes (copy, a state, a component, a PM answer), touching only what moved; `--qa` once per build the engineers deliver, plus one end-to-end pass on the parent when the last sub-feature is in. Never batch everything for the end of the project. If asked to hand off something still changing, say so and suggest waiting until it is validated.

## 1. Gather (read only; the PRD is the PMs')
- **PRD:** find the feature's Confluence PRD with the Atlassian connector (search by feature name; ask the user for the page if not found). Link the section; **never copy scope** and never edit the PRD. Where the POC differs from the PRD, list the difference as an open question for the PM (also check `docs/build-list.md` items marked "Check with the PM").
  The governing pages today are [PRD: AI Interview Setup](https://confluence-voxco.atlassian.net/wiki/spaces/PRD/pages/1302036481/PRD+AI+Interview+Setup) and [Opp Brief: AI Interview, AI Guided Setup](https://confluence-voxco.atlassian.net/wiki/spaces/PRD/pages/1313210375/Opp+Brief+AI+Interview+AI+Guided+Setup). Their criteria are broad and usually don't name a feature (Tamy, 2026-12-03): then link both, say in Scope that the feature is **design-led within the PRD's scope**, treat the tab's acceptance criteria as design's, and make "does the PM agree these criteria?" the PM's open question. Ready for dev waits for that agreement. Read them with the Atlassian connector's `getConfluenceContent` (cloudId `confluence-voxco.atlassian.net`, the page id from the URL); the requirements are under the PRD's Requirements heading, grouped by capability, so cite the group and items the feature serves and list any that the POC contradicts as PM open questions. If the connector can't read Confluence (not granted for the site), link the pages anyway and say you couldn't read them.
- **Versions:** the latest deploy tag (`git describe --tags --match 'deploy-*' --abbrev=0`) and the installed `@discuss-ds/ui` version. The tab is frozen at these.
- **Behaviour:** the area's `docs/architecture/*.md` file (CLAUDE.md table), `docs/decisions.md` entries for the feature, and the code.
- **Components:** which `@discuss-ds/ui` components the feature's files import (story link per component: the design system's Storybook story id) and which app-only parts it uses (`.claude/ds-triage-decisions.json` says recipe or snowflake).
- **AI:** the prompts it calls, by Braintrust slug, from the Claude doc "Activity Builder: AI prompts, rules and skills".

## 2. Scenarios (the states engineers must see)
For each state in the template (happy path, empty, loading, error, long text, another language, narrow screen, plus the feature's own branches) give a way to open it in the POC at the frozen tag: a URL if the POC supports one, else short steps. Open each in the browser and confirm it shows what the tab says. A state you can't reach is an open question, never a guess. If many states need steps, say that scenario URLs in the POC would help (a separate change, only with the user's OK).

## 3. Write the tab
Follow the Overview's ten sections, in order, filling one section per call while the user watches. Flow = a drawn diagram (docs `topic.diagram`); scenarios, components and open questions = tables; acceptance criteria and design QA = `- [ ]` tasks. Facts only from the sources above; a missing fact is an open question with who answers it (PM or design). Mark it **Ready for dev** only when the design is stable and every PRD difference is settled or listed; otherwise **In progress**.
Updating an existing tab: change only what moved, bump its versions, and add a dated line to its change log.

## 4. Design QA (`--qa`)
Check the engineers' build (URL from the user) against the tab: each scenario, each component against its story, each acceptance criterion, the accessibility notes. Tick what passes, add a comment on the tab for each gap, and record the sign-off only when all pass. Never mark QA passed on something you could not open.

## 5. Report
Link the tab, say its status, the versions it is frozen at, and list the open questions by owner. Nothing in this repo changes unless a scenario or doc fix was asked for; if it was, commit with its changelog bullet (CLAUDE.md, "Changelog").
