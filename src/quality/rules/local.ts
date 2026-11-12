import type { Finding } from '../types'
import rs from 'text-readability'
import { finding, quote, type Rule } from './helpers'
import { SKIP_LOGIC } from './errors'
import { MAX_QUESTION_LENGTH, MIN_QUESTION_LENGTH } from '../../types'

/**
 * Wording weaknesses that plain patterns can find, so the researcher gets them with no AI call. They are deliberately conservative (a missed
 * case is fine, a false alarm is not): the AI wording check still reads for what patterns can't, and every message can be dismissed.
 */

/** Two questions asked as one: a second interrogative after "and"/"or", or "with the price and the quality". */
const SECOND_QUESTION = /\b(?:and|or)\s+(?:also\s+)?(?:how|what|why|when|where|which|who|do you|did you|would you|are you|is it|have you)\b/i
const TWO_THINGS = /\b(?:with|about|of|on)\s+(?:the|your|our)\s+[a-z-]+(?:\s+[a-z-]+)?\s+(?:and|or)\s+(?:the|your|our)\s+[a-z-]+/i

/**
 * The two questions inside a question that asks two ("How satisfied were you with delivery and what would you change?"), split where the second interrogative starts;
 * null when the question isn't of that kind (a second thing named without a second question, like "with the price and the quality", takes rewording).
 */
export function splitTwoQuestions(text: string): [string, string] | null {
  const at = text.search(SECOND_QUESTION)
  if (at <= 0) return null
  const tidy = (part: string) => {
    const t = part.trim().replace(/[,;:\s]+$/, '').replace(/[?.!]+$/, '').trim()
    return t ? `${t.charAt(0).toUpperCase()}${t.slice(1)}?` : ''
  }
  const first = tidy(text.slice(0, at))
  const second = tidy(text.slice(at).replace(/^(?:and|or)\s+(?:also\s+)?/i, ''))
  return first.length >= 10 && second.length >= 10 ? [first, second] : null
}

/**
 * A second question that is only a short tail ("… and why?", "… or how so?"): the moderator probes it anyway, so a rewrite may drop it. Anything longer is a question of its own, and
 * dropping it loses what the researcher asked (Tamy, 2026-11-10).
 */
export function onlyShortTail(text: string): boolean {
  const at = text.search(SECOND_QUESTION)
  if (at <= 0) return false
  const tail = text.slice(at).replace(/^(?:and|or)\s+(?:also\s+)?/i, '').replace(/[?.!\s]+$/, '').trim()
  return tail.length < 10
}

/**
 * The questions after the first in a text that asks several, each ending in its own question mark ("Where did you go? Who went with you?"); empty when it asks one. Quoted words ("What did you
 * think of “Why not?”") are not counted.
 */
export function extraQuestions(text: string): string[] {
  const unquoted = text.replace(/“[^”]*”|"[^"]*"/g, '')
  const sentences = unquoted.match(/[^?.!]*\?/g)?.map((t) => t.trim()).filter((t) => t.length > 1) ?? []
  return sentences.slice(1)
}

/** QLT-L1: a double-barrelled question: it asks two things, so one answer can't be read as either (medium). */
const doubleBarrelled: Rule = ({ activity }) =>
  activity.questions.flatMap((q): Finding[] => {
    const extra = extraQuestions(q.text)
    if (extra.length) {
      const n = extra.length + 1
      return [finding({ rule: 'QLT-L1', category: 'quality', impact: 'medium', target: q.id, headline: `Ask one question at a time: this asks ${n === 2 ? 'two' : n === 3 ? 'three' : n} questions.`, detail: 'Keep the most important one; the moderator asks the rest as follow-ups.', inline: { text: extra[0] }, fix: 'text', about: q.text })]
    }
    const hit = q.text.match(SECOND_QUESTION)?.[0] ?? q.text.match(TWO_THINGS)?.[0]
    if (!hit || !q.text.includes('?')) return []
    // When the two questions can be told apart, the card on the text shows them (the question as two) and applying splits the card into two questions; otherwise the words are marked.
    const parts = splitTwoQuestions(q.text)
    const split = parts && parts.every((p) => p.length >= MIN_QUESTION_LENGTH && p.length <= MAX_QUESTION_LENGTH) ? parts : null
    const inline = split ? { text: q.text, replacement: `${split[0]} ${split[1]}`, fixOnApply: true } : { text: hit }
    return [finding({ rule: 'QLT-L1', category: 'quality', impact: 'medium', target: q.id, headline: `Ask about one thing at a time: ${quote(hit)} makes this two questions in one.`, detail: 'Split it into two questions so each answer is clear.', inline, fix: 'text', about: q.text })]
  })

