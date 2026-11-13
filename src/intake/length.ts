import type { FlowResult } from './flow'
import type { ProposedQuestion } from '../ai/intake'
import { estimateMinutes } from '../methods'
import { DEFAULT_FOLLOW_UPS } from '../types'

/**
 * The interview length the researcher states in their own words ("a 20-minute interview", "about half an hour"): minutes, or undefined when they gave none. Only a length that is about the
 * interview itself counts (a sentence that also says interview, study, session, long, length, duration or take), so "in the last 30 minutes" in a question is not read as one. A range ("15 to 20
 * minutes") is read as its lower end, so the interview does not run over what was asked.
 */
export function statedMinutes(text: string): number | undefined {
  const about = /\b(interview|study|session|activity|long|length|duration|conversation|takes?)\b/i
  const num = (v: string) => parseFloat(v.replace(',', '.'))
  for (const sentence of text.split(/(?<=[.!?\n])\s+/)) {
    if (!about.test(sentence)) continue
    const half = /\bhalf (?:an |a )?hour\b/i.test(sentence) ? 30 : undefined
    const hours = /(\d+(?:[.,]\d+)?)\s*(?:-\s*)?(?:hours?|hrs?)\b/i.exec(sentence)
    const anHour = /\b(?:an|one) hour\b/i.test(sentence) ? 60 : undefined
    const range = /(\d+(?:[.,]\d+)?)\s*(?:-|–|to)\s*(\d+(?:[.,]\d+)?)\s*(?:-\s*)?(?:minutes?|mins?)\b/i.exec(sentence)
    const single = /(\d+(?:[.,]\d+)?)\s*(?:-\s*)?(?:minutes?|mins?)\b/i.exec(sentence)
    const minutes = range ? num(range[1]) : single ? num(single[1]) : hours ? num(hours[1]) * 60 : (half ?? anHour)
    if (minutes && minutes >= 1 && minutes <= 300) return minutes
  }
  return undefined
}

/** How long these questions take in an AI interview, in minutes, the way the Summary estimates a built study (`estimateMinutes`). */
export function planMinutes(questions: Pick<ProposedQuestion, 'kind' | 'followUps'>[]): number {
  return estimateMinutes({ method: 'ai-interview', welcomeMinutes: 0, goodbyeMinutes: 0, questions: questions.map((q) => ({ kind: q.kind, followUps: q.followUps ?? DEFAULT_FOLLOW_UPS, minutes: 0 })) as never })
}

/**
 * A length the researcher asked for that the plan's questions don't fit (Lev, 2026-11-13: "5 minutes with 10 questions" was accepted without a word): the chat says so once and offers
 * keeping every question or cutting to the number that fits, as a question with two choices. The rules compute the numbers; the answer goes to the assistant, which makes the cut.
 * Null when nothing was stated, the plan fits (a quarter over is tolerated), the turn already asks something, or it was asked before.
 */
export function lengthPushback(said: string, result: FlowResult): FlowResult | null {
  const { proposal, pending } = result
  if (pending || proposal.lengthAsked || proposal.questions.length < 2) return null
  const stated = statedMinutes(said)
  if (!stated) return null
  const estimate = planMinutes(proposal.questions)
  if (estimate <= Math.ceil(stated * 1.25)) return null
  const n = proposal.questions.length
  let fits = n
  while (fits > 1 && planMinutes(proposal.questions.slice(0, fits)) > stated) fits--
  const clarification = {
    question: `You asked for about ${stated} minutes, but ${n} questions take about ${estimate} minutes in an AI interview. Which should I keep?`,
    choices: [
      { label: `Keep all ${n} questions`, description: `The interview runs about ${estimate} minutes.` },
      { label: `Cut to ${fits} ${fits === 1 ? 'question' : 'questions'}`, description: `Keep the ${fits === 1 ? 'one' : fits} that matter most, so it fits about ${stated} minutes.` },
    ],
  }
  return { ...result, proposal: { ...proposal, lengthAsked: true, clarifications: [clarification] }, pending: { kind: 'clarify', intro: '', clarification } }
}
