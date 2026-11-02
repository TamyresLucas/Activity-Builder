# Activity Builder

A small authoring tool for AI-moderated research activities: a welcome message plus questions the AI moderator can follow up on. A much smaller scope than the Survey Builder (no blocks, logic, diagram, blueprint or print).

Built with React 19, Vite, Tailwind v4 and the Discuss design system (`@discuss-ds/ui`, `@discuss-ds/tokens`).

```bash
pnpm install
cp .env.example .env.local   # add BRAINTRUST_API_KEY (server-side, not VITE_) to enable the AI assistant
pnpm dev                     # http://localhost:5173
pnpm test                    # reducer + AI tool tests
pnpm build
```

See [CLAUDE.md](CLAUDE.md) for architecture and conventions.
