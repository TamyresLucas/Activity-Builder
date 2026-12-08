import type { Activity, Question } from './types'

/** Fields that record when or how a change happened, not what the study holds: never compared, always the current ones. */
const BOOKKEEPING = new Set(['updatedAt'])
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

/**
 * Undo of one change (the toast's Undo): reverses only what that change did, so an edit made after it is kept (auto-save handoff, 2026-12-08: Undo put back the whole study, and a
 * field edited between the change and Undo was lost). `before` and `after` are the study either side of the change, `current` is the study now. A field or question still as the change
 * left it goes back to `before`; one edited since keeps its edit. Questions the change added go (unless edited since), questions it removed come back where they were, and an order the
 * change made is put back when nothing was moved since.
 */
export function undoChange(before: Activity, after: Activity, current: Activity): Activity {
  if (current === after || same(current, after)) return { ...before, updatedAt: current.updatedAt }
  const result: Record<string, unknown> = { ...current }
  const keys = new Set([...Object.keys(before), ...Object.keys(after), ...Object.keys(current)])
  for (const k of keys) {
    if (k === 'questions' || BOOKKEEPING.has(k)) continue
    const b = (before as unknown as Record<string, unknown>)[k]
    const a = (after as unknown as Record<string, unknown>)[k]
    const c = (current as unknown as Record<string, unknown>)[k]
    if (same(a, b) || !same(c, a)) continue
    if (b === undefined) delete result[k]
    else result[k] = b
  }
  result.questions = undoQuestions(before.questions, after.questions, current.questions)
  return result as unknown as Activity
}

function undoQuestions(before: Question[], after: Question[], current: Question[]): Question[] {
  const was = new Map(before.map((q) => [q.id, q]))
  const made = new Map(after.map((q) => [q.id, q]))
  // Kept or reverted, question by question; one the change added goes unless it was edited since.
  const list = current.flatMap((q) => {
    const a = made.get(q.id)
    const b = was.get(q.id)
    if (!a) return [q]
    if (!b) return same(q, a) ? [] : [q]
    return [same(q, a) ? b : q]
  })
  // A question the change removed comes back after the question that was before it (or first), unless it is somehow there already.
  const present = new Set(list.map((q) => q.id))
  before.forEach((q, i) => {
    if (made.has(q.id) || present.has(q.id)) return
    const prev = before.slice(0, i).reverse().find((p) => present.has(p.id))
    list.splice(prev ? list.findIndex((p) => p.id === prev.id) + 1 : 0, 0, q)
    present.add(q.id)
  })
  // The change moved questions and nothing was moved since: the old order, with any question that is new since staying after its neighbour.
  const order = (qs: Question[]) => qs.filter((q) => was.has(q.id) && made.has(q.id)).map((q) => q.id).join()
  if (order(after) !== order(before) && order(current) === order(after)) {
    const rank = new Map(before.map((q, i) => [q.id, i]))
    let last = -1
    const keyed = list.map((q, i) => {
      const r = rank.get(q.id)
      if (r !== undefined) last = r
      return { q, key: r ?? last + 0.5, i }
    })
    keyed.sort((x, y) => x.key - y.key || x.i - y.i)
    return keyed.map((k) => k.q)
  }
  return list
}