const LEADING = /\b(?:obviously|clearly|surely|of course|everyone knows|don[’']t you (?:agree|think|feel)|wouldn[’']t you|isn[’']t it (?:true|clear)|do you agree that|you must|amazing|terrible|awful|fantastic|awesome|horrible)\b/i

/** QLT-L2: leading or loaded wording nudges the respondent towards an answer (medium). */
const leading: Rule = ({ activity }) =>
  activity.questions.flatMap((q): Finding[] => {
    const hit = q.text.match(LEADING)?.[0]
    if (!hit) return []
    return [finding({ rule: 'QLT-L2', category: 'quality', impact: 'medium', target: q.id, headline: `Replace ${quote(hit)} with neutral wording: it pushes respondents towards an answer.`, inline: { text: hit }, fix: 'text', about: hit })]
  })

const ESCAPE = /\b(?:other|none|n\/a|not sure|don[’']t know|do not know|prefer not|neither|not applicable|no preference)\b/i

/** QLT-L3: a select-multiple question with no way out ("None of these", "Not sure"; "Other, please specify" is not supported, so it is never recommended), so a respondent none of the options fits has to pick a wrong one (low). Single-select questions are left alone: too many are fine as they are. */
const noEscapeOption: Rule = ({ activity }) =>
  activity.questions.flatMap((q): Finding[] => {
    if (q.kind !== 'select-multiple') return []
    const filled = q.options.filter((o) => o.trim())
    if (filled.length < 2 || filled.some((o) => ESCAPE.test(o))) return []
    return [finding({ rule: 'QLT-L3', category: 'quality', impact: 'low', target: q.id, headline: 'Add a “None of these” option so respondents whose answer isn’t listed are not forced to pick a wrong one.', fix: 'options', about: filled.join('|') })]
  })

/** QLT-L4: a rating scale whose ends are not named, so respondents read the numbers differently (medium). */
const unanchoredScale: Rule = ({ activity }) =>
  activity.questions.flatMap((q): Finding[] => {
    if (q.kind !== 'rating' || (q.rating.lowLabel.trim() && q.rating.highLabel.trim())) return []
    return [finding({ rule: 'QLT-L4', category: 'quality', impact: 'medium', target: q.id, headline: 'Name both ends of the scale (for example “Very dissatisfied” and “Very satisfied”) so every respondent reads the numbers the same way.', fix: 'scale', about: `${q.rating.max}:${q.rating.lowLabel}:${q.rating.highLabel}` })]
  })

const VAGUE = /\b(?:regularly|frequently|often|recently|usually|sometimes|occasionally|lately)\b/i
// "since your first order" anchors the period too (Tamy's test, 2026-11-12).
const TIMEFRAME = /\b(?:\d+|(?:day|week|month|year)s?|night|weeknight|weekend|morning|evening|last|past|previous|per|each|every|within|this (?:week|month|year)|today|yesterday|ever|since)\b/i

/** QLT-L5: a vague frequency or time word with no timeframe, which every respondent reads differently (low). */
const vagueTerms: Rule = ({ activity }) =>
  activity.questions.flatMap((q): Finding[] => {
    const hit = q.text.match(VAGUE)?.[0]
    if (!hit || TIMEFRAME.test(q.text)) return []
    return [finding({ rule: 'QLT-L5', category: 'quality', impact: 'low', target: q.id, headline: `Replace ${quote(hit)} with a timeframe (“in the last month”, “each week”) so everyone answers about the same period.`, inline: { text: hit }, fix: 'text', about: q.text })]
  })

const KNOWN_ABBREVIATIONS = new Set(['AI', 'TV', 'US', 'USA', 'UK', 'EU', 'OK', 'PC', 'ID', 'ATM', 'DIY', 'CEO', 'GP', 'HR', 'IT', 'FAQ', 'GPS', 'SMS', 'USB', 'DVD', 'VIP', 'UN', 'UFO'])

/** QLT-L6: an abbreviation respondents may not know and the question doesn't explain (low). Spelled out in brackets, or an all-caps title, doesn't count. */
const unexplainedAbbreviation: Rule = ({ activity }) =>
  activity.questions.flatMap((q): Finding[] => {
    const letters = q.text.replace(/[^A-Za-z]/g, '')
    if (letters.length >= 12 && letters === letters.toUpperCase()) return []
    const hit = (q.text.match(/\b[A-Z]{2,5}\b/g) ?? []).find((t) => !KNOWN_ABBREVIATIONS.has(t) && !new RegExp(`\\(\\s*${t}\\s*\\)|\\b${t}\\s*\\(`).test(q.text))
    if (!hit) return []
    return [finding({ rule: 'QLT-L6', category: 'quality', impact: 'low', target: q.id, headline: `Spell out ${quote(hit)} or explain it in brackets: respondents may not know what it stands for.`, inline: { text: hit }, fix: 'text', about: hit })]
  })

const NEGATION = /\b(?:not|never|nobody|nothing|none|neither|cannot|(?:can|won|don|doesn|didn|isn|aren|wasn|weren|wouldn|shouldn|couldn|hasn|haven|hadn)['’]t)\b/gi
const NEGATIVE_WORD = /\b(?:un(?:happy|helpful|satisfied|satisfactory|likely|able|willing|clear|comfortable|necessary|important|fair|reasonable|acceptable|pleasant|reliable|interested|impressed)|impossible|impractical|inappropriate|inconvenient|ineffective|insufficient|irrelevant|dissatisfied|disagree|dislike|disapprove|disinterested|nonexistent)\b/i

/** QLT-L7: a double negative ("not unhappy", "don't you never…"), which respondents misread and answer the wrong way round (medium). */
const doubleNegative: Rule = ({ activity }) =>
  activity.questions.flatMap((q): Finding[] => {
    const negations = q.text.match(NEGATION) ?? []
    const word = q.text.match(NEGATIVE_WORD)?.[0]
    const hit = negations.length >= 2 ? `${negations[0]} … ${negations[1]}` : negations.length && word ? `${negations[0]} … ${word}` : ''
    if (!hit) return []
    return [finding({ rule: 'QLT-L7', category: 'quality', impact: 'medium', target: q.id, headline: `Reword ${quote(hit)} without the double negative (for example “not unhappy” → “happy”): respondents often answer the opposite of what they mean.`, fix: 'text', about: q.text })]
  })

/** The most words a question has when it is read aloud. */
export const SPOKEN_WORDS = 35

/**
 * What makes a question long or hard to read, for the AI that rewrites it: its words when it is read aloud (over `SPOKEN_WORDS`) and its reading grade when it is English and high. Empty when it
 * is fine. The AI is told these so its rewording fixes them.
 */
export function readingHints(text: string, spoken: boolean, english = true): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean).length
  const hints: string[] = []
  if (spoken && words > SPOKEN_WORDS) hints.push(`it has ${words} words and a question read aloud should have ${SPOKEN_WORDS} or fewer`)
  if (english && words >= HARD_TO_READ_WORDS) {
    const grade = Math.round(rs.fleschKincaidGrade(text))
    if (grade >= HARD_TO_READ_GRADE) hints.push(`it reads at about grade ${grade} and respondents answer best at grade 8 or lower`)
  }
  // Skip logic wording refers to something that does not exist here: every respondent sees every question.
  if (SKIP_LOGIC.some((re) => re.test(text))) hints.push('it uses skip logic wording (such as "if you answered yes"), but every respondent sees every question in the same order')
  return hints
}

/** The reading grade above which a question is hard for most respondents: ordinary survey questions read at grade 3 to 7, jargon-heavy ones at 20 and more. */
const HARD_TO_READ_GRADE = 12
const HARD_TO_READ_WORDS = 10

/** QLT-L8: a question that reads at a high grade level (long words, long sentence), measured with the Flesch-Kincaid formula, which is for English (low). */
const hardToRead: Rule = ({ activity }) =>
  // The checks also run on a bare activity (the quality context's default has no settings): with no language set it is read as English.
  (activity.options?.language ?? 'en-US').toLowerCase().startsWith('en')
    ? activity.questions.flatMap((q): Finding[] => {
        const words = q.text.trim().split(/\s+/).filter(Boolean).length
        if (words < HARD_TO_READ_WORDS) return []
        const grade = Math.round(rs.fleschKincaidGrade(q.text))
        if (!(grade >= HARD_TO_READ_GRADE)) return []
        return [finding({ rule: 'QLT-L8', category: 'quality', impact: 'low', target: q.id, inline: { text: q.text }, headline: `Use plainer words and shorter sentences: this question reads at about grade ${grade}, and respondents answer best at grade 8 or lower.`, fix: 'text', about: q.text })]
      })
    : []

export const localRules: Rule[] = [doubleBarrelled, leading, noEscapeOption, unanchoredScale, vagueTerms, unexplainedAbbreviation, doubleNegative, hardToRead]
