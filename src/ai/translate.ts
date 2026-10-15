import { translateTexts } from '../translate/engine'
import type { Activity, QuestionTranslation, Translation } from '../types'

const CHOICE_KINDS = ['select-one', 'select-multiple', 'ranking']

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

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined)

/** One part of the activity to bring up to date on its own: a question, or one of the welcome and goodbye texts. */
export type MetaText = 'welcomeTitle' | 'welcome' | 'goodbyeTitle' | 'goodbye'
export type TranslateScope = { question: string } | { meta: MetaText[] }

/** What is out of sync with the written language in one language: the questions and the welcome and goodbye texts whose wording changed (or are new) since they were translated. */
export interface OutOfSync {
  questions: Set<string>
  meta: Set<string>
}

export function outOfSync(a: Activity, language: string): OutOfSync {
  const { payload } = planTranslation(a, language)
  const meta = new Set((['welcomeTitle', 'welcome', 'goodbyeTitle', 'goodbye'] as const).filter((k) => payload?.[k]))
  return { questions: new Set(payload?.questions.map((q) => q.id)), meta }
}

/** The keys (see `snapshot`) of the written-language text a scope covers. */
const scopeKeys = (a: Activity, scope: TranslateScope): string[] => {
  if ('meta' in scope) return scope.meta
  return [sourceKey.text(scope.question), sourceKey.low(scope.question), sourceKey.high(scope.question), sourceKey.options(scope.question)].filter((k) => k in snapshot(a))
}

/**
 * Brings the translation into `language` up to date with a free translation service (not AI), sending only what is new or changed. Without a `scope` it
 * covers the whole activity (the first translation); with one, only that question or text, so the rest stays marked as out of sync. Returns the new
 * translation, or null when nothing changed. Throws `TranslateError` when the service can't answer.
 */
export async function translateActivity(a: Activity, language: string, scope?: TranslateScope): Promise<Translation | null> {
  const { payload: full, known } = planTranslation(a, language)
  const existing = a.translations?.[language]
  const inScope = (id: string) => !scope || ('question' in scope && scope.question === id)
  const payload: Payload | null = full && scope ? { ...('meta' in scope ? Object.fromEntries(scope.meta.map((k) => [k, full[k]])) : {}), questions: 'question' in scope ? full.questions.filter((q) => q.id === scope.question) : [] } : full

  // Every text to translate, each once.
  const texts: string[] = []
  const push = (v?: string) => v && texts.push(v)
  if (payload) {
    push(payload.welcomeTitle)
    push(payload.welcome)
    push(payload.goodbyeTitle)
    push(payload.goodbye)
    for (const q of payload.questions) {
      push(q.text)
      push(q.lowLabel)
      push(q.highLabel)
      q.options?.forEach(push)
    }
  }
  const done = texts.length ? await translateTexts(texts, a.options.language, language) : new Map<string, string>()
  const got = (v?: string) => (v ? text(done.get(v)) : undefined)

  const questions: Record<string, QuestionTranslation> = { ...existing?.questions }
  for (const q of a.questions) {
    if (!inScope(q.id)) continue
    const sent = payload?.questions.find((x) => x.id === q.id)
    const next: QuestionTranslation = { ...questions[q.id] }
    if (sent?.text && got(sent.text)) next.text = got(sent.text)
    if (sent?.lowLabel && got(sent.lowLabel)) next.lowLabel = got(sent.lowLabel)
    if (sent?.highLabel && got(sent.highLabel)) next.highLabel = got(sent.highLabel)
    if (known[q.id]) {
      // Options: what is already translated keeps its translation; the new ones come from the service.
      const fresh = new Map<string, string>()
      sent?.options?.forEach((o) => got(o) && fresh.set(o, got(o)!))
      const merged = q.options.map((o) => known[q.id].get(o) ?? fresh.get(o))
      if (merged.every((o) => o !== undefined)) next.options = merged as string[]
      else delete next.options
    }
    if (Object.keys(next).length) questions[q.id] = next
    else delete questions[q.id]
  }
  const pick = (key: 'welcomeTitle' | 'welcome' | 'goodbyeTitle' | 'goodbye') => (payload?.[key] ? got(payload[key]) ?? existing?.[key] : existing?.[key])
  // What each part was translated from: all of it for a full translation; for a scope only its own parts, so the others still show as out of sync.
  const now = snapshot(a)
  const sources = scope ? { ...existing?.sources, ...Object.fromEntries(scopeKeys(a, scope).map((k) => [k, now[k]])) } : now
  const next: Translation = {
    ...existing,
    welcomeTitle: pick('welcomeTitle'),
    welcome: pick('welcome'),
    goodbyeTitle: pick('goodbyeTitle'),
    goodbye: pick('goodbye'),
    questions,
    sources,
    edited: existing?.edited,
  }
  return JSON.stringify(next) === JSON.stringify(existing) ? null : next
}
