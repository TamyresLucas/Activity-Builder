---
name: deploy-app
description: Deploy Activity Builder to Vercel production — typecheck, test, build, commit and push any pending work, run the production deploy, and confirm the live URL responds. Use when the user asks to deploy / ship / push it live, and also at the end of any request that changed the app once it is verified, per the shipping policy in CLAUDE.md (unless the user said to hold or the request was only a question). Not for a mere question about whether something is live (that is ds-status).
---

# Deploy Activity Builder

An explicit request to deploy (or `/deploy-app`), or the shipping policy in CLAUDE.md applying at the end of a verified request, authorizes a **production** deploy of this project (`tamyresdiscuss/activity-builder`, alias https://activity-builder-blush.vercel.app). If the request was ambiguous (a status remark, a question), confirm before pushing or deploying. If the user said to hold, don't deploy.

1. Refuse if `package.json` has a `file:` dependency (a local design-system tarball): run `.claude/scripts/ds-local-restore.sh` first.
2. `pnpm exec tsc -b`, `pnpm test`, `pnpm build` must pass. Report failures; don't deploy over them.
3. If there are uncommitted changes, commit them with a descriptive message + the attribution trailer. Push to `origin main` (this project commits straight to `main`).
4. Deploy: run `vercel deploy --prod --yes > /tmp/vercel.log 2>&1 &` (project is linked; CLI logged in) and poll the log until it shows `Aliased` (normally ~15-25 s). Capture the `Production` and `Aliased` URLs. Do **not** use `timeout` (macOS has no such command; it silently does nothing) and do not pipe the deploy through `head`/`grep` in the foreground.
   **If it sits at "Building…" / status `UNKNOWN` for more than ~2 minutes** (this happened once and queued every later deploy behind it):
   1. `vercel alias ls` and confirm which deployment the live alias serves; never remove that one.
   2. `vercel ls` to list the `UNKNOWN` ones; `vercel remove <their urls> --yes` (only the stuck ones you created).
   3. Deploy again. Don't pile up retries while one is still pending.
5. Confirm: `curl -s -o /dev/null -w '%{http_code}' https://activity-builder-blush.vercel.app` → `200`. (The `-tamyresdiscuss` URL redirects to login — that is expected, not a failure.)
6. Report the URL and commit. Remind the user that GitHub pushes do **not** auto-deploy (no GitHub connection on their Vercel account), and to hard-refresh; stale saved sample data can be reset from the activity-name menu → "Reset to sample activity".
