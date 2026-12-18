import { MAX_CHOICES, MAX_EXIT_LENGTH, MAX_FOLLOW_UPS, MAX_INTRODUCTION_LENGTH, QUESTION_KIND_LABELS } from '../../types'
import { MAX_QUESTIONS, hasFollowUps, isKindAvailable } from '../../methods'
import type { Finding } from '../types'
import { finding, isChoice, list, quote, type Rule } from './helpers'

/** Errors: the platform can't run it, or respondents would get a broken experience. They stop the activity from launching and can't be dismissed. */

/** ERR-1: the research goal is empty (activity level). */
const goalMissing: Rule = ({ activity }) =>
  activity.goal.trim()
    ? []
    : [finding({ rule: 'ERR-1', category: 'error', target: 'goal', headline: 'Add one before launching: the AI uses it to check your questions.', fix: 'goal', about: '' })]

/** ERR-K: the question's type isn't offered by the research method. */
const kindUnavailable: Rule = ({ activity, methodLabel }) =>
  activity.questions
    .filter((q) => !isKindAvailable(activity.method, q.kind))
    .map((q) =>
      finding({
        rule: 'ERR-K',
        summary: 'Unsupported question type.',
        category: 'error',
        target: q.id,
        headline: `${QUESTION_KIND_LABELS[q.kind]} questions aren’t available in ${methodLabel}.`,
        detail: 'Change the type or delete the card.',
        fix: 'kind',
        about: q.kind,
      }),
    )

/** ERR-2: empty question text. */
const emptyText: Rule = ({ activity }) =>
  activity.questions
    .filter((q) => !q.text.trim())
    .map((q) => finding({ rule: 'ERR-2', category: 'error', target: q.id, headline: 'Add what respondents will see, or remove the question.', fix: 'text', about: '', unlisted: true }))

const filled = (options: string[]) => options.filter((o) => o.trim())

/** ERR-3: fewer than 2 non-blank options on a select question. */
const tooFewOptions: Rule = ({ activity }) =>
  activity.questions
    .filter((q) => isChoice(q) && filled(q.options).length < 2)
    .map((q) =>
      finding({
        rule: 'ERR-3',
        category: 'error',
        target: q.id,
        headline: 'Add at least 2 answer options. Select questions need choices to pick from.',
        detail: 'Add options, or change the type to open-ended.',
        fix: 'options',
        about: String(filled(q.options).length),
        // The options are there but still empty (a new choice question): that is an empty label, not a missing field.
        ...(q.options.length >= 2 ? { unlisted: true } : {}),
      }),
    )

/** ERR-4: more than 20 options. */
const tooManyOptions: Rule = ({ activity }) =>
  activity.questions
    .filter((q) => isChoice(q) && q.options.length > MAX_CHOICES)
    .map((q) =>
      finding({
        rule: 'ERR-4',
        category: 'error',
        target: q.id,
        headline: `This question has ${q.options.length} options. The maximum is ${MAX_CHOICES}.`,
        detail: 'Group similar options, split it into two questions, or make it open-ended.',
        fix: 'options',
        about: String(q.options.length),
      }),
    )

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()

/** ERR-5: a blank option, or two options that match once trimmed and ignoring case. */
const blankOrDuplicateOptions: Rule = ({ activity }) =>
  activity.questions.filter(isChoice).flatMap((q) => {
    const out = []
    // One finding per blank option, so each option gets its own message.
    q.options.forEach((o, i) => {
      if (o.trim()) return
      out.push(
        finding({
          rule: 'ERR-5',
          summary: 'Option is blank.',
          category: 'error',
          target: q.id,
          headline: `Fill in option ${i + 1}, or remove it.`,
          fix: 'options',
          option: i,
          about: `blank:${i + 1}`,
          unlisted: true,
        }),
      )
    })
    const groups = new Map<string, number[]>()
    q.options.forEach((o, i) => {
      if (!o.trim()) return
      const k = norm(o)
      groups.set(k, [...(groups.get(k) ?? []), i + 1])
    })
    for (const [k, at] of groups) {
      if (at.length < 2) continue
      out.push(
        finding({
          rule: 'ERR-5',
          // The same recommendation as for overlapping questions: combine them.
          summary: `Combine Options ${list(at)}.`,
          category: 'quality',
          impact: 'low',
          target: q.id,
          option: at[0] - 1,
          headline: `They read the same (${quote(q.options[at[0] - 1])}), so respondents cannot tell them apart.`,
          detail: `Combining keeps Option ${at[0]} and removes the repeats.`,
          fix: 'options',
          about: `dup:${k}`,
        }),
      )
    }
    return out
  })

