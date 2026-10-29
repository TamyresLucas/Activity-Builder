/**
 * Translation with a free service, not AI: MyMemory's public API (no key, open to browsers). Every text is split into pieces of at most 450 characters (the
 * service's limit is 500 per request), translated one piece at a time with a few requests in flight, and remembered in this browser so the same text is never
 * sent twice. The free tier has a daily quota; when it runs out (or the service can't be reached) what is left goes to the AI chain on the server
 * (Gemini, then Qwen) as a fallback, and only when that can't answer either does `TranslateError` say so. Nothing is half-saved.
 */
import { render } from '../../server/template'

const ENDPOINT = 'https://api.mymemory.translated.net/get'
const MAX_PIECE = 450
const IN_FLIGHT = 3
const CACHE_KEY = 'activity-builder:translation-cache:v1'
const MAX_CACHED = 3000

export type TranslateErrorCode = 'quota' | 'unreachable'

export class TranslateError extends Error {
  code: TranslateErrorCode
  constructor(code: TranslateErrorCode) {
    super(code)
    this.code = code
  }
}

/** What the researcher is told when the service can't translate. */
export function translateErrorMessage(err: unknown): string {
  return err instanceof TranslateError && err.code === 'quota' ? 'The free translation service has reached its limit for today.' : 'I couldn’t reach the translation service.'
}

/** "en-US" → "en": the service takes the language, not the region. */
const language = (code: string) => code.split('-')[0].toLowerCase()

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
/** The service sends some characters as HTML entities ("&#39;"). */
export const decodeEntities = (text: string) =>
  text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (whole, dec: string, hex: string, name: string) => (dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : (ENTITIES[name.toLowerCase()] ?? whole)))

/** Splits a text into pieces the service accepts, with the separators between them kept, so the pieces translate on their own and join back as they were. */
export function splitText(text: string): { pieces: string[]; separators: string[] } {
  const pieces: string[] = []
  const separators: string[] = []
  // Lines first, then sentences, then (for a sentence that is still too long) words.
  for (const line of text.split(/(\n+)/)) {
    if (/^\n+$/.test(line)) {
      separators[pieces.length - 1] = (separators[pieces.length - 1] ?? '') + line
      continue
    }
    const sentences = line.split(/(?<=[.!?])(\s+)/)
    let current = ''
    const flush = (sep: string) => {
      if (current.trim()) {
        pieces.push(current)
        separators.push(sep)
      }
      current = ''
    }
    for (let i = 0; i < sentences.length; i += 2) {
      const sentence = sentences[i]
      const gap = sentences[i + 1] ?? ''
      if (current && current.length + sentence.length > MAX_PIECE) flush(' ')
      if (sentence.length > MAX_PIECE) {
        for (const word of sentence.split(/(\s+)/)) {
          if (current.length + word.length > MAX_PIECE) flush('')
          current += word
        }
      } else current += sentence
      if (gap && current) current += gap
    }
    flush('')
  }
  separators.length = pieces.length
  return { pieces: pieces.map((p) => p.trim()), separators: separators.map((s) => s ?? '') }
}

function loadCache(): Map<string, string> {
  try {
    return new Map(Object.entries(JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') as Record<string, string>))
  } catch {
    return new Map()
  }
}
function saveCache(cache: Map<string, string>) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries([...cache].slice(-MAX_CACHED))))
  } catch {
    /* storage unavailable or full: the cache then lives for this visit only */
  }
}

/** One piece of text (at most 450 characters) through the service. */
async function translatePiece(piece: string, from: string, to: string): Promise<string> {
  let response: Response
  try {
    response = await fetch(`${ENDPOINT}?${new URLSearchParams({ q: piece, langpair: `${language(from)}|${language(to)}` })}`)
  } catch {
    throw new TranslateError('unreachable')
  }
  if (response.status === 429) throw new TranslateError('quota')
  if (!response.ok) throw new TranslateError('unreachable')
  const body = (await response.json()) as { responseData?: { translatedText?: string }; responseStatus?: number | string; quotaFinished?: boolean }
  const translated = body.responseData?.translatedText ?? ''
  // The service answers a used-up quota with a warning in place of the translation.
  if (body.quotaFinished || Number(body.responseStatus) === 429 || /MYMEMORY WARNING/i.test(translated)) throw new TranslateError('quota')
  if (Number(body.responseStatus) !== 200 || !translated.trim()) throw new TranslateError('unreachable')
  return decodeEntities(translated)
}

