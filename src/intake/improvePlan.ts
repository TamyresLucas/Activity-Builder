import type { Proposal } from '../ai/intake'
import type { IntakeMode } from '../ai/intake'
import type { Who } from '../ai/improve'
import { statesAsWritten } from './asWritten'
import { MIN_OBJECTIVES, objectivesOf, type Activity } from '../types'

/**
 * What improve-content is asked to look at when a study is created. What the AI had to write itself (the goal and learning objectives the researcher didn't state, or picked from its draft) is written well in any mode, with nothing to
 * go back to. Questions the AI drafted in the chat were written to the rules then and are not reviewed again (user, 2026-11-09). What the researcher brought is reviewed too, unless they said to build it as written: in Auto a minor change is applied (the original is kept behind an Inferred tag) and a major one waits for their
 * answer; in Manual every change waits (`suggest`), and only when they brought questions. A blank study filled from its type was written by the AI to the same checks already.
 */
export function improveWho(created: Activity, proposal: Proposal, said: string, mode: IntakeMode, fromTemplate: boolean): Who {
  const asWritten = !!proposal.asWritten || statesAsWritten(said)
  const aiWrote = new Set<string>(proposal.inferredBrief ? (proposal.inferredFields ?? ['goal', 'objectives']) : [])
  // Objectives picked from the ones the AI drafted are its wording too.
  if (proposal.objectivesPicked) aiWrote.add('objectives')
  const who: Who = { record: [], silent: [], suggest: [] }
  const theirs: Who['record'] = []
  for (const field of ['goal', 'objectives'] as const) {
    if (aiWrote.has(field)) who.silent.push(field)
    else if (!(field === 'objectives' && !objectivesOf(created).length)) theirs.push(field)
  }
  if (!fromTemplate) {
    // A question the AI drafted in the chat (Inferred text) was written to the rules when it was drafted: it is not reviewed again (user, 2026-11-09).
    for (const q of created.questions) if (q.text.trim() && !q.inferred?.includes('text')) theirs.push(`q:${q.id}`)
    if (proposal.welcome?.trim()) theirs.push('welcome')
    if (proposal.goodbye?.trim()) theirs.push('goodbye')
  }
  if (!asWritten) {
    if (mode === 'review') who.record.push(...theirs)
    else if (created.questions.length && !fromTemplate) who.suggest!.push(...theirs)
  }
  // Fewer than two learning objectives is never left, whoever the objectives are: the AI writes the others, as a change that is applied (not one the researcher could decline).
  if (objectivesOf(created).length < MIN_OBJECTIVES) {
    who.record = who.record.filter((t) => t !== 'objectives')
    who.suggest = who.suggest!.filter((t) => t !== 'objectives')
    if (!who.silent.includes('objectives')) who.silent.push('objectives')
  }
  return who
}

const numbered = (n: number[]) => (n.length === 1 ? `question ${n[0]}` : `questions ${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`)

/**
 * What the chat says once Improve it has improved the plan's questions, from what actually changed (Tamy, 2026-11-13: the assistant's reply, written before the improvement ran, said the
 * questions stayed as written while two were reworded). `changed` and `added` are question numbers in the plan.
 */
export function improvedNote(changed: number[], added: number[]): string {
  if (!changed.length && !added.length) return 'Your questions already work in an AI interview, so I kept their wording.'
  const parts = [changed.length ? `improved ${numbered(changed)}` : '', added.length ? `added ${numbered(added)}` : ''].filter(Boolean).join(' and ')
  const one = changed.length + added.length === 1
  // No mention of an Inferred tag: the plan no longer tags the questions (Tamy, 2026-11-13); the builder's tag can still revert each one.
  return `I ${parts} so ${one ? 'it works' : 'they work'} in an AI interview. You can change any of them back in the builder.`
}

/**
 * The assistant's reply with what the app adds to it (what Improve it changed), as one message: the added line goes before the reply's call to action ("…click Build study…"), so the message
 * ends with the next step instead of a stray note under it (Tamy, 2026-11-13).
 */
export function composeReply(intro: string, note?: string): string {
  const paras = intro.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
  if (note) paras.push(note)
  const close = paras.findIndex((p) => /\bBuild study\b/i.test(p))
  if (close >= 0 && close < paras.length - 1) paras.push(...paras.splice(close, 1))
  return paras.join('\n\n')
}
