import { RECOMMENDED_MAX_MINUTES, estimateMinutes, hasFollowUps, minimumMinutes } from './methods'
import type { Finding } from './quality/types'
import { MAX_CHOICES, type Activity, type Question } from './types'

/**
 * Probe depth lowered until the interview is within `RECOMMENDED_MAX_MINUTES`, from the last question backwards one probe at a time (starting from the depth in `start`, when given). Returns
 * the questions whose depth changed; empty when nothing can be lowered.
 */
export function shortenByRules(activity: Activity, start: Map<string, number> = new Map()): { questionId: string; followUps: number }[] {
  const depth = new Map(activity.questions.map((q) => [q.id, start.get(q.id) ?? q.followUps]))
  const minutes = () => estimateMinutes({ ...activity, questions: activity.questions.map((q) => ({ ...q, followUps: depth.get(q.id) ?? q.followUps })) })
  const lowerable = () => [...activity.questions].reverse().filter((q) => hasFollowUps(activity.method, q.kind) && (depth.get(q.id) ?? 0) > 0)
  while (minutes() > RECOMMENDED_MAX_MINUTES && lowerable().length) {
    const q = lowerable()[0]
    depth.set(q.id, (depth.get(q.id) ?? 1) - 1)
  }
  return activity.questions.filter((q) => depth.get(q.id) !== q.followUps).map((q) => ({ questionId: q.id, followUps: depth.get(q.id)! }))
}

/**
 * The questions to remove when the interview is too long even with no probes (the expected time counts 1.5 minutes per open-ended question whatever the probes): from the last question backwards,
 * and a question that is the only one serving its learning objective stays for as long as another can go. Empty when the questions already fit.
 */
export function questionsOverTheLimit(activity: Activity, gone: Set<string> = new Set()): string[] {
  const kept = activity.questions.filter((q) => !gone.has(q.id))
  const removed = new Set<string>()
  const left = () => kept.filter((q) => !removed.has(q.id))
  const alone = (q: Question) => !!q.objectiveId && !left().some((x) => x !== q && x.objectiveId === q.objectiveId)
  for (const spare of [true, false]) {
    for (const q of [...kept].reverse()) {
      if (minimumMinutes({ ...activity, questions: left() }) <= RECOMMENDED_MAX_MINUTES) return [...removed]
      if (!removed.has(q.id) && !(spare && alone(q))) removed.add(q.id)
    }
  }
  return [...removed]
}

export interface ShortenPlan {
  /** Questions to remove: the blank ones and the ones found out of scope. */
  remove: string[]
  /** Pairs to combine: the later question goes into the earlier one, which takes the combined wording and options when there are any. */
  merges: { keepId: string; removeId: string; text?: string; options?: string[]; /** An overlap the AI found with no combined wording written: the AI writes it when the button is clicked (the only part of the button that needs it). */ finding?: Finding }[]
  /** True when there is nothing to remove or combine: the probe depth is lowered instead (the AI picks which, so the caller asks it). */
  lowerProbes: boolean
}

const isChoice = (q: Question) => q.options.length > 0 && q.kind !== 'open-end' && q.kind !== 'rating' && q.kind !== 'screen-recording'

/**
 * What "Shorten the interview" does with rules first (the AI is used only for what rules cannot do, and the quality check already left its recommendations): the blank questions and the ones found out of scope are
 * removed, the pairs with a recommendation to combine are combined (an exact duplicate keeps the earlier question; an overlap the AI found takes the combined wording it wrote, a choice
 * question the union of the options), and only when there is none of that is the probe depth lowered (the AI picks which questions).
 */
export function planShorten(activity: Activity, findings: Finding[]): ShortenPlan {
  const at = (id: string | undefined) => activity.questions.findIndex((q) => q.id === id)
  const remove = new Set<string>([...activity.questions.filter((q) => !q.text.trim()).map((q) => q.id), ...findings.filter((f) => f.rule === 'QLT-5').map((f) => f.target)].filter((id) => at(id) >= 0))
  type Pair = { keep: string; drop: string; text?: string; finding?: Finding }
  const pairs: Pair[] = []
  for (const f of findings) {
    if ((f.rule === 'ERR-16' || f.rule === 'QLT-MERGE') && at(f.target) > at(f.related) && at(f.related) >= 0) pairs.push({ keep: f.related!, drop: f.target, text: f.rule === 'QLT-MERGE' ? activity.questions[at(f.target)].repeatOf?.combined : undefined, finding: f.rule === 'QLT-MERGE' && !activity.questions[at(f.target)].repeatOf?.combined ? f : undefined })
    if (f.rule === 'QLT-OBJCOMBINE') {
      const c = activity.coverageReview?.combine?.find((x) => x.objectiveId === f.related)
      if (c) {
        const [first, second] = [...c.questionIds].sort((a, b) => at(a) - at(b))
        if (at(first) >= 0 && at(second) >= 0) pairs.push({ keep: first, drop: second, text: c.question })
      }
    }
  }
  const survivor = new Map<string, string>()
  const gone = new Set(remove)
  const merges: ShortenPlan['merges'] = []
  const options = new Map(activity.questions.map((q) => [q.id, q.options]))
  for (const p of pairs) {
    const keep = survivor.get(p.keep) ?? p.keep
    if (gone.has(p.drop) || gone.has(keep) || keep === p.drop) continue
    const keepQ = activity.questions[at(keep)]
    const dropQ = activity.questions[at(p.drop)]
    let union: string[] | undefined
    if (isChoice(keepQ) && isChoice(dropQ)) {
      const have = options.get(keep) ?? keepQ.options
      const seen = new Set(have.map((o) => o.trim().toLowerCase()))
      union = [...have, ...dropQ.options.filter((o) => o.trim() && !seen.has(o.trim().toLowerCase()))]
      // More choices than a question takes: this pair is left for the researcher.
      if (union.length > MAX_CHOICES) continue
      options.set(keep, union)
    }
    gone.add(p.drop)
    survivor.set(p.drop, keep)
    merges.push({ keepId: keep, removeId: p.drop, text: p.text, options: union, finding: p.finding })
  }
  // Nothing to remove or combine: when the questions alone are too many (lowering the probes cannot bring the time under the limit), the last ones go; otherwise the probe depth is lowered.
  if (remove.size + merges.length === 0) {
    const over = questionsOverTheLimit(activity)
    if (over.length) return { remove: over, merges, lowerProbes: false }
  }
  return { remove: [...remove], merges, lowerProbes: remove.size + merges.length === 0 }
}