const BATCH_PIECES = 40

/** "es-ES" → "Spanish", for the instruction the AI gets. */
const languageName = (code: string) => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(language(code)) ?? code
  } catch {
    return code
  }
}
export const TRANSLATE_TEMPLATE = `You translate short texts of a market-research activity from {{{from_name}}} into {{{to_name}}}. Keep the meaning, the tone and any placeholders; write it the way a native speaker would say it. Do not answer, shorten or improve anything. Reply with JSON only: an array of strings with exactly as many items as the input, in the same order, each one translated.`
export const translateSystem = (from: string, to: string) => render(TRANSLATE_TEMPLATE, { from_name: languageName(from), to_name: languageName(to) })


/**
 * The fallback: the AI chain on the server translates pieces the free service could not. Returns the translations in order, or null when it cannot answer
 * (not configured, rate limited as well, a reply that is not the list that was asked for).
 */
async function translateWithAI(pieces: string[], from: string, to: string): Promise<string[] | null> {
  const instruction = translateSystem(from, to)
  const out: string[] = []
  for (let i = 0; i < pieces.length; i += BATCH_PIECES) {
    const batch = pieces.slice(i, i + BATCH_PIECES)
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: JSON.stringify(batch) }] }], systemInstruction: instruction, functionDeclarations: [], json: true, prompt: { slug: 'translation-fallback', vars: { from_name: languageName(from), to_name: languageName(to) } } }),
      })
      if (!response.ok) return null
      const reply = (await response.json()) as { text?: string }
      const parsed = JSON.parse((reply.text ?? '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '')) as unknown
      if (!Array.isArray(parsed) || parsed.length !== batch.length || !parsed.every((t) => typeof t === 'string' && t.trim())) return null
      out.push(...(parsed as string[]))
    } catch {
      return null
    }
  }
  return out
}

/**
 * Translates texts from one language into another. Returns each text with its translation (texts with nothing to translate map to themselves). Throws
 * `TranslateError` when neither the service nor the fallback can answer; translations already made stay in the cache.
 */
export async function translateTexts(texts: string[], from: string, to: string): Promise<Map<string, string>> {
  const cache = loadCache()
  const result = new Map<string, string>()
  const jobs: { piece: string }[] = []
  const split = new Map<string, ReturnType<typeof splitText>>()
  const keyOf = (piece: string) => `${language(from)}|${language(to)}|${piece}`
  for (const text of new Set(texts)) {
    if (!text.trim()) {
      result.set(text, text)
      continue
    }
    const parts = splitText(text)
    split.set(text, parts)
    for (const piece of parts.pieces) if (!cache.has(keyOf(piece)) && !jobs.some((j) => j.piece === piece)) jobs.push({ piece })
  }
  // A few requests at a time; the first failure stops the rest, after what was translated has been remembered.
  let next = 0
  let failure: unknown = null
  const worker = async () => {
    while (!failure && next < jobs.length) {
      const job = jobs[next++]
      try {
        cache.set(keyOf(job.piece), await translatePiece(job.piece, from, to))
      } catch (err) {
        failure ??= err
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(IN_FLIGHT, jobs.length) }, worker))
  if (failure) {
    // The free service is out of quota or unreachable: what is still missing goes to the AI chain.
    const left = jobs.map((j) => j.piece).filter((piece) => !cache.has(keyOf(piece)))
    const translated = left.length ? await translateWithAI(left, from, to) : null
    if (translated) {
      left.forEach((piece, i) => cache.set(keyOf(piece), translated[i]))
      failure = null
    }
  }
  saveCache(cache)
  if (failure) throw failure
  for (const [text, parts] of split) result.set(text, parts.pieces.map((p, i) => `${cache.get(keyOf(p))}${parts.separators[i]}`).join('').trimEnd())
  return result
}
