import type { FlowResult } from './flow'
import type { ProposedQuestion } from '../ai/intake'
import { withoutNextStep } from './modeAsk'
import { estimateMinutes, MINUTES_PER_QUESTION, targetCount } from '../methods'
import { DEFAULT_FOLLOW_UPS } from '../types'
import { extractMessages } from './system'

/**
 * The interview length the researcher states in their own words ("a 20-minute interview", "about half an hour"): minutes, or undefined when they gave none. Only a length that is about the
 * interview itself counts (a sentence that also says interview, study, session, long, length, duration or take), so "in the last 30 minutes" in a question is not read as one. A range ("15 to 20
 * minutes") is read as its lower end, so the interview does not run over what was asked. When several are stated, the last one counts: the researcher's latest word on it (2026-11-16).
 * A length in the welcome or goodbye message is what respondents are told, not a length asked for (Tamy, 2026-12-08: Lev's guide said "The conversation takes about 30 minutes" in its
 * welcome, and the chat made the researcher choose between keeping all their questions and cutting them to fit 30 minutes).
 */
export function statedMinutes(text: string): number | undefined {
  let last: number | undefined
  text = extractMessages(text).rest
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
    if (minutes && minutes >= 1 && minutes <= 300) last = minutes
  }
  return last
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
  // The reply explains the conflict and both ways out; the choices' title stays a short question (Tamy, 2026-11-16). A line about what comes next, or Build study, waits for the answer.
  const cut = `${fits} ${fits === 1 ? 'question' : 'questions'}`
  const explained = `You asked for a ${stated}-minute interview, but these ${n} questions take about ${estimate} minutes with the AI moderator's follow-ups. I can keep all ${n} questions and run about ${estimate} minutes, or cut to the ${cut} that ${fits === 1 ? 'matters' : 'matter'} most for your goal so it fits ${stated} minutes.`
  const before = withoutNextStep(proposal.intro ?? '')
  const clarification = {
    // Every number carries its unit (Tamy, 2026-11-16: "12 or 5" could mean anything).
    question: `Keep all ${n} questions or cut to ${cut}?`,
    choices: [
      { label: `Keep all ${n} questions`, description: `About ${estimate} minutes` },
      { label: `Cut to ${cut}`, description: `About ${stated} minutes` },
    ],
  }
  return { ...result, proposal: { ...proposal, intro: [before, explained].filter(Boolean).join('\n\n'), lengthAsked: true, clarifications: [clarification] }, pending: { kind: 'clarify', intro: explained, clarification } }
}

/** The question `lengthPushback` asks, "Keep all 12 questions or cut to 5 questions?": the answer to it is read by `cutNote`. */
export const isLengthQuestion = (question: string): boolean => /^Keep all \d+ questions or cut to \d+ questions?\?$/.test(question.trim())

/**
 * The researcher chose to cut their questions to fit the length (Tamy, 2026-11-16: after a cut, the learning objectives stayed as they were, so one had no question left). The assistant is
 * told to cut to that number and then rewrite the objectives so each one is covered by a question that is left. Empty for any other answer.
 */
export function cutNote(lastQuestion: string | undefined, answer: string): string {
  if (!lastQuestion || !isLengthQuestion(lastQuestion)) return ''
  const cut = /\bcut to (\d+)\b/i.exec(answer)
  if (!cut) return ''
  return `The researcher chose to cut the questions to ${cut[1]}, to fit the length they asked for. Remove the others with remove_questions and approved true (they asked for it), keeping the ${cut[1]} that matter most for the goal, word for word. Then send the learning objectives again with update_plan so each one is covered by at least one question that is left: drop or merge an objective no remaining question serves (keep at least 2). Say in one sentence which questions you kept and which objective you dropped, if any.`
}

/**
 * Told to the setup assistant on every turn once the researcher has stated a length (Tamy, 2026-11-16): how many questions fit it, so the questions it drafts in the chat are sized to the
 * length, as the ones drafted at Build study are (`target_count`). Their own questions are never cut for it: a conflict is the researcher's to settle (`lengthPushback`). Empty when no length
 * was stated: then the prompt's usual sizing applies.
 */
export function lengthNote(said: string): string {
  const minutes = statedMinutes(said)
  if (!minutes) return ''
  const fit = targetCount(minutes)
  return `The researcher asked for a ${minutes}-minute interview: about ${fit} ${fit === 1 ? 'question fits' : 'questions fit'} (each open-ended question takes about ${MINUTES_PER_QUESTION} minutes with the moderator's follow-ups). When you write questions, write at most ${fit}, the ones that matter most for the goal. Never cut or drop the researcher's own questions to fit it: when theirs run over, the app tells them and lets them choose.`
}
