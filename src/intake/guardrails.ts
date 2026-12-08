import { FEATURES } from '../features'
import { readsAsEnglish } from './englishWords'
import type { Clarification, IntakeFile, Proposal } from '../ai/intake'
import { LANGUAGES, PROJECT_MARKET } from '../options'
import type { Ask } from './system'
import { PASTED_NAME } from './modeAsk'

/**
 * Guardrails for the New activity chat: what the app cannot do yet is caught before anything is read or drafted, by rules (no AI call is spent), by naming the problem plainly and asking ONE
 * question with the supported options as choices. One problem at a time, in this order: the file format, the language, the country.
 */

/**
 * The countries a study can be set up for: only the markets the project is set up for (user, 2026-10-30). Project settings are out of scope, so for now the project's markets are exactly
 * `PROJECT_MARKET` (the United States); real project settings replace this list later.
 */
const PROJECT_MARKETS: string[] = [PROJECT_MARKET]
const bare = (market: string) => market.replace(/^the\s+/i, '')
export const SUPPORTED_COUNTRIES = PROJECT_MARKETS.map(bare)

/** The file types the chat reads: the same as the file picker's `accept` in the chat box. */
export const SUPPORTED_EXTENSIONS = ['pdf', 'doc', 'docx', 'txt']

/** Words that name a country the project is set up for, so "US" or "America" is understood as an answer. */
const ALIASES: Record<string, string> = { us: 'United States', usa: 'United States', 'u s': 'United States', 'u s a': 'United States', america: 'United States', 'united states of america': 'United States', canada: 'Canada' }
const SUPPORTED_ALIASES: Record<string, string> = Object.fromEntries(Object.entries(ALIASES).filter(([, country]) => SUPPORTED_COUNTRIES.includes(country)))

/**
 * Countries a researcher may name that are not supported, matched as whole capitalized words. Names that are also common words or other names (Georgia, Jordan, Chad, Turkey, Guinea, Niger, Mali,
 * Oman, Cuba, Jersey…) are left out: a false alarm costs more than a missed country.
 */
const COUNTRIES = [
  'Canada', 'United States',
  'Afghanistan', 'Argentina', 'Australia', 'Austria', 'Bangladesh', 'Belgium', 'Bolivia', 'Brazil', 'Bulgaria', 'Chile', 'China', 'Colombia', 'Croatia', 'Czechia', 'Denmark', 'Ecuador', 'Egypt',
  'England', 'Estonia', 'Ethiopia', 'Finland', 'France', 'Germany', 'Ghana', 'Greece', 'Hungary', 'Iceland', 'India', 'Indonesia', 'Iran', 'Iraq', 'Ireland', 'Israel', 'Italy', 'Japan', 'Kenya',
  'Latvia', 'Lebanon', 'Lithuania', 'Malaysia', 'Mexico', 'Morocco', 'Nepal', 'Netherlands', 'New Zealand', 'Nigeria', 'Norway', 'Pakistan', 'Peru', 'Philippines', 'Poland', 'Portugal',
  'Romania', 'Russia', 'Saudi Arabia', 'Scotland', 'Serbia', 'Singapore', 'Slovakia', 'Slovenia', 'South Africa', 'South Korea', 'Spain', 'Sweden', 'Switzerland', 'Taiwan', 'Thailand', 'Ukraine',
  'United Arab Emirates', 'United Kingdom', 'Uruguay', 'Venezuela', 'Vietnam', 'Wales',
]
const COUNTRY_RE = new RegExp(`(?<![\\p{L}\\p{N}])(${COUNTRIES.filter((c) => !SUPPORTED_COUNTRIES.includes(c)).sort((a, b) => b.length - a.length).join('|')})(?![\\p{L}\\p{N}])`, 'gu')
/** The UK is usually written short. */
const UK_RE = /(?<![\p{L}\p{N}.])(UK|U\.K\.|Britain|Great Britain)(?![\p{L}\p{N}])/gu

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The unsupported countries a text names, each once, in the order they appear. */
export function unsupportedCountries(text: string): string[] {
  const found: { name: string; at: number }[] = []
  for (const re of [COUNTRY_RE, UK_RE]) {
    re.lastIndex = 0
    for (const m of text.matchAll(re)) found.push({ name: m[1], at: m.index ?? 0 })
  }
  return [...new Set(found.sort((a, b) => a.at - b.at).map((f) => f.name))]
}

/** The supported country an answer names ("Canada", "US", "United States of America"), or undefined. */
export function supportedCountryIn(answer: string): string | undefined {
  const t = answer.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  const named = SUPPORTED_COUNTRIES.find((c) => t.includes(c.toLowerCase()))
  if (named) return named
  // With one market to choose, a plain yes is that market.
  if (SUPPORTED_COUNTRIES.length === 1 && /^(?:yes|yeah|yep|sure|ok|okay|please do|do it)\b/.test(t)) return SUPPORTED_COUNTRIES[0]
  return t.split(' ').length <= 4 ? SUPPORTED_ALIASES[t] : undefined
}

