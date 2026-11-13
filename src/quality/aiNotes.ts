import type { Finding } from './types'
import type { Activity } from '../types'

/** The findings that are notes written by the AI (the wording review, the repeats and coverage checks, the goal and audience review, the message review), as opposed to the built-in rules. */
const AI_RULES = new Set(['QLT-AI', 'QLT-CTX', 'QLT-MERGE', 'QLT-TOPIC', 'QLT-FOCUS', 'QLT-5', 'QLT-OBJGAP', 'QLT-OBJCOMBINE', 'QLT-OBJSPLIT', 'QLT-OBJWORD', 'QLT-BRIEF'])

export const isAiNote = (f: Finding) => AI_RULES.has(f.rule)

/** What a card lists: the AI's notes are only in the Optimize tab (Tamy, 2026-11-06), so a card shows the built-in checks' notes alone. */
export const withoutAiNotes = (findings: Finding[]) => findings.filter((f) => !isAiNote(f))

/** The AI notes among a card's open findings. */
export const aiNotesOn = (findings: Finding[]) => findings.filter(isAiNote)

/** The notes a card's Fix all works through: all of them, the AI's and the built-in checks', except the ones that remove the card itself (a blank or out-of-scope question keeps its own Remove button). */
export const fixableOn = (findings: Finding[]) => findings.filter((f) => f.rule !== 'ERR-2' && f.rule !== 'QLT-5')

/** A question whose wording the AI wrote and nobody has edited since (an edit takes the text out of `inferred`). */
const aiQuestion = (a: Activity, id: string | undefined) => !!id && !!a.questions.find((q) => q.id === id)?.inferred?.includes('text')

/**
 * The AI review does not judge what the AI wrote and nobody has edited since: it was written to the same criteria, and a model reading its own words always finds something new to say (Tamy,
 * 2026-11-12, after a read-and-fix loop never reached zero notes). An AI note stands on a question the AI wrote only once someone edits it, on the goal, audience, objectives, welcome or goodbye
 * only once they are edited (`Activity.aiWritten`), and on the objectives' coverage only once a question or an objective is not the AI's. The built-in checks still read everything.
 */
export function onUneditedAiContent(a: Activity, f: Finding): boolean {
  if (!isAiNote(f)) return false
  const written = new Set(a.aiWritten ?? [])
  const allQuestionsAi = a.questions.length > 0 && a.questions.every((q) => q.inferred?.includes('text'))
  if (f.target === 'goal' || f.target === 'audience' || f.target === 'welcome' || f.target === 'goodbye') return written.has(f.target)
  if (f.target === 'objectives') {
    if (f.rule === 'QLT-OBJWORD' || f.rule === 'QLT-OBJSPLIT') return written.has('objectives')
    // A gap or a pair to combine is about the questions as the AI planned them for its own objectives.
    if (f.rule === 'QLT-OBJGAP' || f.rule === 'QLT-OBJCOMBINE') return written.has('objectives') && allQuestionsAi
    return false
  }
  // A note about a question, and about the one it repeats or overlaps when there is one.
  if (a.questions.some((q) => q.id === f.target)) return aiQuestion(a, f.target) && (!f.related || !a.questions.some((q) => q.id === f.related) || aiQuestion(a, f.related))
  return false
}

