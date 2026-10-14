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
      out.push(finding({ rule: 'CNT-2', category: 'content', impact: 'medium', target: p.target, headline: `Replace ${quote(hit)} with the real name, since respondents would see it as it is.`, fix: p.fix, part: p.part, about: hit }))
  }
  for (const q of activity.questions.filter(isChoice)) {
    for (const [i, o] of q.options.entries()) {
      const hit = o.match(PLACEHOLDER)?.[0]
      if (hit) out.push(finding({ rule: 'CNT-2', option: i, category: 'content', impact: 'medium', target: q.id, headline: `Replace ${quote(hit)} with the real option, since respondents would see it as it is.`, fix: 'options', about: o }))
    }
  }
  return out
}

const TRANSITION = /\b(?:now,? let[’']?s (?:move on|turn|talk|look)(?: on)?(?: to)?|next,? we[’']?ll (?:talk|move|turn|look)(?: about| on| to)?|let[’']?s move on(?: to)?|moving on to|let[’']?s now (?:talk|turn|look)(?: about| to)?)/i

/** CNT-6: scripted transition text; the AI moderator moves between questions itself (low). */
const transitions: Rule = ({ activity, config }) => {
  if (!config.aiModerator) return []
  return activity.questions.flatMap((q) => {
    const hit = q.text.match(TRANSITION)?.[0]
    if (!hit) return []
    return [finding({ rule: 'CNT-6', category: 'content', impact: 'low', target: q.id, headline: `Consider removing ${quote(hit)}, since the AI moderator moves between questions on its own.`, detail: 'You can also fold it into the question.', fix: 'text', about: hit })]
  })
}

const INTERROGATIVE = /^\s*(?:what|which|who|whom|whose|when|where|why|how|do|does|did|is|are|was|were|can|could|would|will|should|have|has|had)\b/i

/** CNT-7: formatting slips: ALL CAPS, repeated punctuation, double spaces and a missing question mark (low). */
const formatting: Rule = ({ activity }) => {
  const out: Finding[] = []
  const add = (p: Piece, slip: string, headline: string, about: string, suggestion?: Finding['suggestion'], summary?: string) =>
    out.push(finding({ rule: 'CNT-7', summary, category: 'content', impact: 'low', target: p.target, headline, suggestion, fix: p.fix, part: p.part, about: `${slip}:${about}` }))
  for (const p of pieces(activity)) {
    const letters = p.text.replace(/[^A-Za-z]/g, '')
    const caps = p.text.match(/\b[A-Z]{4,}(?:\s+[A-Z]{2,}){1,}\b/)?.[0] ?? (letters.length >= 12 && letters === letters.toUpperCase() ? p.text.trim() : undefined)
    if (caps) add(p, 'caps', `Consider sentence case instead of ${quote(caps)}, which reads as shouting.`, caps, undefined, 'All capitals.')
    const punct = p.text.match(/[!?]{2,}|\.{4,}/)?.[0]
    if (punct) add(p, 'punct', `Consider a single mark instead of ${quote(punct)}.`, punct, undefined, 'Repeated punctuation.')
    if (/\S {2,}\S/.test(p.text)) {
      const fixed = p.text.replace(/(\S) {2,}(?=\S)/g, '$1 ')
      add(p, 'space', 'Consider a single space between words.', 'space', p.field === 'text' ? { field: 'text', value: fixed, label: 'Remove the extra spaces' } : undefined, 'Extra spaces.')
    }
    if (p.isQuestion && INTERROGATIVE.test(p.text) && !p.text.includes('?') && p.text.trim().split(/[.!]\s/).length === 1) {
      const t = p.text.trimEnd()
      add(p, 'qmark', 'Consider adding one at the end.', t, { field: 'text', value: /[.!]$/.test(t) ? `${t.slice(0, -1)}?` : `${t}?`, label: 'Add the question mark' }, 'Missing question mark.')
    }
  }
  return out
}

export const contentRules: Rule[] = [placeholders, transitions, formatting]

export type { Ctx }