/** ERR-6: a rating scale that isn't 3 or 5 points. */
const badScale: Rule = ({ activity }) =>
  activity.questions
    .filter((q) => q.kind === 'rating' && q.rating.max !== 3 && q.rating.max !== 5)
    .map((q) =>
      finding({
        rule: 'ERR-6',
        category: 'error',
        target: q.id,
        headline: `Rating questions support a 3-point or 5-point scale only. This one has ${q.rating.max} points.`,
        fix: 'scale',
        about: String(q.rating.max),
      }),
    )

/** ERR-7: probes are on but the question has no Context for AI (AI-moderated open-ended and screen recording questions). */
const missingContext: Rule = ({ activity }) =>
  activity.questions
    // A question with no text has no context to write yet: its own error comes first.
    .filter((q) => q.text.trim() && hasFollowUps(activity.method, q.kind) && q.followUps > 0 && !q.aiContext.trim())
    .map((q) =>
      finding({
        rule: 'ERR-7',
        category: 'error',
        target: q.id,
        headline: 'The AI needs a short reason for asking before it can follow up.',
        detail: 'Add one short phrase, for example “Understand why price influenced the sign-up decision”, or set follow-ups to 0.',
        fix: 'context',
        about: String(q.followUps),
      }),
    )

export const MIN_CONTEXT_LENGTH = 20

/** There is no check for a Context for AI that is too short: the editor refuses to save one under 20 characters (see `MIN_CONTEXT_LENGTH`), so it cannot be written. */

/** ERR-8: probe depth outside 0 to 5, or probes on a closed question (only where an AI moderator probes). */
const badProbes: Rule = ({ activity, config }) => {
  if (!config.aiModerator) return []
  return activity.questions.flatMap((q) => {
    if (q.followUps < 0 || q.followUps > MAX_FOLLOW_UPS || !Number.isInteger(q.followUps))
      return [
        finding({
          rule: 'ERR-8',
          category: 'error',
          target: q.id,
          headline: `Follow-ups must be between 0 and ${MAX_FOLLOW_UPS}. This question has ${q.followUps}.`,
          suggestion: { field: 'followUps', value: Math.max(0, Math.min(MAX_FOLLOW_UPS, Math.round(q.followUps) || 0)), label: 'Set follow-ups within range' },
          fix: 'probes',
          about: String(q.followUps),
        }),
      ]
    // A screen recording's follow-ups are not used (Tamy, 2026-12-18: no follow-ups on a task), so a saved number is ignored, not an error.
    if (q.followUps > 0 && !hasFollowUps(activity.method, q.kind) && q.kind !== 'screen-recording')
      return [
        finding({
          rule: 'ERR-8',
          category: 'error',
          target: q.id,
          headline: 'Select and rating questions can’t have follow-ups. Set follow-ups to 0 or change the type to open-ended.',
          suggestion: { field: 'followUps', value: 0, label: 'Set follow-ups to 0' },
          fix: 'probes',
          about: `${q.kind}:${q.followUps}`,
        }),
      ]
    return []
  })
}

