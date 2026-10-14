import type { Content } from '@google/genai'
import { askJson } from './askJson'
import { QUESTION_KIND_LABELS, type Question } from '../types'

/** What the AI found in a question: wording that is confusing or badly written, and whether it asks the same thing as an earlier question (nothing is applied without the researcher). */
export interface WordingReview {
  /** A note about the question text, with a clearer rewording when the AI can give one. */
  text?: { note: string; suggestion?: string }
  /** Notes about answer options: `index` is 0-based, `option` the option text the note is about. */
  options: { index: number; option: string; note: string; suggestion?: string }[]
  /** The earlier question this one repeats: its id, its wording when the AI read it (the finding stands while that is unchanged), and why. */
  repeatOf?: { id: string; key: string; note: string }
}

const MAX_OPTION_NOTES = 3

/** Identifies the wording being reviewed: a review is reused until the question text or an option changes. */
export const wordingKey = (q: Pick<Question, 'text' | 'options' | 'kind'>) => JSON.stringify([q.kind, q.text.trim(), q.kind === 'open-end' ? [] : q.options.map((o) => o.trim())])

const SYSTEM = `You are a senior market research methodologist. You review the wording respondents will read or hear in an AI-moderated research activity.
1. Flag ONLY wording that is confusing or badly written: ambiguous or vague terms (including answer options that do not say who or what they are, like "Ours" or "A competitor"), jargon or abbreviations respondents may not know, grammar that makes it hard to follow, a question that is hard to answer as written, or answer options that are unclear or do not read as parallel choices. Do not flag style preferences, and do not flag things that are fine. Do not comment on length, leading wording, double-barrelled questions, blank or duplicate options, overlapping ranges, or "Other, please specify" (other checks handle those).
For each problem give a short "note" worded as a market research best-practice recommendation to the researcher, not as a statement of fault: one sentence in plain words that LEADS WITH A VERB (Avoid, Replace, Name, Use, Add …), names the exact words in quotes and says why (for example: "Replace ‘Ours’ with the brand name so respondents know what it refers to." or "Avoid ‘matter most’ without saying for what: name the decision it applies to.") and, when you can, a "suggestion": the same text reworded clearly with the same meaning.
2. If you are given earlier questions, say whether this question asks for essentially the same information as one of them, even when the wording, type or options differ (for example "What is the main reason you subscribed?" and "Which of these matter most to you?" both ask what drives the decision). Then set "repeats" to {"number": the earlier question's number, "note": one short sentence on what both ask, stated plainly as a fact}. Questions that only share a topic but ask for different things are NOT repeats.
Reply with JSON only: {"text": {"note": string, "suggestion": string} | null, "options": [{"number": number, "note": string, "suggestion": string}], "repeats": {"number": number, "note": string} | null}
"number" in "options" is the 1-based position of the option. Use null for "text" and "repeats" and an empty list when there is nothing to report. Return at most ${MAX_OPTION_NOTES} option notes.`

/** Turns the AI's JSON into a review, keeping only well-formed notes about options and earlier questions that exist. */
export function normalizeWording(raw: unknown, question: Pick<Question, 'options'>, earlier: Pick<Question, 'id' | 'text' | 'options' | 'kind'>[] = []): WordingReview {
  const r = (raw ?? {}) as {
    text?: { note?: unknown; suggestion?: unknown } | null
    options?: { number?: unknown; note?: unknown; suggestion?: unknown }[]
    repeats?: { number?: unknown; note?: unknown } | null
  }
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
  const note = str(r.text?.note)
  const options = (Array.isArray(r.options) ? r.options : []).flatMap((o) => {
    const n = typeof o.number === 'number' ? Math.round(o.number) : NaN
    const text = str(o.note)
    // A blank option is already reported by its own check; the AI has nothing to add about it.
    if (!text || !Number.isInteger(n) || n < 1 || n > question.options.length || !question.options[n - 1].trim()) return []
    return [{ index: n - 1, option: question.options[n - 1], note: text, suggestion: str(o.suggestion) }]
  })
  const n = typeof r.repeats?.number === 'number' ? Math.round(r.repeats.number) : NaN
  const target = Number.isInteger(n) ? earlier[n - 1] : undefined
  const repeatNote = str(r.repeats?.note)
  return {
    text: note ? { note, suggestion: str(r.text?.suggestion) } : undefined,
    options: options.slice(0, MAX_OPTION_NOTES),
    repeatOf: target && repeatNote ? { id: target.id, key: wordingKey(target), note: repeatNote } : undefined,
  }
}

const describe = (q: Question, i?: number) => {
  const head = `${i === undefined ? '' : `${i + 1}. `}[${QUESTION_KIND_LABELS[q.kind]}] ${q.text}`
  return q.kind !== 'open-end' && q.options.length ? `${head} (options: ${q.options.join(' | ')})` : head
}

/** Asks the AI whether a question's text or options are confusing or badly written, and whether it repeats an earlier question. Throws when the service can't answer. */
export async function reviewWording(goal: string, question: Question, earlier: Question[] = []): Promise<WordingReview> {
  const choice = question.kind !== 'open-end' && question.options.length > 0
  const parts = [`Research goal: ${goal || '(not given)'}`]
  if (earlier.length) parts.push('Earlier questions:', ...earlier.map((q, i) => describe(q, i)))
  parts.push('', 'Review this question:', `Question type: ${QUESTION_KIND_LABELS[question.kind]}`, `Question: ${question.text}`)
  if (choice) parts.push('Answer options:', ...question.options.map((o, i) => `${i + 1}. ${o}`))
  const raw = await askJson<unknown>(SYSTEM, [{ role: 'user', parts: [{ text: parts.join('\n') }] }] as Content[])
  return normalizeWording(raw, question, earlier)
}
