import type { Content } from '@google/genai'
import { askJson } from './askJson'
import { QUESTION_KIND_LABELS, type Question } from '../types'

/** What the AI found confusing or badly written in a question's text and its answer options (nothing is applied without the researcher). */
export interface WordingReview {
  /** A note about the question text, with a clearer rewording when the AI can give one. */
  text?: { note: string; suggestion?: string }
  /** Notes about answer options: `index` is 0-based, `option` the option text the note is about. */
  options: { index: number; option: string; note: string; suggestion?: string }[]
}

const MAX_OPTION_NOTES = 3

/** Identifies the wording being reviewed: a review is reused until the question text or an option changes. */
export const wordingKey = (q: Pick<Question, 'text' | 'options' | 'kind'>) => JSON.stringify([q.kind, q.text.trim(), q.kind === 'open-end' ? [] : q.options.map((o) => o.trim())])

const SYSTEM = `You are a senior market research methodologist. You review the wording respondents will read or hear in an AI-moderated research activity.
Flag ONLY wording that is confusing or badly written: ambiguous or vague terms, jargon or abbreviations respondents may not know, grammar that makes it hard to follow, a question that is hard to answer as written, or answer options that are unclear or do not read as parallel choices. Do not flag style preferences, and do not flag things that are fine. Do not comment on length, leading wording, or double-barrelled questions (other checks handle those).
For each problem give a short "note" (one sentence, plain words, naming the exact words at fault in quotes, saying why it is confusing) and, when you can, a "suggestion": the same text reworded clearly with the same meaning.
Reply with JSON only: {"text": {"note": string, "suggestion": string} | null, "options": [{"number": number, "note": string, "suggestion": string}]}
"number" is the 1-based position of the option. Use null for "text" and an empty list when nothing is confusing. Return at most ${MAX_OPTION_NOTES} option notes.`

/** Turns the AI's JSON into a review, keeping only well-formed notes about options that exist. */
export function normalizeWording(raw: unknown, question: Pick<Question, 'options'>): WordingReview {
  const r = (raw ?? {}) as { text?: { note?: unknown; suggestion?: unknown } | null; options?: { number?: unknown; note?: unknown; suggestion?: unknown }[] }
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
  const note = str(r.text?.note)
  const options = (Array.isArray(r.options) ? r.options : []).flatMap((o) => {
    const n = typeof o.number === 'number' ? Math.round(o.number) : NaN
    const text = str(o.note)
    if (!text || !Number.isInteger(n) || n < 1 || n > question.options.length) return []
    return [{ index: n - 1, option: question.options[n - 1], note: text, suggestion: str(o.suggestion) }]
  })
  return { text: note ? { note, suggestion: str(r.text?.suggestion) } : undefined, options: options.slice(0, MAX_OPTION_NOTES) }
}

/** Asks the AI whether a question's text or options are confusing or badly written. Throws when the service can't answer. */
export async function reviewWording(goal: string, question: Question): Promise<WordingReview> {
  const choice = question.kind !== 'open-end' && question.options.length > 0
  const parts = [`Research goal: ${goal || '(not given)'}`, `Question type: ${QUESTION_KIND_LABELS[question.kind]}`, `Question: ${question.text}`]
  if (choice) parts.push('Answer options:', ...question.options.map((o, i) => `${i + 1}. ${o}`))
  const raw = await askJson<unknown>(SYSTEM, [{ role: 'user', parts: [{ text: parts.join('\n') }] }] as Content[])
  return normalizeWording(raw, question)
}
