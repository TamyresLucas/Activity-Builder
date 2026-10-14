import { MAX_CHOICES, MAX_FOLLOW_UPS, QUESTION_KIND_LABELS } from '../../types'
import { MAX_QUESTIONS, hasFollowUps, isKindAvailable } from '../../methods'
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
    .map((q) => finding({ rule: 'ERR-2', category: 'error', target: q.id, headline: 'Add what respondents will see, or delete the card.', fix: 'text', about: '' }))

const filled = (options: string[]) => options.filter((o) => o.trim())

/** ERR-3: fewer than 2 non-blank options on a select or ranking question. */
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
          summary: 'Blank option.',
          category: 'error',
          target: q.id,
          headline: `Fill in option ${i + 1}, or remove it.`,
          fix: 'options',
          option: i,
          about: `blank:${i + 1}`,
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
          summary: 'Repeated option.',
          category: 'error',
          target: q.id,
          option: at[0] - 1,
          headline: `Options ${list(at)} are all ${quote(q.options[at[0] - 1])}. Remove or reword ${at.length === 2 ? 'one' : 'the extras'}.`,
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
    .filter((q) => hasFollowUps(activity.method, q.kind) && q.followUps > 0 && !q.aiContext.trim())
    .map((q) =>
      finding({
        rule: 'ERR-7',
        category: 'error',
        target: q.id,
        headline: 'The AI needs a short reason for asking before it can follow up.',
        detail: 'Add one short phrase, for example “Understand why price influenced the sign-up decision”, or set probes to 0.',
        fix: 'context',
        about: String(q.followUps),
      }),
    )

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
          headline: `Probe depth must be between 0 and ${MAX_FOLLOW_UPS}. This question has ${q.followUps}.`,
          suggestion: { field: 'followUps', value: Math.max(0, Math.min(MAX_FOLLOW_UPS, Math.round(q.followUps) || 0)), label: 'Set probes within range' },
          fix: 'probes',
          about: String(q.followUps),
        }),
      ]
    if (q.followUps > 0 && !hasFollowUps(activity.method, q.kind))
      return [
        finding({
          rule: 'ERR-8',
          category: 'error',
          target: q.id,
          headline: 'Select and rating questions can’t be probed. Remove the probe setting or change the type to open-ended.',
          suggestion: { field: 'followUps', value: 0, label: 'Set probes to 0' },
          fix: 'probes',
          about: `${q.kind}:${q.followUps}`,
        }),
      ]
    return []
  })
}

const OTHER_SPECIFY = /\bplease specify\b|\bother\b\s*[(,:\-–—]?\s*(?:please\s*)?specify\b|\bother\b\s*:\s*_{2,}/i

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
          headline: `${quote(o)} isn’t supported on closed questions. Add the missing options instead.`,
          detail: 'List the likely options, add “None of these”, or make it open-ended.',
          fix: 'options',
          about: o,
        }),
      ),
  )

/** ERR-12: a card above the question limit. */
const overLimit: Rule = ({ activity }) =>
  activity.questions.flatMap((q, i) =>
    i < MAX_QUESTIONS
      ? []
      : [finding({ rule: 'ERR-12', category: 'error', target: q.id, headline: `This is question ${i + 1}. The maximum is ${MAX_QUESTIONS}.`, detail: 'Delete or merge questions.', fix: 'structure', about: String(i + 1) })],
  )

export const errorRules: Rule[] = [goalMissing, kindUnavailable, emptyText, tooFewOptions, tooManyOptions, blankOrDuplicateOptions, badScale, missingContext, badProbes, otherSpecify, overLimit]
