# CLAUDE.md

Activity Builder: authoring tool for AI-moderated research activities. Derived from (but far smaller than) github.com/TamyresLucas/New-Survey-builder.

## Commands
`pnpm dev` (port 5173) · `pnpm build` (tsc + vite) · `pnpm test` (vitest) · `pnpm lint` (oxlint)

## Architecture
- `src/types.ts` — `Activity`, `Question`. `QuestionKind` mirrors the design system's `QuestionType` (`open-end | select-one | select-multiple | ranking | rating`) so DS icons and nav items map 1:1.
- `src/state/activityReducer.ts` — single reducer for every edit (UI **and** AI). Undo snapshots (max 10) for delete/move/change-kind. `useActivity` autosaves to localStorage (`activity-builder:activity:v1`).
- `src/ai/` — Gemini chat. `tools.ts` declares function tools and `createToolRunner`, which applies tool calls through the same reducer (questions are addressed by 1-based number). `useGeminiChat.ts` runs the tool loop. Key: `VITE_GEMINI_API_KEY` (client-side, prototype only).
- `src/components/` — `TopBar`, `OutlinePanel`, `Canvas`, `ChatPanel`, `EditQuestionPanel`, `ActivitySummary`, `questions/QuestionBody`.
- Layout: left panel toggles outline ↔ chat; selecting a question replaces the summary column with the Edit Question drawer.

## Design system rules
- Use `@discuss-ds/ui` components; don't hand-roll buttons/inputs/cards. Icons: `@phosphor-icons/react`.
- The DS resets Tailwind's theme scales, so only token utilities exist (`bg-background`, `bg-card`, `text-card-foreground`, `text-muted-foreground`, `border-border`, `text-primary`, `rounded-md`, …). No raw palette colours or arbitrary colour values.
- `text-foreground` is the brand purple; body text is `text-card-foreground`.
- Page background is `bg-background`; `bg-surface` is white.
- The DS has an absolutely-positioned `sr-only` element; the app root uses `overflow-clip` so it can't extend the document.
- Don't `scrollIntoView` (it scrolls ancestors); scroll the container (see `scrollTo` in `App.tsx`).

## Out of scope (intentionally)
Blocks, logic/branching, diagram, blueprint, print, pagination, respondent preview (Preview button is disabled).