/** The choice that keeps a country the project is not set up for: "Add Canada to the project". */
export const addCountryLabel = (name: string) => `Add ${name} to the project`

/** The country an answer adds to the project ("Add Canada to the project", or "Add Canada"), or undefined. */
export function addedCountryIn(answer: string, names: string[]): string | undefined {
  const t = answer.trim().toLowerCase()
  return names.find((n) => t === addCountryLabel(n).toLowerCase() || t === `add ${n.toLowerCase()}`)
}

/** The text with each of these countries replaced by the chosen one. */
export const replaceCountries = (text: string, names: string[], to: string): string => names.reduce((t, name) => t.replace(new RegExp(`(?<![\\p{L}\\p{N}.])${escapeRe(name)}(?![\\p{L}\\p{N}])`, 'gu'), to), text)

/** The extension of a file the chat cannot read (".xlsx"), or null when it can. A name with no extension counts as unreadable. */
export function unsupportedFormat(fileName: string): string | null {
  const ext = fileName.includes('.') ? (fileName.split('.').pop() ?? '').toLowerCase() : ''
  return SUPPORTED_EXTENSIONS.includes(ext) ? null : ext ? `.${ext}` : ''
}

/** Languages the detector names (ISO 639-3) that are not supported, with their name in English. Only well-known ones: a rare code is more likely a short English sentence misread than a real language. */
const OTHER_LANGUAGES: Record<string, string> = {
  fra: 'French', deu: 'German', por: 'Portuguese', ita: 'Italian', nld: 'Dutch', rus: 'Russian', cmn: 'Chinese', jpn: 'Japanese', kor: 'Korean', arb: 'Arabic', hin: 'Hindi', pol: 'Polish', swe: 'Swedish',
  tur: 'Turkish', vie: 'Vietnamese', ind: 'Indonesian', tha: 'Thai', ukr: 'Ukrainian', ell: 'Greek', heb: 'Hebrew', dan: 'Danish', fin: 'Finnish', ces: 'Czech', ron: 'Romanian', hun: 'Hungarian',
}
const NAMED_LANGUAGE_RE = new RegExp(`\\b(?:in|into|using)\\s+(${Object.values(OTHER_LANGUAGES).join('|')})\\b`, 'i')
/** A language needs this many characters, and this share of the text, before it is reported. */
const MIN_CHARS = 40
const MIN_SHARE = 0.5
/** How close English's score must be to the winner's (1) for a piece read as another language to be taken as English. */
const CLOSE_TO_ENGLISH = 0.85

/** A language the app cannot write studies in that the text asks for by name ("in French"), or null. */
export function namedLanguage(text: string): { name: string; asked: boolean } | null {
  const asked = text.match(NAMED_LANGUAGE_RE)
  return asked ? { name: asked[1][0].toUpperCase() + asked[1].slice(1).toLowerCase(), asked: true } : null
}

/** The language the app cannot write studies in that the text asks for ("in French") or is mostly written in, and whether it was asked for; null otherwise. Rules only (a small detector in the browser). */
export async function unsupportedLanguage(text: string): Promise<{ name: string; asked: boolean } | null> {
  const asked = text.match(NAMED_LANGUAGE_RE)
  if (asked) return { name: asked[1][0].toUpperCase() + asked[1].slice(1).toLowerCase(), asked: true }
  const { franc, francAll } = await import('franc-min')
  const chars = new Map<string, number>()
  for (const piece of text.split(/[\n.?!¿¡]+/)) {
    const clean = piece.replace(/\s+/g, ' ').trim()
    if (clean.length < 20) continue
    // A sentence full of English function words is English, whatever its letter patterns score (short English sentences read as French).
    if (readsAsEnglish(clean)) continue
    const code = franc(clean, { minLength: 20 })
    // A short English sentence the detector reads as another language only barely (English scores almost as high) is English, as in `languagesIn`: short chat messages are often misread.
    if (OTHER_LANGUAGES[code] && (francAll(clean, { minLength: 20 }).find(([c]) => c === 'eng')?.[1] ?? 0) >= CLOSE_TO_ENGLISH) continue
    if (code !== 'und') chars.set(code, (chars.get(code) ?? 0) + clean.length)
  }
  const total = [...chars.values()].reduce((a, b) => a + b, 0)
  const top = [...chars].filter(([code, n]) => OTHER_LANGUAGES[code] && n >= MIN_CHARS && n / total >= MIN_SHARE).sort((a, b) => b[1] - a[1])[0]
  return top ? { name: OTHER_LANGUAGES[top[0]], asked: false } : null
}

/** What the researcher chose that the guardrails remember, so nothing is asked twice: the country the unsupported ones became, and the language to write in. */
export interface GuardMemory {
  country?: { to: string; from: string[]; /** Countries the researcher added to the project: kept as written and never asked about again. */ kept?: string[] }
  language?: string
}

/** What a guardrail question holds to carry on from the answer: the turn that raised it. */
export interface GuardResume {
  text: string
  file: IntakeFile | null
  previous: Proposal | null
  pending: Ask | null
  context?: string
  /** The countries the question is about (kind `country`). */
  names?: string[]
}

