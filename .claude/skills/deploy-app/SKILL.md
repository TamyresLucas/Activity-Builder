---
name: deploy-app
description: Deploy Activity Builder to Vercel production — typecheck, test, build, commit and push any pending work, run the production deploy, and confirm the live URL responds. Use when the user says "deploy", "ship it" or "push it live".
disable-model-invocation: true
---

# Deploy Activity Builder

The user invoking this skill authorizes a **production** deploy of this project (`tamyresdiscuss/activity-builder`, alias https://activity-builder-blush.vercel.app).

1. Refuse if `package.json` has a `file:` dependency (a local design-system tarball): run `.claude/scripts/ds-local-restore.sh` first.
2. `pnpm exec tsc -b`, `pnpm test`, `pnpm build` must pass. Report failures; don't deploy over them.
3. If there are uncommitted changes, commit them with a descriptive message + the attribution trailer. Push to `origin main` (this project commits straight to `main`).
4. `vercel deploy --prod --yes` (project is already linked; the CLI is logged in). Capture the `Production` and `Aliased` URLs.
5. Confirm: `curl -s -o /dev/null -w '%{http_code}' https://activity-builder-blush.vercel.app` → `200`. (The `-tamyresdiscuss` URL redirects to login — that is expected, not a failure.)
6. Report the URL and commit. Remind the user that GitHub pushes do **not** auto-deploy (no GitHub connection on their Vercel account), and to hard-refresh; stale saved sample data can be reset from the activity-name menu → "Reset to sample activity".
