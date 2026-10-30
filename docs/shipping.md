# Shipping policy

Moved from CLAUDE.md (verbatim). Read before committing, deploying or reporting what shipped.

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
