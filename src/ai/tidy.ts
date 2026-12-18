import { evaluate } from '../quality/evaluate'
import type { Finding } from '../quality/types'
import { activityReducer, type ActivityAction } from '../state/activityReducer'
import { newId } from '../data/seed'
import { MIN_QUESTION_LENGTH, objectivesOf, type Activity } from '../types'
import { extraQuestions } from '../quality/rules/local'
import { focusQuestion } from '../suggestions'
import { fallbackFix, fixByRules, type FixResult } from './fix'
import { splitFor, splitWritten } from '../objectiveSplit'
import { coverageKey } from './wording'

/**
 * The built-in checks whose fix is mechanical, so a study the AI built or improved ("Improve it") lands in the builder with nothing to fix (Tamy, 2026-11-10). No model is asked: the AI reads
 * before landing were stopped on 2026-11-02 to keep creation at a few calls. What needs judgment (the type a method excludes, a question the researcher wrote that repeats another) is left to them.
 */
const TIDY_RULES = new Set(['ERR-5', 'ERR-6', 'ERR-8', 'ERR-9', 'ERR-16', 'CNT-6', 'QLT-4', 'QLT-DEV', 'QLT-L1', 'QLT-L3', 'QLT-L4', 'QLT-OBJSPLIT', 'QLT-WEL', 'ERR-20'])
const PASSES = 3

const run = (activity: Activity, actions: ActivityAction[]): Activity => {
  const done = actions.reduce((state, action) => activityReducer(state, action), { activity, past: [] as Activity[] }).activity
  // A fix the app makes is not the researcher's edit: what the AI wrote stays marked as the AI's (its Inferred tags, and what the AI review skips).
  const inferredOf = new Map(activity.questions.map((q) => [q.id, q.inferred]))
  return { ...done, inferred: activity.inferred, aiWritten: activity.aiWritten, questions: done.questions.map((q) => (inferredOf.has(q.id) ? { ...q, inferred: inferredOf.get(q.id) } : q)) }
}

/** The reducer actions that carry out a fix (as the builder's Fix button does), on the study as it is now. */
function actionsFor(activity: Activity, result: FixResult): ActivityAction[] {
  switch (result.kind) {
    case 'meta':
      return [{ type: 'UPDATE_META', updates: { [result.field]: result.value } }]
    case 'question-text':
      return [{ type: 'UPDATE_QUESTION', id: result.questionId, updates: { text: result.value } }]
    case 'question-options':
      return [{ type: 'UPDATE_QUESTION', id: result.questionId, updates: { options: result.value } }]
    case 'question-follow-ups':
      return [{ type: 'UPDATE_QUESTION', id: result.questionId, updates: { followUps: result.value } }]
    case 'shorten-interview':
      return result.changes.map((c) => ({ type: 'UPDATE_QUESTION', id: c.questionId, updates: { followUps: c.followUps } }))
    case 'question-scale': {
      const q = activity.questions.find((x) => x.id === result.questionId)
      return q ? [{ type: 'UPDATE_QUESTION', id: q.id, updates: { rating: { ...q.rating, lowLabel: result.lowLabel, highLabel: result.highLabel } } }] : []
    }
    case 'split-question': {
      const at = activity.questions.findIndex((q) => q.id === result.questionId)
      const q = activity.questions[at]
      return q ? [{ type: 'UPDATE_QUESTION', id: q.id, updates: { text: result.first } }, { type: 'ADD_QUESTION', question: { ...q, id: newId(), text: result.second }, index: at + 1 }] : []
    }
    case 'objectives': {
      const had = objectivesOf(activity)
      const learningObjectives = result.objectives.map((text) => ({ id: had.find((o) => o.text === text)?.id ?? newId(), text }))
      return [
        { type: 'UPDATE_META', updates: { learningObjectives } },
        ...activity.questions.flatMap((q, i): ActivityAction[] => {
          const n = result.links[i]
          const objectiveId = n ? learningObjectives[n - 1]?.id : undefined
          return objectiveId !== q.objectiveId ? [{ type: 'UPDATE_QUESTION', id: q.id, updates: { objectiveId } }] : []
        }),
      ]
    }
    // The rest as the builder's Fix applies them (App.tsx), so a fix made before landing is the one the researcher would get (Tamy, 2026-11-12).
    case 'question-context':
      return [{ type: 'UPDATE_QUESTION', id: result.questionId, updates: { aiContext: result.value } }]
    case 'remove-question':
      return [{ type: 'DELETE_QUESTION', id: result.questionId }]
    case 'convert-question':
      return [{ type: 'CHANGE_KIND', id: result.questionId, kind: result.to }, { type: 'UPDATE_QUESTION', id: result.questionId, updates: { text: result.text, options: result.options } }]
    case 'merge-questions':
      return [{ type: 'UPDATE_QUESTION', id: result.keepId, updates: result.options ? { text: result.text, options: result.options } : { text: result.text } }, { type: 'DELETE_QUESTION', id: result.removeId }]
    case 'add-question':
      return [{ type: 'ADD_QUESTION', question: result.question }]
    default:
      return []
  }
}

