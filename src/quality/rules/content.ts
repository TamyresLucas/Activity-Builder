import type { Activity, Question } from '../../types'
import type { Finding, FixTarget } from '../types'
import { finding, isChoice, quote, type Ctx, type Rule } from './helpers'

/** Content mistakes: the activity runs, but respondents would see or hear something wrong. They also apply to the welcome and goodbye messages. */

interface Piece {
  target: string
  fix: FixTarget
  field: 'text' | 'welcome' | 'goodbye'
  text: string
  /** A question's wording (as opposed to a welcome or goodbye message or an answer option). */
  isQuestion: boolean
  /** Welcome and goodbye messages: the header or the paragraph. */
  part?: 'title' | 'body'
}

/** Every piece of text respondents read: question wording, welcome and goodbye messages. */
const pieces = (a: Activity): Piece[] => [
  { target: 'welcome', fix: 'welcome', field: 'welcome', text: a.welcomeTitle ?? '', isQuestion: false, part: 'title' },
  { target: 'welcome', fix: 'welcome', field: 'welcome', text: a.welcome ?? '', isQuestion: false, part: 'body' },
  ...a.questions.map((q: Question): Piece => ({ target: q.id, fix: 'text', field: 'text', text: q.text, isQuestion: true })),
  { target: 'goodbye', fix: 'goodbye', field: 'goodbye', text: a.goodbyeTitle ?? '', isQuestion: false, part: 'title' },
  { target: 'goodbye', fix: 'goodbye', field: 'goodbye', text: a.goodbye ?? '', isQuestion: false, part: 'body' },
]

const PLACEHOLDER = /\[[^\]\n]{1,40}\]|\{[^}\n]{1,40}\}|\bX{3,}\b|\bTBD\b|lorem ipsum/i

/** CNT-2: placeholder text left in (medium). */
const placeholders: Rule = ({ activity }) => {
  const out: Finding[] = []
  for (const p of pieces(activity)) {
    const hit = p.text.match(PLACEHOLDER)?.[0]
    if (hit)
      out.push(finding({ rule: 'CNT-2', category: 'content', impact: 'medium', target: p.target, headline: `Best practice is to replace placeholders before launch: respondents would see ${quote(hit)} as written.`, detail: 'Swap it for the real name.', fix: p.fix, part: p.part, about: hit }))
  }
  for (const q of activity.questions.filter(isChoice)) {
    for (const [i, o] of q.options.entries()) {
      const hit = o.match(PLACEHOLDER)?.[0]
      if (hit) out.push(finding({ rule: 'CNT-2', option: i, category: 'content', impact: 'medium', target: q.id, headline: `Best practice is to replace placeholders before launch: respondents would see ${quote(hit)} as written.`, detail: 'Swap it for the real option.', fix: 'options', about: o }))
    }
  }
  return out
}

const TRANSITION = /\b(?:now,? let[’']?s (?:move on|turn|talk|look)(?: on)?(?: to)?|next,? we[’']?ll (?:talk|move|turn|look)(?: about| on| to)?|let[’']?s move on(?: to)?|moving on to|let[’']?s now (?:talk|turn|look)(?: about| to)?)/i

/** CNT-6: scripted transition text; the AI moderator moves between questions itself (low). The recommendation shows the question without the lead-in. */
const transitions: Rule = ({ activity, config }) => {
  if (!config.aiModerator) return []
  return activity.questions.flatMap((q) => {
    const hit = q.text.match(TRANSITION)?.[0]
    if (!hit) return []
    const rest = q.text.replace(hit, '').replace(/^[\s,:;.\-–—]+/, '').trim()
    const example = rest.length >= 10 ? `${rest.charAt(0).toUpperCase()}${rest.slice(1)}` : undefined
    return [
      finding({
        rule: 'CNT-6',
        category: 'content',
        impact: 'low',
        target: q.id,
        headline: `Best practice is to drop lead-ins like ${quote(hit)}; the moderator moves between questions itself.`,
        detail: example ? `For example, ${quote(example, 120)}` : undefined,
        suggestion: example ? { field: 'text', value: example, label: 'Use the wording without the lead-in' } : undefined,
        fix: 'text',
        about: hit,
      }),
    ]
  })
}

const INTERROGATIVE = /^\s*(?:what|which|who|whom|whose|when|where|why|how|do|does|did|is|are|was|were|can|could|would|will|should|have|has|had)\b/i

const joinParts = (parts: string[]) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`)
const sentenceCase = (text: string) => text.toLowerCase().replace(/(^|[.!?]\s+)([a-z])/g, (_, lead: string, letter: string) => `${lead}${letter.toUpperCase()}`)

/**
 * CNT-7: formatting slips: ALL CAPS, repeated punctuation, double spaces and a missing question mark (low). One recommendation per piece of text,
 * worded as market research best practice for titles and question text, with the text as it would read once cleaned up.
 */
const formatting: Rule = ({ activity }) => {
  const out: Finding[] = []
  for (const p of pieces(activity)) {
    const parts: string[] = []
    let cleaned = p.text
    const letters = p.text.replace(/[^A-Za-z]/g, '')
    const run = p.text.match(/\b[A-Z]{4,}(?:\s+[A-Z]{2,}){1,}\b/)?.[0]
    if (run) {
      parts.push('sentence case')
      const lower = run.toLowerCase()
      cleaned = cleaned.replace(run, p.text.indexOf(run) === 0 ? `${lower.charAt(0).toUpperCase()}${lower.slice(1)}` : lower)
    } else if (letters.length >= 12 && letters === letters.toUpperCase()) {
      parts.push('sentence case')
      cleaned = sentenceCase(cleaned)
    }
    if (/[!?]{2,}|\.{4,}/.test(cleaned)) {
      parts.push('a single end mark')
      cleaned = cleaned.replace(/[!?]{2,}/g, (m) => m[0]).replace(/\.{4,}/g, '...')
    }
    if (/\S {2,}\S/.test(cleaned)) {
      parts.push('single spaces between words')
      cleaned = cleaned.replace(/(\S) {2,}(?=\S)/g, '$1 ')
    }
    if (p.isQuestion && INTERROGATIVE.test(cleaned) && !cleaned.includes('?') && cleaned.trim().split(/[.!]\s/).length === 1) {
      parts.push('a closing question mark')
      const t = cleaned.trimEnd()
      cleaned = /[.!]$/.test(t) ? `${t.slice(0, -1)}?` : `${t}?`
    }
    if (!parts.length) continue
    const what = p.part === 'title' ? 'titles' : p.part === 'body' ? 'messages' : 'question text'
    const subject = p.part === 'title' ? 'title' : p.part === 'body' ? 'message' : 'question'
    const suggestion: Finding['suggestion'] = p.part === 'title' ? undefined : { field: p.field === 'text' ? 'text' : p.field, value: cleaned.trim(), label: 'Use the cleaned-up wording' }
    out.push(
      finding({
        rule: 'CNT-7',
        summary: `Improve ${subject} formatting.`,
        category: 'content',
        impact: 'low',
        target: p.target,
        headline: `Best practice for ${what} is ${joinParts(parts)}.`,
        detail: `For example, ${quote(cleaned.trim().replace(/\s+/g, ' '), 120)}`,
        suggestion,
        fix: p.fix,
        part: p.part,
        about: `format:${p.text}`,
      }),
    )
  }
  return out
}

export const contentRules: Rule[] = [placeholders, transitions, formatting]

export type { Ctx }
