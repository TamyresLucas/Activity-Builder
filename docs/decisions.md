# Decisions

Why things are the way they are, newest first. One entry per decision: date, who asked, what, why. The rule itself lives in CLAUDE.md or the topic file it concerns; the changelog says what changed. Add an entry whenever a request settles a choice that someone might later question.

## 2026-10-30
- **Changelog, size limits and records of what ships** (user): `CHANGELOG.md` gets an entry in every commit; CLAUDE.md stays at or under 10,000 characters (it was 58,924, past the point where it is a cost in every session) with detail in `docs/`; deploys are tagged; prompt edits in Braintrust and design-system adoptions leave a changelog line. Why: git history alone did not say what was live, prompt edits left no trace in the repo, and the reasons for decisions were buried in one long file.
