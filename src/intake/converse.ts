import type { Ask } from './system'

/**
 * Talking with the assistant in the New study chat (user, 2026-11-03: the intake felt rigid). Besides answering what the chat asks, the researcher can ask it something, ask for help or ideas,
 * or brainstorm; `intake-conversation` replies and the chat stays on the same step. The rules only decide when the AI is asked: a message that reads as addressed to the assistant, and the
 * message right after one of its conversational replies ("the second one" refers back to it).
 */

/** A message that reads as talking to the assistant rather than answering it: a question, a request for help, ideas or an opinion. A pasted list of questions is never one. */
export function talksToAssistant(text: string): boolean {
  const said = text.trim()
  if (!said || said.split(/\n+/).filter((l) => l.trim()).length > 2) return false
  return (
    /\?\s*$/.test(said) ||
    /^(can|could|would|will|should|shall|what|why|how|which|where|when|who|is|are|do|does|did|any)\b/i.test(said) ||
    /\b(help me|brainstorm|ideas?|suggest(ions?)?|recommend(ations?)?|examples?|what do you think|your (opinion|advice|take)|not sure (what|how|where|which)|i don['’]?t know (what|how|where|which)|thinking about|explain)\b/i.test(said)
  )
}

/** What the chat is waiting on, in words for the prompt. */
export function stepFor(state: { modeAsk?: boolean; link?: boolean; improvements?: boolean; pending?: Ask | null; hasPlan?: boolean; methodChosen?: boolean; methods?: string[] }): string {
  if (state.modeAsk) return 'Whether to improve what they brought (fix the wording, fill in what is missing) or build it exactly as written.'
  if (state.link) return 'The link to the site or prototype participants will use, or Skip to add it later.'
  if (state.improvements) return 'Whether to build the study as written, with all the suggested improvements, or with the ones they name (for example "only 1 and 3").'
  if (state.pending?.clarification.question) return `The answer to: ${state.pending.clarification.question}`
  if (state.methodChosen)
    return state.methods?.length
      ? `Picking a research method for the study from the list shown, most relevant first: ${state.methods.join(', ')}. Recommend only one of these by its name. Then they click Build study.`
      : 'Picking a research method for the study, then clicking Build study.'
  if (state.hasPlan) return 'Reviewing the study plan (research goal, audience profile, learning objectives) before the study is built.'
  return 'What they want to learn: a topic or decision, their questions, or a document to attach.'
}

/** The paths the New study screen offers, and what the assistant opens each with. */
export type StartPath = 'shape' | 'draft' | 'questions' | 'document'

export const START_OPENERS: Record<'shape' | 'draft', string> = {
  shape: 'Happy to think it through with you. What’s on your mind: a product, a decision coming up, or something you’ve noticed that you want to understand? Rough is fine, and ask me anything along the way.',
  draft: 'Sure. Tell me what you want to learn and who it’s for, and I’ll draft the questions from the research method you pick when I build the study. You’ll review everything before it goes anywhere.',
}
