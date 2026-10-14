import { RECOMMENDED_MAX_MINUTES, RECOMMENDED_MAX_QUESTIONS, hasFollowUps, estimateMinutes } from '../../methods'
import { RECOMMENDED_QUESTION_LENGTH } from '../../types'
import type { Finding } from '../types'
import { finding, quote, words, type Rule } from './helpers'

/** Quality issues: it works, but it hurts data quality or length. Impact sets how many points an open issue deducts. */

export const MAX_MINUTES = 30
export const MAX_OPEN_ENDED = 15
export const MAX_QUESTION_WORDS = 35
export const MAX_CONTEXT_WORDS = 15

/** QLT-4: the interview likely runs long (worst case: every question probed fully): high over 30 minutes, medium over the recommended 20. */
const tooLong: Rule = ({ activity }) => {
  const minutes = estimateMinutes(activity)
  if (minutes <= RECOMMENDED_MAX_MINUTES) return []
  const over = minutes > MAX_MINUTES
  return [finding({ rule: 'QLT-4', category: 'quality', impact: over ? 'high' : 'medium', target: 'interview', headline: `Estimated ${minutes} minutes at full probing. Long interviews tend to lose response quality.`, detail: 'Cut or merge questions, or lower probe depth on lower-priority ones.', fix: 'structure', about: `${over}` })]
}

/** QLT-LEN: more questions than the recommended 20, which lose respondents (medium). */
const tooManyQuestions: Rule = ({ activity }) => {
  const n = activity.questions.length
  if (n <= RECOMMENDED_MAX_QUESTIONS) return []
  return [finding({ rule: 'QLT-LEN', category: 'quality', impact: 'medium', target: 'interview', headline: `This has ${n} questions. We recommend ${RECOMMENDED_MAX_QUESTIONS} or fewer.`, detail: 'Delete or merge questions.', fix: 'structure', about: String(n > 30) })]
}

const YES_NO = /^\s*(?:do|did|does|has|have|had|is|are|was|were|would|can|could|will|should)\b/i

/** QLT-7: yes/no phrasing on a probed open-ended question (medium). */
const yesNo: Rule = ({ activity }) =>
  activity.questions.flatMap((q) => {
    if (!hasFollowUps(activity.method, q.kind) || q.followUps === 0 || !YES_NO.test(q.text)) return []
    return [finding({ rule: 'QLT-7', category: 'quality', impact: 'medium', target: q.id, headline: `${quote(words(q.text).slice(0, 7).join(' '))} invites a short yes or no.`, detail: 'Reword it, for example “Tell me about a time you considered switching.”', fix: 'text', about: q.text })]
  })

interface Range {
  index: number
  min: number
  max: number
}

const RANGE = /^\s*(\d+(?:\.\d+)?)\s*(?:-|–|—|to)\s*(\d+(?:\.\d+)?)\s*[%a-z]*\s*$/i

/** QLT-9: overlapping numeric answer options, such as 18 to 25 and 25 to 34 (medium). */
const overlappingRanges: Rule = ({ activity }) =>
  activity.questions.flatMap((q) => {
    const ranges: Range[] = q.options.flatMap((o, i) => {
      const m = o.match(RANGE)
      return m ? [{ index: i + 1, min: Number(m[1]), max: Number(m[2]) }] : []
    })
    const out: Finding[] = []
    for (let a = 0; a < ranges.length; a++)
      for (let b = a + 1; b < ranges.length; b++) {
        const lo = Math.max(ranges[a].min, ranges[b].min)
        const hi = Math.min(ranges[a].max, ranges[b].max)
        if (lo <= hi) out.push(finding({ rule: 'QLT-9', option: ranges[a].index - 1, category: 'quality', impact: 'medium', target: q.id, headline: `Options ${ranges[a].index} and ${ranges[b].index} overlap at ${lo}.`, detail: 'Adjust the ranges so each answer fits exactly one option.', fix: 'options', about: `${ranges[a].index}:${ranges[b].index}:${q.options[ranges[a].index - 1]}:${q.options[ranges[b].index - 1]}` }))
      }
    return out
  })

/** QLT-10: Context for AI that is too long or reads like a script (medium). */
const longContext: Rule = ({ activity }) =>
  activity.questions.flatMap((q) => {
    if (!hasFollowUps(activity.method, q.kind)) return []
    const n = words(q.aiContext).length
    if (n <= MAX_CONTEXT_WORDS) return []
    return [finding({ rule: 'QLT-10', category: 'quality', impact: 'medium', target: q.id, headline: `One short phrase works best. This one has ${n} words.`, detail: 'Shorten it. If the question covers several goals, split the question instead.', fix: 'context', about: q.aiContext })]
  })

/** QLT-11: more than 15 open-ended questions; shown on open-ended question 16 and beyond (medium). */
const manyOpenEnded: Rule = ({ activity }) => {
  let n = 0
  return activity.questions.flatMap((q) => {
    if (q.kind !== 'open-end') return []
    n += 1
    if (n <= MAX_OPEN_ENDED) return []
    return [finding({ rule: 'QLT-11', category: 'quality', impact: 'medium', target: q.id, headline: `This is open-ended question ${n}. We recommend ${MAX_OPEN_ENDED} or fewer.`, detail: 'Convert some to closed-ended, merge similar ones, or lower probe depth.', fix: 'structure', about: String(n) })]
  })
}

const SKIP_LOGIC = [/\bif you (?:answered|said|selected|chose|picked|indicated)\b/i, /\bif (?:yes|no)\b/i, /\bskip (?:to|ahead)\b/i, /\bgo to (?:q|question)\s*\d+/i]

