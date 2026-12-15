import { actionFirst } from './actionFirst'
import { BRIEF_STEP_LABELS, type ChatMessage } from './ai/useGeminiChat'
import type { ImprovementChoice } from './intake/improvements'

/**
 * The study review in the builder chat without its step-by-step UI (first release, `FEATURES.reviewStepper` off; Tamy, 2026-12-15): the review's findings are one numbered chat reply,
 * and the researcher answers in the chat to apply all, some or none of them.
 */

/** One recommendation of a review: its step id (the stepper's), the answer that applies it, and its line in the reply. */
export interface ReviewFinding {
  id: string
  /** What the stepper's Apply answered for it. */
  apply: 'improve' | 'accept'
  label: string
  text: string
}

const sentence = (note: string) => actionFirst(/[.!?]$/.test(note.trim()) ? note.trim() : `${note.trim()}.`)

/**
 * A review message's recommendations, in the stepper's order and with its ids (`ReviewStepper` in ChatPanel.tsx): the research goal, audience profile and background context first, then the
 * study as a whole, then each question by number (its notes joined), then the questions to add. Empty for a message that is not a review.
 */
export function reviewFindings(message: ChatMessage): ReviewFinding[] {
  const blocks = message.blocks ?? []
  const out: ReviewFinding[] = []
  for (const block of blocks) if (block.type === 'brief') for (const b of block.items) out.push({ id: `brief:${b.field}`, apply: 'improve', label: BRIEF_STEP_LABELS[b.field], text: sentence(b.note) })
  for (const block of blocks) if (block.type === 'study') for (const s of block.items) out.push({ id: `study:${s.rule}`, apply: 'improve', label: 'Study', text: actionFirst(s.note) })
  const notesBy = new Map<number, string[]>()
  for (const block of blocks)
    if (block.type === 'issues') for (const i of block.items.filter((x) => x.tone === 'quality')) notesBy.set(i.number, [...new Set([...(notesBy.get(i.number) ?? []), i.note.trim()])])
  for (const [number, notes] of [...notesBy].sort((a, b) => a[0] - b[0])) out.push({ id: `issue:${number}`, apply: 'improve', label: `Question ${number}`, text: notes.map(sentence).join(' ') })
  for (const block of blocks)
    if (block.type === 'recommendations')
      for (const r of block.items) out.push({ id: `rec:${r.id}`, apply: 'accept', label: 'Question to add', text: `Add “${r.text}”. ${r.note?.trim() || 'It covers a learning objective no question covers yet.'}` })
  return out
}

/** How to answer, said after the list. */
export const reviewReplyHow = (count: number) =>
  count === 1
    ? 'Reply “apply” to make this change, or “none” to leave the study as it is.'
    : 'Reply with the ones to apply: “all”, their numbers (for example “1 and 3”, or “all except 2”), or “none” to leave the study as it is.'

/** The review as the chat shows it and copies it: the numbered recommendations, then how to answer. */
export const reviewListText = (findings: ReviewFinding[]): string => [...findings.map((f, i) => `${i + 1}. **${f.label}:** ${f.text}`), '', reviewReplyHow(findings.length)].join('\n')

const NONE = /^(?:none|none of them|no|nope|no thanks|nothing|skip(?: them| all)?|don'?t apply(?: any| them| anything| any of them)?|do not apply(?: any| them| anything| any of them)?|keep (?:it|the study) as it is|leave (?:it|the study)(?: as it is)?)$/
const ALL = /^(?:all|yes|yes please|apply|apply all|apply them|apply them all|apply all of them|all of them|everything|apply everything|do it|go ahead|yes,? apply(?: them)?(?: all)?)$/
/** Words a numbered answer may carry around its numbers ("apply only 1 and 3 please"). */
const FILLER = new Set(['apply', 'only', 'just', 'please', 'and', 'number', 'numbers', 'recommendation', 'recommendations', 'the', 'ones', 'one', 'item', 'items', 'yes'])
const EXCEPT = new Set(['except', 'but', 'not', 'skip', 'without'])

/**
 * The researcher's answer read by rules, strictly: "all" (or "apply", "yes"), "none" (or "don't apply"), numbers ("1 and 3", "only 2"), or all but some ("all except 2"). The reply must
 * be only that, so a request with a number in it ("make 2 shorter") is not taken as an answer and goes to the assistant instead. Null then, or when a number is not in the list.
 */
export function readReviewReply(text: string, findings: ReviewFinding[]): { choice: ImprovementChoice; answers: Record<string, string> } | null {
  const said = text.trim().toLowerCase().replace(/[.!]+$/, '').replace(/[’]/g, "'").replace(/\s+/g, ' ')
  const count = findings.length
  let choice: ImprovementChoice | null = NONE.test(said) ? { kind: 'asWritten' } : ALL.test(said) ? { kind: 'all' } : null
  if (!choice) {
    const tokens = said.replace(/[,&#;]/g, ' ').split(' ').filter(Boolean)
    const numbers: number[] = []
    let except = false
    for (const t of tokens) {
      if (/^\d+$/.test(t)) numbers.push(Number(t))
      else if (EXCEPT.has(t)) except = true
      else if (t === 'all' || t === 'everything') continue
      else if (!FILLER.has(t)) return null
    }
    if (!numbers.length || numbers.some((n) => n < 1 || n > count)) return null
    const named = [...new Set(numbers)].sort((a, b) => a - b)
    const rest = Array.from({ length: count }, (_, i) => i + 1).filter((n) => !named.includes(n))
    const picked = except ? rest : named
    choice = !picked.length ? { kind: 'asWritten' } : picked.length === count ? { kind: 'all' } : { kind: 'some', numbers: picked }
  }
  const final = choice
  const takes = (n: number) => (final.kind === 'all' ? true : final.kind === 'asWritten' ? false : final.numbers.includes(n))
  return { choice: final, answers: Object.fromEntries(findings.map((f, i) => [f.id, takes(i + 1) ? f.apply : 'dismiss'])) }
}

const numbersList = (ns: number[]) => (ns.length === 1 ? `${ns[0]}` : `${ns.slice(0, -1).join(', ')} and ${ns[ns.length - 1]}`)

/** What the chat says once the answer is applied. */
export function reviewDoneText(choice: ImprovementChoice, count: number): string {
  if (choice.kind === 'asWritten') return 'Okay, I didn’t apply any of them. The study stays as it is.'
  if (choice.kind === 'all') return count === 1 ? 'Done: I applied the recommendation.' : `Done: I applied all ${count} recommendations.`
  const applied = [...new Set(choice.numbers)].sort((a, b) => a - b)
  const left = Array.from({ length: count }, (_, i) => i + 1).filter((n) => !applied.includes(n))
  return `Done: I applied ${numbersList(applied)}${left.length ? ` and left ${numbersList(left)} as ${left.length === 1 ? 'it was' : 'they were'}` : ''}.`
}

/** For the assistant, beside a reply the rules couldn't read while a review waits (the review isn't in its history). */
export const reviewContext = (findings: ReviewFinding[]) =>
  `The researcher is replying to these study review recommendations, which are not applied yet:\n${findings.map((f, i) => `${i + 1}. ${f.label}: ${f.text}`).join('\n')}`