export const GUARD_KINDS = ['format', 'language', 'country'] as const
export const isGuardAsk = (ask: Ask | null): ask is Ask & { resume: GuardResume } => !!ask && (GUARD_KINDS as readonly string[]).includes(ask.kind) && !!ask.resume

const list = (names: string[]) => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)
/** "the United States", as a sentence says it. */
const spoken = (country: string) => PROJECT_MARKETS.find((m) => bare(m) === country) ?? country
const either = (names: string[]) => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`)
export const supportedList = () => list(SUPPORTED_COUNTRIES.map(spoken))
export const supportedEither = () => either(SUPPORTED_COUNTRIES.map(spoken))
export const languageEither = () => either(LANGUAGES.map((l) => (l.value === 'es-ES' ? 'Spanish' : l.label)))

/** The chosen language's code from an answer ("English", "Spanish", "español"), or undefined. */
export function supportedLanguageIn(answer: string): string | undefined {
  const t = answer.toLowerCase()
  if (/\benglish\b|\bingl[eé]s\b/.test(t)) return 'en-US'
  if (/\bspanish\b|\bespa[nñ]ol\b/.test(t)) return 'es-ES'
  return undefined
}

/**
 * The first reply's opening when a guardrail question comes before anything is read (Tamy, 2026-12-08: "I expected AI to reply acknowledging the previous message and then smoothly transition
 * to what it needs to ask first"): it thanks the researcher for what they sent, says back a request to keep their guidance as written, and says why one thing is asked first. The recap of
 * what was read follows once the question is answered. Later turns get no lead-in: the conversation is already under way.
 */
export function guardLeadIn(text: string, file: IntakeFile | null): string {
  const what = !file ? 'your message' : /discussion[\s_-]*guide/i.test(`${file.name}\n${(file.text ?? '').slice(0, 2000)}`) ? 'your discussion guide' : file.name === PASTED_NAME ? 'what you pasted' : 'your file'
  const keepsGuidance = !!file && /\b(?:guidance|objectives?|probes?|moderator notes?)\b/i.test(text) && /\bas (?:it is |they are )?written\b|\bword for word\b|\bas[- ]is\b|\bkeep\b|\bunchanged\b/i.test(text)
  return [`Thanks for ${what}.`, keepsGuidance ? 'I’ll keep the guidance you wrote for each question as it is.' : '', `Before I ${file ? 'go through it' : 'start'}, one thing to settle first.`].filter(Boolean).join(' ')
}

/** What to ask first, if anything, about this material: the file format, then the language, then the country. `memory` holds what was already answered (never asked twice). */
export async function guardAsk(material: { text: string; file: IntakeFile | null; context?: string; later?: boolean }, memory: GuardMemory, resume: GuardResume): Promise<Ask | null> {
  const { text, file } = material
  const lead = (intro: string) => (material.later ? intro : `${guardLeadIn(text, file)}\n\n${intro}`)
  // Pasted text (Tamy, 2026-11-18) has no extension but is already text: nothing to check.
  if (file && !(file.name === PASTED_NAME && file.text?.trim())) {
    const bad = unsupportedFormat(file.name)
    if (bad !== null)
      return {
        kind: 'format',
        resume,
        intro: bad ? `I can’t read ${bad} files yet.` : 'I can’t read that file yet.',
        clarification: { question: 'Could you paste the questions here, or attach a PDF, Word or text file?' },
      }
  }
  // English only (Tamy, 2026-11-17): nothing to choose, so the language is not asked; the assistant says studies are in English for now.
  if (!memory.language && FEATURES.otherLanguages) {
    const seen = `${text}\n${file?.text ?? ''}`
    // The language is read from the first message and from files. A later message without a file is checked only for a language it names ("write it in French"): the detector misreads
    // short English answers, such as picked learning objectives, as French (Tamy, 2026-11-17).
    const language = material.later && !file ? namedLanguage(text) : await unsupportedLanguage(seen)
    if (language)
      return {
        kind: 'language',
        resume,
        intro: lead(`${language.asked ? `You asked for ${language.name}` : `Your message looks like it’s in ${language.name}`}, and I can write studies in ${languageEither()}.`),
        clarification: { question: 'Which should I use?', choices: LANGUAGES.map((l) => ({ label: l.value === 'es-ES' ? 'Spanish' : l.label })) },
      }
  }
  const names = unsupportedCountries(`${text}\n${file?.text ?? ''}`).filter((n) => !memory.country?.kept?.includes(n))
  if (names.length)
    return {
      kind: 'country',
      resume: { ...resume, names },
      intro: lead(`Your audience is in ${list(names)}, but this project is set up for ${supportedList()}.`),
      clarification: {
        // Never one option (Tamy, 2026-11-06): the project's markets, then adding the country the researcher named to the project.
        question: 'Which of these should I use?',
        choices: [...SUPPORTED_COUNTRIES, ...names.map(addCountryLabel)].map((label): NonNullable<Clarification['choices']>[number] => ({ label })),
      },
    }
  return null
}