export const OTHER_SPECIFY = /\bplease specify\b|\bother\b\s*[(,:\-–—]?\s*(?:please\s*)?specify\b|\bother\b\s*:\s*_{2,}/i

/**
 * The options with "Other, please specify" taken out: "None of the above" goes in its place, or nothing when the list already has a "None of…" option (Tamy, 2026-11-06). The Fix button and the
 * cleanup of an AI-built study both use it (the AI never writes the option; a study built as written keeps it, and ERR-9 blocks launch).
 */
export function withoutOtherSpecify(options: string[]): string[] {
  const hasNone = options.some((o) => /^\s*none of\b/i.test(o))
  let added = false
  return options.flatMap((o) => {
    if (!OTHER_SPECIFY.test(o)) return [o]
    if (hasNone || added) return []
    added = true
    return ['None of the above']
  })
}

/** ERR-9: an "Other, please specify" option on a closed question. */
const otherSpecify: Rule = ({ activity }) =>
  activity.questions.filter(isChoice).flatMap((q) =>
    q.options
      .flatMap((o, i) => (OTHER_SPECIFY.test(o) ? [{ o, i }] : []))
      .map(({ o, i }) =>
        finding({
          rule: 'ERR-9',
          option: i,
          category: 'error',
          target: q.id,
          headline: `${quote(o)} isn’t supported on closed questions. Change it to “None of the above”.`,
          fix: 'options',
          about: o,
        }),
      ),
  )

export const SKIP_LOGIC = [/\bif you (?:answered|said|selected|chose|picked|indicated)\b/i, /\bif (?:yes|no)\b/i, /\bskip (?:to|ahead)\b/i, /\bgo to (?:q|question)\s*\d+/i]

/** ERR-10: skip logic or branching wording. It refers to a platform feature that isn't available: every respondent sees every question in the same order. A wording recommendation (medium): a mark on the words. */
const skipLogic: Rule = ({ activity }) =>
  activity.questions.flatMap((q) => {
    const hit = SKIP_LOGIC.map((re) => q.text.match(re)?.[0]).find(Boolean)
    if (!hit) return []
    return [
      finding({
        rule: 'ERR-10',
        // Wording, not configuration: a recommendation on the words, not an error that blocks launch.
        category: 'quality',
        impact: 'medium',
        target: q.id,
        inline: { text: hit },
        headline: `Every respondent sees every question in the same order, so ${quote(hit)} won’t work.`,
        detail: 'Rewrite it so it applies to everyone, for example “Tell me about a time you…”.',
        fix: 'text',
        about: hit,
      }),
    ]
  })


const EARLIER = /\b(?:you mentioned|you said|you told me|as you (?:said|mentioned)|earlier you|you (?:just )?described|your (?:earlier|previous|last) answer)\b/i

/** ERR-14: refers to an earlier answer or another question's content that not every respondent gives, so the wording points at something that isn't there. */
const earlierAnswer: Rule = ({ activity }) =>
  activity.questions.flatMap((q) => {
    const hit = q.text.match(EARLIER)?.[0]
    if (!hit) return []
    return [finding({ rule: 'ERR-14', category: 'error', target: q.id, headline: `${quote(hit)} assumes an earlier answer, but every respondent sees every question.`, detail: 'Reword it so it doesn’t rely on a prior answer.', fix: 'text', about: hit })]
  })


interface Range {
  index: number
  min: number
  max: number
}

const RANGE = /^\s*(\d+(?:\.\d+)?)\s*(?:-|–|—|to)\s*(\d+(?:\.\d+)?)\s*[%a-z]*\s*$/i

/** ERR-13: overlapping numeric answer options, such as 18 to 25 and 25 to 34: one answer would fit two options and spoil the data. */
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
        if (lo <= hi) out.push(finding({ rule: 'ERR-13', option: ranges[a].index - 1, category: 'error', target: q.id, headline: `Options ${ranges[a].index} and ${ranges[b].index} overlap at ${lo}.`, detail: 'Rephrase the ranges so each answer fits exactly one option, or merge them.', fix: 'options', about: `${ranges[a].index}:${ranges[b].index}:${q.options[ranges[a].index - 1]}:${q.options[ranges[b].index - 1]}` }))
      }
    return out
  })


/** ERR-15: refers to a question that doesn't exist ("question 12" in a ten-question activity, or a question's own number). */
const missingQuestion: Rule = ({ activity }) =>
  activity.questions.flatMap((q, i) => {
    const bad = [...q.text.matchAll(/\b(?:question|q)\s*#?\s*(\d{1,3})\b/gi)].find((m) => Number(m[1]) < 1 || Number(m[1]) > activity.questions.length || Number(m[1]) === i + 1)
    if (!bad) return []
    return [finding({ rule: 'ERR-15', category: 'error', target: q.id, headline: `${quote(bad[0])} doesn’t point to another question in this study.`, detail: 'Name what you mean instead, or remove the reference.', fix: 'text', about: bad[0] })]
  })

const STOP = new Set('a an the of to in on for and or is are was were be do does did you your yours we our it its this that these those with as at by from about when what which how why who tell me us'.split(' '))
const contentWords = (text: string) => new Set(text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w)))
export const DUPLICATE_SIMILARITY = 0.8
/** Two choice questions that share at least this share of the shorter one's options (and at least 3) ask for the same thing. */
export const SHARED_OPTIONS = 0.75

/**
 * ERR-16: a question that repeats an earlier one: its words are almost the same, or it offers (nearly) the same options. A respondent who answers the two
 * differently leaves contradictory data.
 */
/** The ids of the questions the repeated-question error already reports (same words or same options as an earlier question). */
// The later question of each pair (the combine note is on both questions; the later one is the one that repeats).
export const repeatedQuestionIds = (activity: Parameters<Rule>[0]['activity']) =>
  new Set(repeatedQuestion({ activity } as Parameters<Rule>[0]).filter((f) => activity.questions.findIndex((q) => q.id === f.target) > activity.questions.findIndex((q) => q.id === f.related)).map((f) => f.target))

