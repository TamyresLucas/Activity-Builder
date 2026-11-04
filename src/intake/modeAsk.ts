import type { IntakeFile, IntakeMode } from '../ai/intake'
import { statesAsWritten } from './asWritten'
import { readMessage } from './system'

export const IMPROVE_IT = 'Improve it'
export const BUILD_IT_AS_IS = 'Build it as written'

/** What the chat says when the researcher brought something to build from. */
export const MODE_QUESTION = 'Do you want me to improve what you brought (fix the wording and fill in what is missing), or build it as written?'

/**
 * The first message brought content to build from (questions in the text, or a file) and did not already say how to treat it. Only then is the researcher asked whether to improve it or
 * build it as written (user, 2026-11-02, from the Team Voyage design review: it replaces the Auto / Manual switch); a description of what to learn is not asked about.
 */
export const shouldAskMode = (text: string, file: IntakeFile | null): boolean =>
  !statesAsWritten(text) && !/\b(improve|review|polish|fix)\b/i.test(text) && (!!file || readMessage(text).draft.questions.length > 0)

/** Whether a question the assistant asked is that same choice, in its own words ("Should I build your questions as written, or improve them first?"). */
export const asksMode = (question: string): boolean => /\bas (written|is)\b/i.test(question) && /\b(improv|review|polish)/i.test(question)

/** The answer to that question, read from what the researcher typed (the two buttons send the same words); null when it is neither. */
export function readModeReply(text: string): IntakeMode | null {
  const t = text.trim()
  if (!t) return null
  if (t === IMPROVE_IT || /\b(improve|review|polish|fix|better|rewrite|reword)\b/i.test(t)) return 'review'
  if (t === BUILD_IT_AS_IS || statesAsWritten(t) || /\b(as (written|is)|exactly|unchanged|don(?:'|’)t change)\b/i.test(t)) return 'as-written'
  return null
}

/**
 * Whether the chat may go on to the AI interview and the research method: a brief was drafted, no method is chosen yet, nothing is busy, and no question about the researcher's questions
 * (a rating scale, answer options) is still waiting for its answer, and the intake assistant is not still filling the plan (`incomplete`). Going on earlier asks the next question before the first one is answered.
 */
export const readyToChooseMode = (proposal: { clarifications: unknown[]; incomplete?: boolean } | null, method: unknown, building: boolean, status: string): boolean =>
  !!proposal && !method && !building && status === 'idle' && proposal.clarifications.length === 0 && !proposal.incomplete
