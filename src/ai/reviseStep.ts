import type { Content } from '@google/genai'
import { askJson } from './askJson'

/**
 * A reply the researcher types while a step of the study review ("Improve your study") is shown is about that step (Tamy, 2026-12-04: "the reply should also carry the context of the
 * review study … AI should review user reply and adapt the recommendation"). The prompt `review-step-revise` reads the step, the part of the study it is about and the reply, and writes
 * the step again so it follows what the researcher asked. Nothing changes in the study until they click Apply. The text below is the code's fallback copy; the prompt is managed in Braintrust.
 */
export const REVISE_STEP_TEMPLATE = `You help a market researcher improve an AI-moderated interview study. The study review showed them one recommendation, and they replied to it.
Rewrite that recommendation so it follows their reply: their request or adjustment wins over the review's earlier idea, unless it would break the study (then keep it close to what they asked and say why in the reply).
Write the recommendation as the review does: the action first, then why, in one or two short sentences, in plain words, addressed to the researcher ("Reword this question…", "Keep…", "Add…").
When the recommendation changes the wording of the question, research goal or audience profile, or is a question to add, give that wording in "wording": the complete text, ready to use, as respondents or the moderator would read it. Leave it empty when nothing is reworded.
Set "remove" to true only when the recommendation is still to remove the question.
"reply" tells the researcher, in one short sentence, what you changed in the recommendation. Write in the researcher's language.
Reply with JSON only: {"reply": string, "note": string, "wording": string, "remove": boolean}.`

/** The step the researcher answered, as the prompt reads it. */
export interface ReviewStep {
  /** "Question 1", "Research goal", "Question to add" … */
  label: string
  /** The recommendation as the step shows it. */
  recommendation: string
  /** The text the step is about now (the question, the goal …), when there is one. */
  current?: string
  /** The wording the step proposed, when it had one. */
  proposed?: string
  /** The step proposed removing the question. */
  remove?: boolean
}

export interface RevisedStep {
  reply: string
  /** Empty when no model answered: the step is left unchanged. */
  note: string
  wording?: string
  remove?: boolean
}

/** What the prompt is sent: the study's goal, the step, and the reply. */
export const reviseStepMessage = (step: ReviewStep, reply: string, goal: string): string =>
  [
    goal.trim() && `Research goal: ${goal.trim()}`,
    `Step: ${step.label}`,
    step.current?.trim() && `Current text: ${step.current.trim()}`,
    `Recommendation: ${step.recommendation.trim()}`,
    step.proposed?.trim() && `Proposed wording: ${step.proposed.trim()}`,
    step.remove && 'The recommendation removes this question.',
    `Researcher's reply: ${reply.trim().slice(0, 2000)}`,
  ]
    .filter(Boolean)
    .join('\n')

/**
 * When no model answers: the step is left as it was (Tamy, 2026-12-04: the reply copied into the step "should not be a straight copy … it should be a real reply from AI"), and the
 * chat says so. A recommendation can't be rewritten by rules.
 */
export const NOT_REVISED = 'I couldn’t update this recommendation right now, so it is unchanged. Try again in a moment, or Apply or Dismiss it as it is.'

/** Rewrites one review step from the researcher's reply. Never throws: a failure, or a reply in another shape, leaves the step unchanged (`NOT_REVISED`). */
export async function reviseReviewStep(step: ReviewStep, reply: string, goal: string): Promise<RevisedStep> {
  const text = reviseStepMessage(step, reply, goal)
  try {
    const raw = await askJson<{ reply?: unknown; note?: unknown; wording?: unknown; remove?: unknown }>(REVISE_STEP_TEMPLATE, [{ role: 'user', parts: [{ text }] }] as Content[], false, 'writing', { slug: 'review-step-revise', vars: { step: text } })
    const note = typeof raw.note === 'string' ? raw.note.trim() : ''
    if (!note) return { reply: NOT_REVISED, note: '' }
    const wording = typeof raw.wording === 'string' && raw.wording.trim() ? raw.wording.trim() : undefined
    return { reply: typeof raw.reply === 'string' && raw.reply.trim() ? raw.reply.trim() : 'I’ve updated this recommendation.', note, ...(wording ? { wording } : {}), ...(raw.remove === true ? { remove: true } : {}) }
  } catch {
    return { reply: NOT_REVISED, note: '' }
  }
}
