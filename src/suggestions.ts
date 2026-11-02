import { newId } from './data/seed'
import { objectivesOf, type Activity, type SuggestedChange } from './types'

/**
 * Applies one suggested improvement to the study. It is skipped (the study comes back as it is) when the text it was written for has changed since, so a suggestion never overwrites what the researcher
 * wrote in the meantime. A combine puts the combined wording in the earlier question, which keeps its place, answer options and learning objective, and removes the later one.
 */
export function applyChange(activity: Activity, change: SuggestedChange): { activity: Activity; applied: boolean } {
  const same = (current: string) => current.trim() === change.original.trim()
  const skip = { activity, applied: false }
  const done = (next: Activity) => ({ activity: next, applied: true })
  const [kind, first, second] = change.key.split(':')
  if (change.key === 'goal') return same(activity.goal) ? done({ ...activity, goal: change.improved }) : skip
  if (change.key === 'welcome' || change.key === 'goodbye') return same(activity[change.key] ?? '') ? done({ ...activity, [change.key]: change.improved }) : skip
  if (change.key === 'objectives') {
    const had = objectivesOf(activity)
    if (!same(had.map((o) => o.text).join('\n'))) return skip
    const lines = change.improved.split('\n').filter((l) => l.trim())
    if (!lines.length) return skip
    return done({ ...activity, learningObjectives: lines.map((text, i) => ({ id: had[i]?.id ?? newId(), text })) })
  }
  if (kind === 'q' && second === 'text') {
    const q = activity.questions.find((x) => x.id === first)
    return q && same(q.text) ? done({ ...activity, questions: activity.questions.map((x) => (x.id === first ? { ...x, text: change.improved } : x)) }) : skip
  }
  if (kind === 'q' && second === 'options') {
    const q = activity.questions.find((x) => x.id === first)
    return q && same(q.options.join('\n')) ? done({ ...activity, questions: activity.questions.map((x) => (x.id === first ? { ...x, options: change.improved.split('\n') } : x)) }) : skip
  }
  if (kind === 'combine') {
    const keep = activity.questions.find((x) => x.id === first)
    const drop = activity.questions.find((x) => x.id === second)
    if (!keep || !drop || activity.questions.indexOf(keep) >= activity.questions.indexOf(drop) || !same(`${keep.text}\n${drop.text}`)) return skip
    const rest = Object.fromEntries(Object.entries(activity.improvements ?? {}).filter(([k]) => !k.startsWith(`q:${drop.id}:`)))
    return done({
      ...activity,
      questions: activity.questions.filter((x) => x.id !== drop.id).map((x) => (x.id === keep.id ? { ...x, text: change.improved } : x)),
      ...(activity.improvements ? { improvements: rest } : {}),
    })
  }
  return skip
}

/** Applies the suggested improvements the researcher accepted (all of them when `ids` is not given) and clears the list: what they left out is dropped. */
export function applySuggestions(activity: Activity, ids?: string[]): { activity: Activity; applied: SuggestedChange[] } {
  const suggested = activity.suggestedChanges ?? []
  let next = activity
  const applied: SuggestedChange[] = []
  // A combine goes first: the wording of the two questions it joins is then the combined one, and a change to either of them written for the old wording is left out.
  const order = [...suggested].sort((a, b) => Number(b.key.startsWith('combine:')) - Number(a.key.startsWith('combine:')))
  for (const change of order) {
    if (ids && !ids.includes(change.id)) continue
    const out = applyChange(next, change)
    next = out.activity
    if (out.applied) applied.push(change)
  }
  return { activity: { ...next, suggestedChanges: undefined }, applied }
}
