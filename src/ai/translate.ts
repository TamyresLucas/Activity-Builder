import { askJson } from './askJson'
import { LANGUAGES } from '../options'
import type { Activity, QuestionTranslation, Translation } from '../types'

const CHOICE_KINDS = ['select-one', 'select-multiple', 'ranking']
const name = (code: string) => LANGUAGES.find((l) => l.value === code)?.label ?? code

/** What is sent to the AI: only the text that is new or has changed since it was last translated. */
export interface Payload {
  welcomeTitle?: string
  welcome?: string
  goodbyeTitle?: string
  goodbye?: string
  questions: { id: string; text?: string; options?: string[]; lowLabel?: string; highLabel?: string }[]
}

/** Keys of the respondent-facing text, used to remember which wording each translation was made from. */
export const sourceKey = {
  text: (id: string) => `q:${id}:text`,
  low: (id: string) => `q:${id}:low`,
  high: (id: string) => `q:${id}:high`,
  options: (id: string) => `q:${id}:options`,
}

/** The written-language text as it is now, by key. */
export function snapshot(a: Activity): Record<string, string> {
  const out: Record<string, string> = { welcomeTitle: a.welcomeTitle, welcome: a.welcome, goodbyeTitle: a.goodbyeTitle, goodbye: a.goodbye }
  for (const q of a.questions) {
    out[sourceKey.text(q.id)] = q.text
    if (q.kind === 'rating') {
      out[sourceKey.low(q.id)] = q.rating.lowLabel
      out[sourceKey.high(q.id)] = q.rating.highLabel
    }
    if (CHOICE_KINDS.includes(q.kind)) out[sourceKey.options(q.id)] = JSON.stringify(q.options)
  }
  return out
}

const parseOptions = (v: string | undefined): string[] | undefined => {
  try {
    const parsed = v === undefined ? undefined : (JSON.parse(v) as unknown)
    return Array.isArray(parsed) && parsed.every((o) => typeof o === 'string') ? parsed : undefined
  } catch {
    return undefined
  }
}

export interface Plan {
  payload: Payload | null
  /** For each choice question: the translation of every option that already has one, by the option's written text. */
  known: Record<string, Map<string, string>>
}

/**
 * Works out what needs the AI: text with no translation yet, and text whose written wording changed since it was translated.
 * Anything the researcher edited in the translation by hand is left alone, and an option that only moved or stayed the same
 * keeps its translation, so a small change to the activity costs a small request (none at all if nothing changed).
 */
export function planTranslation(a: Activity, language: string): Plan {
  const t = a.translations?.[language]
  const was = t?.sources ?? {}
  const edited = new Set(t?.edited ?? [])
  // Needs translating when it has none yet, or its wording changed since (unless the researcher took over the translation).
  const need = (key: string, source: string, done: string | undefined) => {
    if (!source.trim()) return undefined
    if (done === undefined) return source
    return key in was && was[key] !== source && !edited.has(key) ? source : undefined
  }
  const known: Plan['known'] = {}
  const payload: Payload = {
    welcomeTitle: need('welcomeTitle', a.welcomeTitle, t?.welcomeTitle),
    welcome: need('welcome', a.welcome, t?.welcome),
    goodbyeTitle: need('goodbyeTitle', a.goodbyeTitle, t?.goodbyeTitle),
    goodbye: need('goodbye', a.goodbye, t?.goodbye),
    questions: a.questions.flatMap((q) => {
      const done = t?.questions[q.id]
      let options: string[] | undefined
      if (CHOICE_KINDS.includes(q.kind) && q.options.length) {
        const before = parseOptions(was[sourceKey.options(q.id)])
        const translated = done?.options
        const memory = new Map<string, string>()
        // Each earlier option and its translation (which may be the researcher's own wording), so moved or unchanged options are never retranslated.
        const pairs = before ?? (translated && translated.length === q.options.length ? q.options : undefined)
        if (pairs && translated && pairs.length === translated.length) pairs.forEach((o, i) => memory.set(o, translated[i]))
        known[q.id] = memory
        const missing = q.options.filter((o) => o.trim() && !memory.has(o))
        options = missing.length ? [...new Set(missing)] : undefined
      }
      const item = {
        id: q.id,
        text: need(sourceKey.text(q.id), q.text, done?.text),
        options,
        lowLabel: q.kind === 'rating' ? need(sourceKey.low(q.id), q.rating.lowLabel, done?.lowLabel) : undefined,
        highLabel: q.kind === 'rating' ? need(sourceKey.high(q.id), q.rating.highLabel, done?.highLabel) : undefined,
      }
      return item.text || item.options || item.lowLabel || item.highLabel ? [item] : []
    }),
  }
  const any = payload.welcomeTitle || payload.welcome || payload.goodbyeTitle || payload.goodbye || payload.questions.length
  return { payload: any ? payload : null, known }
}

const SYSTEM = (from: string, to: string) =>
  `You translate the respondent-facing text of a market-research activity from ${from} into ${to}. Keep the meaning, the tone and any placeholders; write it the way a native ${to} speaker would ask it. Do not answer, shorten or improve anything. Reply with JSON only, with exactly the same keys and structure as the input (the same "id" values, the same number of "options" in the same order) and every text value translated.`

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined)

/**
 * Brings the translation into `language` up to date, asking the AI only for what is new or changed. Returns the new translation, or
 * null when nothing changed. Throws when the AI is needed and can't answer.
 */
export async function translateActivity(a: Activity, language: string): Promise<Translation | null> {
  const { payload, known } = planTranslation(a, language)
  const existing = a.translations?.[language]
  let reply: Partial<Payload> = { questions: [] }
  if (payload) reply = await askJson<Partial<Payload>>(SYSTEM(name(a.options.language), name(language)), [{ role: 'user', parts: [{ text: JSON.stringify(payload) }] }])

  const questions: Record<string, QuestionTranslation> = { ...existing?.questions }
  for (const q of a.questions) {
    const sent = payload?.questions.find((x) => x.id === q.id)
    const got = Array.isArray(reply.questions) ? reply.questions.find((x) => x?.id === q.id) : undefined
    const next: QuestionTranslation = { ...questions[q.id] }
    if (sent?.text && text(got?.text)) next.text = got!.text
    if (sent?.lowLabel && text(got?.lowLabel)) next.lowLabel = got!.lowLabel
    if (sent?.highLabel && text(got?.highLabel)) next.highLabel = got!.highLabel
    if (known[q.id]) {
      // Options: what is already translated keeps its translation; the new ones come from the AI.
      const fresh = new Map<string, string>()
      if (sent?.options && Array.isArray(got?.options) && got!.options.length === sent.options.length) sent.options.forEach((o, i) => text(got!.options![i]) && fresh.set(o, got!.options![i]))
      const merged = q.options.map((o) => known[q.id].get(o) ?? fresh.get(o))
      if (merged.every((o) => o !== undefined)) next.options = merged as string[]
      else delete next.options
    }
    if (Object.keys(next).length) questions[q.id] = next
    else delete questions[q.id]
  }
  const pick = (key: 'welcomeTitle' | 'welcome' | 'goodbyeTitle' | 'goodbye') => (payload?.[key] ? text(reply[key]) ?? existing?.[key] : existing?.[key])
  const next: Translation = {
    ...existing,
    welcomeTitle: pick('welcomeTitle'),
    welcome: pick('welcome'),
    goodbyeTitle: pick('goodbyeTitle'),
    goodbye: pick('goodbye'),
    questions,
    sources: snapshot(a),
    edited: existing?.edited,
  }
  return JSON.stringify(next) === JSON.stringify(existing) ? null : next
}
