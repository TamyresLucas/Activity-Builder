import type { Finding } from './types'

/** The findings that are notes written by the AI (the wording review, the repeats and coverage checks, the goal and audience review, the message review), as opposed to the built-in rules. */
const AI_RULES = new Set(['QLT-AI', 'QLT-CTX', 'QLT-MERGE', 'QLT-TOPIC', 'QLT-FOCUS', 'QLT-5', 'QLT-OBJGAP', 'QLT-OBJCOMBINE', 'QLT-OBJSPLIT', 'QLT-OBJWORD', 'QLT-BRIEF'])

export const isAiNote = (f: Finding) => AI_RULES.has(f.rule)

/** What a card lists: the AI's notes are only in the Optimize tab (Tamy, 2026-11-06), so a card shows the built-in checks' notes alone. */
export const withoutAiNotes = (findings: Finding[]) => findings.filter((f) => !isAiNote(f))

/** The AI notes among a card's open findings. */
export const aiNotesOn = (findings: Finding[]) => findings.filter(isAiNote)

/** The notes a card's Fix all works through: all of them, the AI's and the built-in checks', except the ones that remove the card itself (a blank or out-of-scope question keeps its own Remove button). */
export const fixableOn = (findings: Finding[]) => findings.filter((f) => f.rule !== 'ERR-2' && f.rule !== 'QLT-5')