/** A fix carried out on the study, as the builder's Fix button would carry it out. */
export const applyFix = (activity: Activity, result: FixResult): Activity => run(activity, actionsFor(activity, result))

/** A question's words about its scale ("On a scale of 1 to 10", "0-10", "a 10-point scale") said for the new number of points, so the text matches the scale. */
export function withScaleSize(text: string, from: number, to: number): string {
  return text
    .replace(new RegExp(`\\b([01])(\\s*(?:-|–|—|to)\\s*)${from}\\b`, 'gi'), (_, start: string, sep: string) => `${start === '0' ? '1' : start}${sep}${to}`)
    .replace(new RegExp(`\\b${from}(\\s*-?\\s*(?:point|pt|star))`, 'gi'), `${to}$1`)
}

/** The mechanical fix for one finding, or null when it needs the researcher or the AI. */
function fixFor(activity: Activity, f: Finding): ActivityAction[] | null {
  const q = activity.questions.find((x) => x.id === f.target)
  // A rating scale of another size: the nearest supported one (3 or 5 points), its end labels kept.
  if (f.rule === 'ERR-6' && q) {
    const max = q.rating.max <= 3 ? 3 : 5
    return [{ type: 'UPDATE_QUESTION', id: q.id, updates: { rating: { ...q.rating, max }, text: withScaleSize(q.text, q.rating.max, max) } }]
  }
  // A screen recording question while Settings doesn't allow computers: the question says the study needs one, so Computer is allowed.
  if (f.rule === 'QLT-DEV' && activity.options) return [{ type: 'UPDATE_META', updates: { options: { ...activity.options, computer: true } } }]
  // Several questions each with its own "?": the first stays, and the others go into its Context for AI for the moderator to ask (Tamy, 2026-11-10: nothing asked is dropped).
  if (f.rule === 'QLT-L1' && q) {
    const extra = extraQuestions(q.text)
    const first = q.text.match(/[^?]*\?/)?.[0].trim()
    const focused = extra.length && first && first.length >= MIN_QUESTION_LENGTH ? focusQuestion(activity, q.id, first, extra.join(' ')) : null
    if (focused) return [{ type: 'UPDATE_QUESTION', id: q.id, updates: { text: first, aiContext: focused.questions.find((x) => x.id === q.id)!.aiContext } }]
  }
  // A near-duplicate the AI wrote itself is dropped (the earlier question stays); one the researcher wrote is theirs to combine.
  if (f.rule === 'ERR-16') {
    const here = activity.questions.findIndex((x) => x.id === f.target)
    const there = activity.questions.findIndex((x) => x.id === f.related)
    const later = here >= 0 && there >= 0 ? activity.questions[Math.max(here, there)] : undefined
    return later?.inferred?.includes('text') ? [{ type: 'DELETE_QUESTION', id: later.id }] : null
  }
  // Several objectives typed on one line: split into separate ones (the parts are already known).
  if (f.rule === 'QLT-OBJSPLIT' && f.related) {
    const o = objectivesOf(activity).find((x) => x.id === f.related)
    const review = activity.coverageReview
    const split = o ? splitFor(activity, o, !!review && review.key === coverageKey(activity)) : null
    const written = split ? splitWritten(activity, split.objectiveId, split.parts) : null
    return written ? actionsFor(activity, { kind: 'objectives', objectives: written.objectives, links: written.links }) : null
  }
  // A welcome the researcher wrote is theirs: the build never swaps it for the standard sentences (Tamy, 2026-12-08: Lev's welcome was replaced at Build); the quality check still notes what it lacks.
  if ((f.rule === 'QLT-WEL' || f.rule === 'ERR-20') && !activity.inferred?.includes('welcome')) return null
  // The welcome basics and the interview's length have a rules fix of their own (the standard sentences; lower probe depth on the later questions).
  const result = f.rule === 'QLT-WEL' || f.rule === 'QLT-4' ? fallbackFix(activity, [f]) : fixByRules(activity, [f])
  return result ? actionsFor(activity, result) : null
}

/**
 * The study with every mechanical fix made, for a study the AI built or improved. Each pass reads the checks again (a fix can change or remove other findings); a fix that changes nothing, or
 * that leaves its finding in place, is not tried again.
 */
export function tidyOnBuild(activity: Activity): Activity {
  let next = activity
  const tried = new Set<string>()
  for (let pass = 0; pass < PASSES; pass++) {
    let changed = false
    for (const f of evaluate(next).findings) {
      if (!TIDY_RULES.has(f.rule) || tried.has(f.key)) continue
      tried.add(f.key)
      // Read again: an earlier fix in this pass may have changed the question.
      const current = evaluate(next).findings.find((x) => x.key === f.key)
      if (!current) continue
      const actions = fixFor(next, current)
      if (!actions?.length) continue
      const fixed = run(next, actions)
      if (fixed === next) continue
      next = fixed
      changed = true
    }
    if (!changed) break
  }
  return next
}