const repeatedQuestion: Rule = ({ activity }) => {
  const sets = activity.questions.map((q) => contentWords(q.text))
  const options = activity.questions.map((q) => new Set(isChoice(q) ? q.options.map(norm).filter(Boolean) : []))
  return activity.questions.flatMap((q, j) => {
    for (let i = 0; i < j; i++) {
      const words = sets[i].size >= 4 && sets[j].size >= 4 ? [...sets[j]].filter((w) => sets[i].has(w)).length / (sets[i].size + sets[j].size - [...sets[j]].filter((w) => sets[i].has(w)).length) : 0
      const shared = [...options[j]].filter((o) => options[i].has(o)).length
      const sameOptions = options[i].size >= 3 && options[j].size >= 3 && shared / Math.min(options[i].size, options[j].size) >= SHARED_OPTIONS
      if (words >= DUPLICATE_SIMILARITY || sameOptions) {
        const spec = {
          rule: 'ERR-16',
          category: 'quality' as const,
          // A recommendation (low impact: the neutral card), not a warning.
          impact: 'low' as const,
          // One recommendation: combine them. It is on both questions; applying it on either merges the later one into the earlier one, keeping what both ask.
          summary: `Combine Questions ${i + 1} and ${j + 1}.`,
          headline: `${words >= DUPLICATE_SIMILARITY ? 'They read almost the same' : 'They offer the same options'}, so respondents may answer them differently and the data will conflict.`,
          detail: `Combining merges Question ${j + 1} into Question ${i + 1}.`,
          fix: 'text' as const,
          about: `${i}:${q.text}:${q.options.join('|')}`,
        }
        return [finding({ ...spec, target: q.id, related: activity.questions[i].id }), finding({ ...spec, target: activity.questions[i].id, related: q.id })]
      }
    }
    return []
  })
}

const PICK_FROM_OPTIONS = /\b(?:which of (?:the following|these|those|them)|select (?:one|all|any)|choose (?:one|all|any)|pick (?:one|all|any)|check all|all that apply)\b/i

/** ERR-17: an open-ended question worded as a pick-from-a-list question, with no list to pick from: the type doesn't match the wording. */
const typeMismatch: Rule = ({ activity }) =>
  activity.questions.flatMap((q) => {
    if (q.kind !== 'open-end') return []
    const hit = q.text.match(PICK_FROM_OPTIONS)?.[0]
    if (!hit) return []
    return [
      finding({
        rule: 'ERR-17',
        category: 'error',
        target: q.id,
        headline: `${quote(hit)} asks respondents to pick from options, but this question is open-ended and shows none.`,
        detail: 'Change the type to single or multiple choice and add the options, or reword it as an open question.',
        fix: 'kind',
        about: hit,
      }),
    ]
  })

/** ERR-12: a card above the question limit. */
const overLimit: Rule = ({ activity }) =>
  activity.questions.flatMap((q, i) =>
    i < MAX_QUESTIONS
      ? []
      : [finding({ rule: 'ERR-12', category: 'error', target: q.id, headline: `This is question ${i + 1}. The maximum is ${MAX_QUESTIONS}.`, detail: 'Delete or merge questions.', fix: 'structure', about: String(i + 1) })],
  )

/** ERR-19: the welcome screen is over 2,000 characters or the goodbye (exit) message over 800 (decided 2026-11-05). */
const messageTooLong: Rule = ({ activity }) =>
  (
    [
      { target: 'welcome', label: 'The welcome screen', text: activity.welcome ?? '', max: MAX_INTRODUCTION_LENGTH },
      { target: 'goodbye', label: 'The goodbye message', text: activity.goodbye ?? '', max: MAX_EXIT_LENGTH },
    ] as const
  ).flatMap(({ target, label, text, max }) =>
    text.length <= max ? [] : [finding({ rule: 'ERR-19', category: 'error', target, headline: `${label} is ${text.length} characters. The maximum is ${max}.`, detail: 'Shorten it.', fix: target, about: String(text.length) })],
  )

export const errorRules: Rule[] = [goalMissing, kindUnavailable, emptyText, tooFewOptions, tooManyOptions, blankOrDuplicateOptions, badScale, missingContext, badProbes, otherSpecify, skipLogic, earlierAnswer, overlappingRanges, missingQuestion, repeatedQuestion, typeMismatch, overLimit, messageTooLong]
