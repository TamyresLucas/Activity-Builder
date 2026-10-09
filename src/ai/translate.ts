import { askJson } from './askJson'
import { LANGUAGES } from '../options'
import type { Activity, QuestionTranslation, Translation } from '../types'

const CHOICE_KINDS = ['select-one', 'select-multiple', 'ranking']
const name = (code: string) => LANGUAGES.find((l) => l.value === code)?.label ?? code

interface Payload {
  welcomeTitle?: string
  welcome?: string
  goodbyeTitle?: string
  goodbye?: string
  questions: { id: string; text?: string; options?: string[]; lowLabel?: string; highLabel?: string }[]
}

/** The respondent-facing text that has no translation yet. Text already translated (or edited by the researcher) is never sent again. */
export function untranslated(a: Activity, language: string): Payload | null {
  const t = a.translations?.[language]
  const need = (source: string, done: string | undefined) => (source.trim() && done === undefined ? source : undefined)
  const payload: Payload = {
    welcomeTitle: need(a.welcomeTitle, t?.welcomeTitle),
    welcome: need(a.welcome, t?.welcome),
    goodbyeTitle: need(a.goodbyeTitle, t?.goodbyeTitle),
    goodbye: need(a.goodbye, t?.goodbye),
    questions: a.questions.flatMap((q) => {
      const done = t?.questions[q.id]
      const item = {
        id: q.id,
        text: need(q.text, done?.text),
        options: CHOICE_KINDS.includes(q.kind) && q.options.length && !(done?.options && done.options.length === q.options.length) ? q.options : undefined,
        lowLabel: q.kind === 'rating' ? need(q.rating.lowLabel, done?.lowLabel) : undefined,
        highLabel: q.kind === 'rating' ? need(q.rating.highLabel, done?.highLabel) : undefined,
      }
      return item.text || item.options || item.lowLabel || item.highLabel ? [item] : []
    }),
  }
  const any = payload.welcomeTitle || payload.welcome || payload.goodbyeTitle || payload.goodbye || payload.questions.length
  return any ? payload : null
}

const SYSTEM = (from: string, to: string) =>
  `You translate the respondent-facing text of a market-research activity from ${from} into ${to}. Keep the meaning, the tone and any placeholders; write it the way a native ${to} speaker would ask it. Do not answer, shorten or improve anything. Reply with JSON only, with exactly the same keys and structure as the input (the same "id" values, the same number of "options" in the same order) and every text value translated.`

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined)

/** Asks the AI to translate what is missing; returns the activity's translation for `language` with the new text added to what was already there. Throws when the AI can't answer. */
export async function translateActivity(a: Activity, language: string): Promise<Translation | null> {
  const payload = untranslated(a, language)
  if (!payload) return null
  const reply = await askJson<Partial<Payload>>(SYSTEM(name(a.options.language), name(language)), [{ role: 'user', parts: [{ text: JSON.stringify(payload) }] }])
  const existing = a.translations?.[language]
  const questions: Record<string, QuestionTranslation> = { ...existing?.questions }
  for (const sent of payload.questions) {
    const got = Array.isArray(reply.questions) ? reply.questions.find((x) => x?.id === sent.id) : undefined
    if (!got) continue
    const next: QuestionTranslation = { ...questions[sent.id] }
    if (sent.text && text(got.text)) next.text = got.text
    if (sent.options && Array.isArray(got.options) && got.options.length === sent.options.length && got.options.every((o) => text(o))) next.options = got.options
    if (sent.lowLabel && text(got.lowLabel)) next.lowLabel = got.lowLabel
    if (sent.highLabel && text(got.highLabel)) next.highLabel = got.highLabel
    questions[sent.id] = next
  }
  return {
    welcomeTitle: payload.welcomeTitle ? text(reply.welcomeTitle) : existing?.welcomeTitle,
    welcome: payload.welcome ? text(reply.welcome) : existing?.welcome,
    goodbyeTitle: payload.goodbyeTitle ? text(reply.goodbyeTitle) : existing?.goodbyeTitle,
    goodbye: payload.goodbye ? text(reply.goodbye) : existing?.goodbye,
    questions,
  }
}