/** QLT-SKIP: skip logic or branching wording. The activity still runs, but the wording refers to a condition that can't apply because every respondent sees every question (medium). */
const skipLogic: Rule = ({ activity }) =>
  activity.questions.flatMap((q) => {
    const hit = SKIP_LOGIC.map((re) => q.text.match(re)?.[0]).find(Boolean)
    if (!hit) return []
    return [
      finding({
        rule: 'QLT-SKIP',
        category: 'quality',
        impact: 'medium',
        target: q.id,
        headline: `Every respondent sees every question in the same order, so ${quote(hit)} won’t work.`,
        detail: 'Rewrite it so it applies to everyone, for example “Tell me about a time you…”.',
        fix: 'text',
        about: hit,
      }),
    ]
  })

const EARLIER = /\b(?:you mentioned|you said|you told me|as you (?:said|mentioned)|earlier you|you (?:just )?described|your (?:earlier|previous|last) answer)\b/i

/** QLT-12: refers to an earlier answer that not every respondent gives (medium). */
const earlierAnswer: Rule = ({ activity }) =>
  activity.questions.flatMap((q) => {
    const hit = q.text.match(EARLIER)?.[0]
    if (!hit) return []
    return [finding({ rule: 'QLT-12', category: 'quality', impact: 'medium', target: q.id, headline: `${quote(hit)} assumes an earlier answer, but every respondent sees every question.`, detail: 'Reword it so it doesn’t rely on a prior answer.', fix: 'text', about: hit })]
  })

const STOP = new Set('a an the of to in on for and or is are was were be do does did you your yours we our it its this that these those with as at by from about when what which how why who tell me us'.split(' '))
const contentWords = (text: string) => new Set(text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w)))
export const DUPLICATE_SIMILARITY = 0.8

/** QLT-13: a near-duplicate of an earlier question (low). Compares the words that carry meaning. */
const nearDuplicate: Rule = ({ activity }) => {
  const sets = activity.questions.map((q) => contentWords(q.text))
  return activity.questions.flatMap((q, j) => {
    if (sets[j].size < 4) return []
    for (let i = 0; i < j; i++) {
      if (sets[i].size < 4) continue
      const shared = [...sets[j]].filter((w) => sets[i].has(w)).length
      const similarity = shared / (sets[i].size + sets[j].size - shared)
      if (similarity >= DUPLICATE_SIMILARITY)
        return [finding({ rule: 'QLT-13', category: 'quality', impact: 'low', target: q.id, headline: `It reads almost the same as Question ${i + 1}.`, detail: 'Merge them, or reword so each covers a different angle.', fix: 'text', about: `${i}:${q.text}` })]
    }
    return []
  })
}

/** QLT-14: long for a spoken question; where an AI moderator reads the questions aloud (low). */
const longSpoken: Rule = ({ activity, config }) => {
  if (!config.aiModerator) return []
  return activity.questions.flatMap((q) => {
    const n = words(q.text).length
    if (n <= MAX_QUESTION_WORDS) return []
    return [finding({ rule: 'QLT-14', category: 'quality', impact: 'low', target: q.id, headline: `This question is ${n} words, which is long to hear read aloud.`, detail: 'Shorten it, or break it into two questions.', fix: 'text', about: q.text })]
  })
}

/** QLT-LONG: a long question where an AI moderator doesn't read it aloud (self-paced, live interview): over 200 characters tires respondents (low). */
const longRead: Rule = ({ activity, config }) => {
  if (config.aiModerator) return []
  return activity.questions.flatMap((q) =>
    q.text.length <= RECOMMENDED_QUESTION_LENGTH
      ? []
      : [finding({ rule: 'QLT-LONG', category: 'quality', impact: 'low', target: q.id, headline: `Avoid anything longer than ${RECOMMENDED_QUESTION_LENGTH} characters: long questions cause cognitive fatigue, so respondents speed through or abandon the survey.`, fix: 'text', about: q.text })],
  )
}

/** The AI review's note on a question (until the AI-judged checks replace it): a medium quality issue with the AI's suggested wording. */
const aiNote: Rule = ({ activity }) =>
  activity.questions.flatMap((q) =>
    q.qualityNote
      ? [finding({ rule: 'QLT-AI', category: 'quality', impact: 'medium', target: q.id, headline: q.qualityNote, suggestion: q.qualitySuggestion ? { field: 'text', value: q.qualitySuggestion, label: 'Use the suggested wording' } : undefined, fix: 'text', about: q.qualityNote })]
      : [],
  )

/** The AI's notes on confusing or badly written answer options: a medium quality issue each, with its rewording as the suggestion. */
const aiOptionNotes: Rule = ({ activity }) =>
  activity.questions.flatMap((q) =>
    (q.optionNotes ?? [])
      // A note only stands while the option still reads as it did when the AI looked at it.
      .filter((n) => q.options[n.index] === n.option)
      .map((n) =>
        finding({
          rule: 'QLT-AI',
          summary: 'Confusing option.',
          option: n.index,
          category: 'quality',
          impact: 'medium',
          target: q.id,
          headline: `Option ${n.index + 1}: ${n.note}`,
          suggestion: n.suggestion ? { field: 'option', index: n.index, value: n.suggestion, label: 'Use the suggested wording' } : undefined,
          fix: 'options',
          about: `${n.index}:${n.option}:${n.note}`,
        }),
      ),
  )

export const qualityRules: Rule[] = [tooLong, tooManyQuestions, yesNo, overlappingRanges, longContext, manyOpenEnded, skipLogic, earlierAnswer, nearDuplicate, longSpoken, longRead, aiNote, aiOptionNotes]

