import { RECOMMENDED_MAX_MINUTES, RECOMMENDED_MAX_QUESTIONS, hasFollowUps, estimateMinutes } from '../../methods'
import { RECOMMENDED_QUESTION_LENGTH } from '../../types'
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
  return [finding({ rule: 'QLT-4', category: 'quality', impact: over ? 'high' : 'medium', target: 'interview', headline: `Interviews hold quality best at ${RECOMMENDED_MAX_MINUTES} minutes or less; this one is estimated at ${minutes}.`, detail: 'Consider cutting or merging questions, or lowering probe depth on lower-priority ones.', fix: 'structure', about: `${over}` })]
}

/** QLT-LEN: more questions than the recommended 20, which lose respondents (medium). */
const tooManyQuestions: Rule = ({ activity }) => {
  const n = activity.questions.length
  if (n <= RECOMMENDED_MAX_QUESTIONS) return []
  return [finding({ rule: 'QLT-LEN', category: 'quality', impact: 'medium', target: 'interview', headline: `Studies hold respondents best at ${RECOMMENDED_MAX_QUESTIONS} questions or fewer; this has ${n}.`, detail: 'Consider deleting or merging some.', fix: 'structure', about: String(n > 30) })]
}

const YES_NO = /^\s*(?:do|did|does|has|have|had|is|are|was|were|would|can|could|will|should)\b/i

/** QLT-7: yes/no phrasing on a probed open-ended question (medium). */
const yesNo: Rule = ({ activity }) =>
  activity.questions.flatMap((q) => {
    if (!hasFollowUps(activity.method, q.kind) || q.followUps === 0 || !YES_NO.test(q.text)) return []
    return [finding({ rule: 'QLT-7', category: 'quality', impact: 'medium', target: q.id, headline: `Best practice is to avoid starting open questions with a yes/no verb, as in ${quote(words(q.text).slice(0, 4).join(' '))}.`, detail: 'For example, “Tell me about a time you considered switching.”', fix: 'text', about: q.text })]
  })

/** QLT-10: Context for AI that is too long or reads like a script (medium). */
const longContext: Rule = ({ activity }) =>
  activity.questions.flatMap((q) => {
    if (!hasFollowUps(activity.method, q.kind)) return []
    const n = words(q.aiContext).length
    if (n <= MAX_CONTEXT_WORDS) return []
    return [finding({ rule: 'QLT-10', category: 'quality', impact: 'medium', target: q.id, headline: `Context for AI works best as one short phrase of ${MAX_CONTEXT_WORDS} words or fewer; this one has ${n}.`, detail: 'If the question covers several goals, split the question instead.', fix: 'context', about: q.aiContext })]
  })

/** QLT-11: more than 15 open-ended questions; shown on open-ended question 16 and beyond (medium). */
const manyOpenEnded: Rule = ({ activity }) => {
  let n = 0
  return activity.questions.flatMap((q) => {
    if (q.kind !== 'open-end') return []
    n += 1
    if (n <= MAX_OPEN_ENDED) return []
    return [finding({ rule: 'QLT-11', category: 'quality', impact: 'medium', target: q.id, headline: `Best practice is ${MAX_OPEN_ENDED} open-ended questions or fewer; this is number ${n}.`, detail: 'Consider converting some to closed-ended, merging similar ones, or lowering probe depth.', fix: 'structure', about: String(n) })]
  })
}

/** QLT-14: long for a spoken question; where an AI moderator reads the questions aloud (low). */
const longSpoken: Rule = ({ activity, config }) => {
  if (!config.aiModerator) return []
  return activity.questions.flatMap((q) => {
    const n = words(q.text).length
    if (n <= MAX_QUESTION_WORDS) return []
    return [finding({ rule: 'QLT-14', category: 'quality', impact: 'low', target: q.id, headline: `Spoken questions work best at ${MAX_QUESTION_WORDS} words or fewer; this one has ${n}, which is long to hear read aloud.`, detail: 'Consider shortening it or breaking it into two questions.', fix: 'text', about: q.text })]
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
      .filter((n) => q.options[n.index] === n.option && n.option.trim())
      .map((n) =>
        finding({
          rule: 'QLT-AI',
          summary: 'Improve option wording.',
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

export const qualityRules: Rule[] = [tooLong, tooManyQuestions, yesNo, longContext, manyOpenEnded, longSpoken, longRead, aiNote, aiOptionNotes]

