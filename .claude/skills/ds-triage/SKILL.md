---
name: ds-triage
description: Sort an app's components against the design system's contribution criteria — which likely belong in @discuss-ds/ui (new component or a change to an existing one), which stay in the app (recipe or snowflake), and which need a closer look — then review the unclear ones, report with reasons, and record the user's decisions so they aren't raised again. Use when the user asks which components should go in the design system, to triage or scan components for the design system, or from a scheduled triage run. Never builds or opens PRs itself; promoted items go through ds-change.
argument-hint: "[repo path, default this repo] [--report-only]"
---

# Triage components for the design system

Request: $ARGUMENTS

The rules come from the design system's contribution criteria, `.context/CONTRIBUTION_CRITERIA.md` in the design-system checkout (`.claude/scripts/ds-repo.sh` prints its path; if the file isn't there yet, `gh api repos/TamyresLucas/Discuss-UI-Storybook/contents/.context/CONTRIBUTION_CRITERIA.md --jq .content | base64 -d`). Read it first: the three levels (design-system component, recipe, snowflake), the checklist and the outcomes.

## 1. Scan (mechanical, no AI)
`.claude/scripts/ds-repo-prepare.sh` (read-only use: if it refuses, use the checkout as it is and say so), then:
`node .claude/scripts/ds-triage-scan.mjs --ds "$(.claude/scripts/ds-repo.sh)"`
For another repo, run it from that repo's root with `--root <its components folder> --app <its src>` (its own `.claude/ds-triage-decisions.json` is used if present). Add `--json` for the full data.
It sorts components into **Likely design system**, **Unclear**, **App-only**, **Already decided**, and lists components whose design-system parts get visual classes through `className` (possible changes to an existing component). Each line shows the signals behind it (`+` points to the design system, `-` to the app).

## 2. Review (AI, only where it helps)
- **Likely design system and Unclear:** read each component and find the closest design-system component (the installed `@discuss-ds/ui` exports, and the design system's stories). Decide one of:
  - **New component** (passes the three proposal points: free of product content, shared need, unique);
  - **Change to X** (close to an existing component: a variant or optional prop);
  - **Already in the design system** (e.g. a local stand-in whose design-system version exists or is merged: the action is to adopt it, `/ds-adopt`, and delete the local copy);
  - **Stays local: recipe** (composes design-system parts with product logic) or **snowflake** (one use, nothing planned).
  The scan's signals are hints, not verdicts: a generic-looking component that carries product copy or product meaning stays local.
- **App-only:** don't read them all; skim the names and open any that look generic despite the score.
- **Restyles:** open each `className` the scan points at. Only a visual override repeated in two or more places, or one that contradicts the component's design (a different colour, radius or size for the same role), is a candidate **change to X**. Layout around a component is the app's business.

## 3. Report
One table: component, verdict, the one-line reason (which criterion), and the next step (`/ds-change …`, `/ds-adopt`, or none). Promoted candidates first. Say how many were scanned, how many you reviewed by hand, and which you didn't open.
Then ask which ones to act on. Never start `/ds-change` from here without the user's go-ahead; several promoted items go to **one** `/ds-change` batch (see its step 0).

## 4. Record decisions
Only for verdicts the user agrees with, add an entry to `.claude/ds-triage-decisions.json`, keyed by the file path the scan prints:
`{ "src/components/ChatPanel.tsx": { "outcome": "stays-local", "level": "recipe", "reason": "…", "date": "YYYY-MM-DD" } }`
Outcomes: `promoted` (sent to the design system), `stays-local` (with `level` recipe or snowflake), `rejected` (should use an existing component instead). A later scan skips decided files; remove an entry to re-triage a file that changed a lot.
Commit the decisions file with its changelog bullet (CLAUDE.md, "Changelog"), then `.claude/scripts/deploy-backlog.sh` (it's not app code, so it never needs a deploy on its own).

## Report-only mode
With `--report-only`, or when started by a scheduled task: do steps 1 to 3, don't ask or record anything, and end with the table so the user can decide later.
