import { newId } from './data/seed'
import { contextFor } from './intake/templates'
import { FIELD_MAX } from './suggestionText'
import { DEFAULT_FOLLOW_UPS, objectivesOf, type Activity, type Question, type SuggestedChange } from './types'

/** What a focus change adds for the moderator, shown after the suggested wording: "(the moderator also asks: Who went with you?)"; empty for other changes. */
export const probeNote = (c: Pick<SuggestedChange, 'probe'>): string => (c.probe ? ` (the moderator also asks: ${c.probe})` : '')

/**
 * A question that asks two things, as two: the question keeps its place, settings and learning objective with the first, and a copy right after it asks the second (Tamy, 2026-11-10: nothing
 * the researcher asked is dropped). The copy's Context for AI is written for its own question.
 */
export function splitQuestion(activity: Activity, id: string, first: string, second: string): Activity {
  const at = activity.questions.findIndex((q) => q.id === id)
  if (at < 0) return activity
  const q = activity.questions[at]
  // The answer options and scale were written for the first question: the second is asked openly, with the probes an open question gets (live test, 2026-11-10: "How do you feel about …?" with Yes / No).
  const open = q.kind !== 'open-end' && q.kind !== 'screen-recording'
  const copy: Question = open
    ? { ...q, id: newId(), text: second, kind: 'open-end', options: [], followUps: DEFAULT_FOLLOW_UPS, aiContext: contextFor(second, 'open-end', activity.goal) || q.aiContext }
    : { ...q, id: newId(), text: second, aiContext: contextFor(second, q.kind, activity.goal) || q.aiContext }
  const questions = [...activity.questions.slice(0, at), { ...q, text: first }, copy, ...activity.questions.slice(at + 1)]
  return { ...activity, questions }
}

/** The Context for AI with the questions a text no longer asks added for the moderator to explore; null when that would not fit the field. */
export function contextWithProbe(context: string, probe: string): string | null {
  const next = [context.trim(), `Also explore: ${probe.trim()}`].filter(Boolean).join(' ')
  return next.length <= FIELD_MAX.context ? next : null
}

/** A text with several questions keeps `text`, and the others (`probe`) go into its Context for AI, so the moderator asks them as follow-ups. Null when the context has no room. */
export function focusQuestion(activity: Activity, id: string, text: string, probe: string): Activity | null {
  const q = activity.questions.find((x) => x.id === id)
  const aiContext = q ? contextWithProbe(q.aiContext ?? '', probe) : null
  if (!q || aiContext === null) return null
  return { ...activity, questions: activity.questions.map((x) => (x.id === id ? { ...x, text, aiContext } : x)) }
}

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
  if (kind === 'q' && second === 'focus') {
    const q = activity.questions.find((x) => x.id === first)
    const next = q && same(q.text) && change.probe ? focusQuestion(activity, q.id, change.improved, change.probe) : null
    return next ? done(next) : skip
  }
  if (kind === 'split') {
    const q = activity.questions.find((x) => x.id === first)
    const [a, b] = change.improved.split('\n').map((t) => t.trim())
    return q && same(q.text) && a && b ? done(splitQuestion(activity, q.id, a, b)) : skip
  }
  if (kind === 'q' && second === 'options') {
    const q = activity.questions.find((x) => x.id === first)
    return q && same(q.options.join('\n')) ? done({ ...activity, questions: activity.questions.map((x) => (x.id === first ? { ...x, options: change.improved.split('\n') } : x)) }) : skip
  }
  if (kind === 'q' && second === 'guidance') {
    const q = activity.questions.find((x) => x.id === first)
    return q && same(q.aiContext ?? '') ? done({ ...activity, questions: activity.questions.map((x) => (x.id === first ? { ...x, aiContext: change.improved } : x)) }) : skip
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
export function applySuggestions(activity: Activity, ids?: string[], keepRest = false): { activity: Activity; applied: SuggestedChange[] } {
  const suggested = activity.suggestedChanges ?? []
  let next = activity
  const applied: SuggestedChange[] = []
  // A combine or a split goes first: the wording of the questions it changes is then the new one, and a change to them written for the old wording is left out.
  const first = (c: SuggestedChange) => Number(c.key.startsWith('combine:') || c.key.startsWith('split:'))
  const order = [...suggested].sort((a, b) => first(b) - first(a))
  for (const change of order) {
    if (ids && !ids.includes(change.id)) continue
    const out = applyChange(next, change)
    next = out.activity
    if (out.applied) applied.push(change)
  }
  // The others are dropped (the researcher answered them all), or keep waiting when one is applied at a time from the chat (`keepRest`, Tamy 2026-12-01).
  const left = ids && keepRest ? suggested.filter((c) => !ids.includes(c.id)) : []
  return { activity: { ...next, suggestedChanges: left.length ? left : undefined }, applied }
}

/**
 * Improve it, on landing (Tamy and Zolin, 2026-11-05): the suggested improvements the study would otherwise land with are applied, so nothing waits for an answer when the researcher arrives, and each
 * one is recorded with the researcher's words and the reason, so its Inferred tag can still show and revert it. A combine, a split or a focus is applied but not recorded (Undo takes it back).
 */
export function applyAndRecord(activity: Activity): Activity {
  if (!activity.suggestedChanges?.length) return activity
  const { activity: next, applied } = applySuggestions(activity)
  const improvements = { ...next.improvements }
  for (const change of applied) {
    // A combine or a split changes the questions themselves, and a focus two fields: Undo takes them back, they are not recorded.
    if (change.key.startsWith('combine:') || change.key.startsWith('split:') || change.key.endsWith(':focus')) continue
    improvements[change.key] = { original: improvements[change.key]?.original ?? change.original, improved: change.improved, reason: change.reason }
  }
  return { ...next, improvements }
}

/**
 * The changes the review showed in the New study chat, moved onto the study as built (Tamy, 2026-12-08: Build study with Improve my questions on made other changes than the review listed,
 * because it asked the AI again). The review ran on its own copy of the study, so each question id in a change's key is matched to the built question with the same wording (`texts`: the
 * review's question ids and their wording). A change whose question is not in the built study (removed by the review, or reworded since) is dropped.
 */
export function carryReviewed(changes: SuggestedChange[], texts: Map<string, string>, questions: { id: string; text: string }[]): SuggestedChange[] {
  const byText = new Map<string, string>()
  for (const q of questions) if (!byText.has(q.text.trim())) byText.set(q.text.trim(), q.id)
  return changes.flatMap((c) => {
    const parts = c.key.split(':')
    const mapped = parts.map((part) => (texts.has(part) ? byText.get(texts.get(part)!.trim()) : part))
    return mapped.every(Boolean) ? [{ ...c, key: mapped.join(':') }] : []
  })
}
